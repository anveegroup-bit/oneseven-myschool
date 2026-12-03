"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/auth";
import { currentYear, nextNumber, schoolCtx } from "@/lib/school-data";
import type { ActionState } from "@/components/action-form";

const fail = (e: unknown): ActionState => ({ error: e instanceof Error ? e.message : "Something went wrong." });
const opt = z.string().trim().max(500).optional().transform((v) => (v ? v : null));
const optEmail = z.string().trim().toLowerCase().email("Enter a valid email.").optional().or(z.literal("")).transform((v) => v || null);
const phone = z.string().trim().regex(/^[0-9+()\s-]{10,20}$/, "Enter a valid mobile number.");
const optDate = z.string().optional().transform((v) => (v ? new Date(v + "T00:00:00") : null));

// ───────────── Setup: classes, sections, subjects, class teachers ─────────────

export async function addClass(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await schoolCtx("admin");
    const name = z.string().trim().min(1, "Enter a class name.").max(30).parse(fd.get("name"));
    const sections = String(fd.get("sections") ?? "A").split(",").map((x) => x.trim().toUpperCase()).filter(Boolean);
    if (!sections.length || sections.some((x) => !/^[A-Z0-9]{1,4}$/.test(x))) return { error: "Sections are short names like A, B, C." };
    if (await db.schoolClass.findFirst({ where: { organizationId: s.org.id, name: { equals: name, mode: "insensitive" } } })) return { error: `${name} already exists.` };
    const pos = (await db.schoolClass.aggregate({ where: { organizationId: s.org.id }, _max: { position: true } }))._max.position ?? -1;
    await db.schoolClass.create({ data: { organizationId: s.org.id, name, position: pos + 1, sections: { create: [...new Set(sections)].map((n) => ({ name: n })) } } });
    revalidatePath("/school", "layout");
    return { ok: Date.now(), info: `${name} added with section${sections.length > 1 ? "s" : ""} ${sections.join(", ")}.` };
  } catch (e) { return fail(e); }
}

export async function addSection(fd: FormData) {
  const s = await schoolCtx("admin");
  const cls = await db.schoolClass.findFirst({ where: { id: String(fd.get("classId")), organizationId: s.org.id }, include: { sections: true } });
  if (!cls) return;
  const used = new Set(cls.sections.map((x) => x.name));
  const next = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").find((l) => !used.has(l));
  if (next) await db.section.create({ data: { classId: cls.id, name: next } });
  revalidatePath("/school", "layout");
}

export async function setClassTeacher(fd: FormData) {
  const s = await schoolCtx("admin");
  const sec = await db.section.findFirst({ where: { id: String(fd.get("sectionId")), class: { organizationId: s.org.id } } });
  const teacherId = String(fd.get("teacherId") || "") || null;
  if (!sec) return;
  if (teacherId && !(await db.membership.findFirst({ where: { organizationId: s.org.id, userId: teacherId } }))) return;
  await db.section.update({ where: { id: sec.id }, data: { classTeacherId: teacherId } });
  revalidatePath("/school", "layout");
}

export async function addSubject(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await schoolCtx("admin");
    const names = String(fd.get("names") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
    if (!names.length || names.some((n) => n.length > 40)) return { error: "Enter one or more subject names, separated by commas." };
    const existing = new Set((await db.subject.findMany({ where: { organizationId: s.org.id } })).map((x) => x.name.toLowerCase()));
    const fresh = [...new Set(names)].filter((n) => !existing.has(n.toLowerCase()));
    const pos = (await db.subject.aggregate({ where: { organizationId: s.org.id }, _max: { position: true } }))._max.position ?? -1;
    await db.subject.createMany({ data: fresh.map((name, i) => ({ organizationId: s.org.id, name, position: pos + 1 + i })) });
    revalidatePath("/school", "layout");
    return { ok: Date.now(), info: fresh.length ? `Added ${fresh.join(", ")}.` : "Those subjects already exist." };
  } catch (e) { return fail(e); }
}

// ───────────── Students ─────────────

const studentSchema = z.object({
  name: z.string().trim().min(2, "Enter the student's name.").max(120),
  gender: z.enum(["Girl", "Boy", "Other", ""]).optional().transform((v) => v || null),
  dob: optDate,
  sectionId: z.string().min(1, "Choose a class and section."),
  rollNo: z.string().optional().transform((v) => (v ? Number(v) : null)).refine((v) => v === null || (Number.isInteger(v) && v > 0 && v < 1000), "Roll number is a whole number."),
  fatherName: opt, motherName: opt,
  guardianPhone: phone, guardianEmail: optEmail, address: opt,
  concessionPct: z.coerce.number().min(0, "Concession can't be negative.").max(100, "Concession can't be over 100%.").default(0),
  concessionNote: opt,
  admittedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the admission date."),
});

export async function saveStudent(_: ActionState, fd: FormData): Promise<ActionState> {
  let id: string;
  try {
    const s = await schoolCtx("manage");
    const p = studentSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) return { error: p.error.issues[0].message };
    const sec = await db.section.findFirst({ where: { id: p.data.sectionId, class: { organizationId: s.org.id } } });
    if (!sec) return { error: "Section not found." };
    const data = { ...p.data, admittedOn: new Date(p.data.admittedOn + "T00:00:00") };
    if (data.rollNo) {
      const clash = await db.student.findFirst({ where: { sectionId: sec.id, rollNo: data.rollNo, status: "ACTIVE", NOT: fd.get("id") ? { id: String(fd.get("id")) } : undefined } });
      if (clash) return { error: `Roll number ${data.rollNo} is already ${clash.name}'s in this section.` };
    }
    const editId = fd.get("id") ? String(fd.get("id")) : null;
    if (editId) {
      const r = await db.student.updateMany({ where: { id: editId, organizationId: s.org.id }, data });
      if (!r.count) return { error: "Student not found." };
      await audit(s, "student.update", "student", editId);
      revalidatePath(`/school/students/${editId}`);
      return { ok: Date.now(), info: "Student updated." };
    }
    const enquiryId = fd.get("enquiryId") ? String(fd.get("enquiryId")) : null;
    id = await db.$transaction(async (tx) => {
      const year = new Date(data.admittedOn).getFullYear();
      const admissionNo = await nextNumber(tx, s.org.id, `ADM:${year}`, "ADM", String(year));
      const st = await tx.student.create({ data: { ...data, organizationId: s.org.id, admissionNo } });
      if (enquiryId) {
        const r = await tx.enquiry.updateMany({ where: { id: enquiryId, organizationId: s.org.id, studentId: null }, data: { status: "ADMITTED", studentId: st.id } });
        if (!r.count) throw new Error("This enquiry was already admitted.");
      }
      return st.id;
    });
    await audit(s, "student.admit", "student", id);
  } catch (e) { return fail(e); }
  redirect(`/school/students/${id}?admitted=1`);
}

export async function setStudentStatus(fd: FormData) {
  const s = await schoolCtx("manage");
  const status = fd.get("status") === "LEFT" ? "LEFT" : "ACTIVE";
  const id = String(fd.get("id"));
  await db.student.updateMany({ where: { id, organizationId: s.org.id }, data: { status } });
  await audit(s, status === "LEFT" ? "student.left" : "student.rejoin", "student", id);
  revalidatePath(`/school/students/${id}`);
}

// ───────────── Admissions: enquiries ─────────────

const enquirySchema = z.object({
  studentName: z.string().trim().min(2, "Enter the child's name.").max(120),
  classId: opt,
  parentName: z.string().trim().min(2, "Enter the parent's name.").max(120),
  phone, email: optEmail, source: opt, notes: z.string().trim().max(2000).optional().transform((v) => v || null),
  followUpOn: optDate,
});

export async function saveEnquiry(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await schoolCtx("edit");
    const p = enquirySchema.safeParse(Object.fromEntries(fd));
    if (!p.success) return { error: p.error.issues[0].message };
    if (p.data.classId && !(await db.schoolClass.findFirst({ where: { id: p.data.classId, organizationId: s.org.id } }))) return { error: "Class not found." };
    const digits = p.data.phone.replace(/\D/g, "").slice(-10);
    const dup = await db.enquiry.findFirst({ where: { organizationId: s.org.id, phone: { endsWith: digits.slice(-4) }, studentName: { equals: p.data.studentName, mode: "insensitive" }, status: { in: ["NEW", "VISITED"] } } });
    if (dup && dup.phone.replace(/\D/g, "").endsWith(digits)) return { error: `There's already an open enquiry for ${dup.studentName} from this number.` };
    await db.enquiry.create({ data: { ...p.data, organizationId: s.org.id } });
    revalidatePath("/school/enquiries");
    return { ok: Date.now(), info: `Enquiry for ${p.data.studentName} saved.` };
  } catch (e) { return fail(e); }
}

export async function updateEnquiry(fd: FormData) {
  const s = await schoolCtx("edit");
  const id = String(fd.get("id"));
  const status = z.enum(["NEW", "VISITED", "CLOSED"]).parse(fd.get("status"));
  const reason = String(fd.get("reason") ?? "").trim().slice(0, 200) || null;
  const followUpOn = fd.get("followUpOn") ? new Date(String(fd.get("followUpOn")) + "T00:00:00") : null;
  await db.enquiry.updateMany({ where: { id, organizationId: s.org.id, status: { not: "ADMITTED" } }, data: { status, closedReason: status === "CLOSED" ? reason ?? "Not interested" : null, followUpOn } });
  revalidatePath("/school/enquiries");
}

export async function ensureYear() {
  const s = await schoolCtx();
  return currentYear(s.org.id);
}
