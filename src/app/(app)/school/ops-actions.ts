"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, canManage } from "@/lib/auth";
import { allStudentFees, currentYear, nextNumber, schoolCtx, studentFees } from "@/lib/school-data";
import { academicYear, grade, toPaise } from "@/lib/school";
import { sendMail } from "@/lib/mailer";
import { inr, date } from "@/lib/format";
import type { ActionState } from "@/components/action-form";

const fail = (e: unknown): ActionState => ({ error: e instanceof Error ? e.message : "Something went wrong." });
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date.");

// ───────────── Fees ─────────────

export async function addFeeItem(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await schoolCtx("admin");
    const p = z.object({
      name: z.string().trim().min(2, "Name the fee, e.g. Tuition – Term 1.").max(60),
      amount: z.coerce.number().positive("Enter the amount.").max(1e8),
      dueDate: ymd,
    }).safeParse(Object.fromEntries(fd));
    if (!p.success) return { error: p.error.issues[0].message };
    const classIds = fd.getAll("classIds").map(String);
    if (!classIds.length) return { error: "Tick at least one class." };
    const classes = await db.schoolClass.findMany({ where: { id: { in: classIds }, organizationId: s.org.id } });
    if (classes.length !== classIds.length) return { error: "Class not found." };
    const year = await currentYear(s.org.id);
    await db.feeItem.createMany({ data: classes.map((c) => ({ organizationId: s.org.id, yearId: year.id, classId: c.id, name: p.data.name, amount: p.data.amount, dueDate: new Date(p.data.dueDate + "T00:00:00") })) });
    await audit(s, "fee.item", "feeItem", undefined, { name: p.data.name, amount: p.data.amount, classes: classes.length });
    revalidatePath("/school", "layout");
    return { ok: Date.now(), info: `Added "${p.data.name}" (${inr(p.data.amount)}) for ${classes.length} class${classes.length === 1 ? "" : "es"}.` };
  } catch (e) { return fail(e); }
}

export async function deleteFeeItem(fd: FormData) {
  const s = await schoolCtx("admin");
  const id = String(fd.get("id"));
  await db.feeItem.deleteMany({ where: { id, organizationId: s.org.id } });
  await audit(s, "fee.item.delete", "feeItem", id);
  revalidatePath("/school", "layout");
}

export async function collectFee(_: ActionState, fd: FormData): Promise<ActionState> {
  let id: string;
  try {
    const s = await schoolCtx("manage");
    const p = z.object({
      studentId: z.string(),
      amount: z.coerce.number().positive("Enter the amount received."),
      method: z.enum(["CASH", "UPI", "CHEQUE", "BANK_TRANSFER", "CARD"]),
      reference: z.string().trim().max(60).optional().transform((v) => v || null),
      paidOn: ymd,
    }).safeParse(Object.fromEntries(fd));
    if (!p.success) return { error: p.error.issues[0].message };
    const d = p.data;
    if (d.method !== "CASH" && !d.reference) return { error: d.method === "CHEQUE" ? "Enter the cheque number." : "Enter the UTR / transaction reference." };
    const paidOn = new Date(d.paidOn + "T00:00:00");
    if (paidOn > new Date()) return { error: "The payment date can't be in the future." };
    const { summary } = await studentFees(s.org.id, d.studentId);
    if (toPaise(d.amount) > summary.balance) return { error: `That's more than the ${inr(summary.balance / 100)} due this year.` };
    id = await db.$transaction(async (tx) => {
      const fy = academicYear(paidOn);
      const receiptNo = await nextNumber(tx, s.org.id, `RCPT:${fy}`, "RCPT", fy);
      const pay = await tx.feePayment.create({ data: { organizationId: s.org.id, studentId: d.studentId, receiptNo, amount: d.amount, method: d.method, reference: d.reference, paidOn, recordedById: s.user.id } });
      return pay.id;
    });
    await audit(s, "fee.collect", "student", d.studentId, { amount: d.amount, method: d.method });
  } catch (e) { return fail(e); }
  redirect(`/school/fees/receipts/${id}`);
}

export async function cancelReceipt(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await schoolCtx("admin");
    const reason = String(fd.get("reason") ?? "").trim();
    if (reason.length < 3) return { error: "Say why the receipt is being cancelled." };
    const r = await db.feePayment.updateMany({ where: { id: String(fd.get("id")), organizationId: s.org.id, cancelledAt: null }, data: { cancelledAt: new Date(), cancelReason: reason.slice(0, 200) } });
    if (!r.count) return { error: "Receipt not found or already cancelled." };
    await audit(s, "fee.cancel", "feePayment", String(fd.get("id")), { reason });
    revalidatePath("/school", "layout");
    return { ok: Date.now(), info: "Receipt cancelled. The amount is due again." };
  } catch (e) { return fail(e); }
}

/** Email every parent of a student with overdue fees (only those with an email address). */
export async function sendFeeReminders(): Promise<ActionState> {
  try {
    const s = await schoolCtx("manage");
    const rows = (await allStudentFees(s.org.id)).filter((r) => r.summary.overdue > 0);
    let sent = 0;
    for (const { student, summary } of rows) {
      if (!student.guardianEmail) continue;
      await sendMail(student.guardianEmail, `Fee reminder: ${student.name} – ${inr(summary.overdue / 100)} overdue`,
        `Dear Parent,\n\nThis is a gentle reminder that school fees of ${inr(summary.overdue / 100)} for ${student.name} (${student.section ? `${student.section.class.name}-${student.section.name}` : ""}, admission no. ${student.admissionNo}) are overdue.\nTotal balance for the year: ${inr(summary.balance / 100)}.\n\nPlease pay at the school fee counter, or contact the office if you have already paid.\n\nRegards,\n${s.org.name}`);
      sent++;
    }
    await audit(s, "fee.remind", "student", undefined, { sent, overdue: rows.length });
    return { ok: Date.now(), info: `Reminder emailed to ${sent} parent${sent === 1 ? "" : "s"}. ${rows.length - sent} overdue student${rows.length - sent === 1 ? " has" : "s have"} no email; use WhatsApp from the list.` };
  } catch (e) { return fail(e); }
}

// ───────────── Attendance ─────────────

export async function saveAttendance(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await schoolCtx("edit");
    const sectionId = String(fd.get("sectionId"));
    const dateStr = ymd.parse(fd.get("date"));
    const day = new Date(dateStr + "T00:00:00Z");
    if (dateStr > new Date().toISOString().slice(0, 10)) return { error: "You can't take attendance for a future date." };
    const sec = await db.section.findFirst({ where: { id: sectionId, class: { organizationId: s.org.id } }, include: { class: true, students: { where: { status: "ACTIVE" } } } });
    if (!sec) return { error: "Section not found." };
    if (!canManage(s.role) && sec.classTeacherId !== s.user.id) return { error: "Only the class teacher or the office can take attendance for this section." };
    const marks = sec.students.map((st) => {
      const v = String(fd.get(`s-${st.id}`) ?? "PRESENT");
      return { studentId: st.id, status: (["PRESENT", "ABSENT", "LATE", "LEAVE"].includes(v) ? v : "PRESENT") as "PRESENT" | "ABSENT" | "LATE" | "LEAVE" };
    });
    await db.$transaction(async (tx) => {
      const d = await tx.attendanceDay.upsert({ where: { sectionId_date: { sectionId, date: day } }, create: { sectionId, date: day, takenById: s.user.id }, update: { takenById: s.user.id, takenAt: new Date() } });
      await tx.attendanceMark.deleteMany({ where: { dayId: d.id } });
      await tx.attendanceMark.createMany({ data: marks.map((m) => ({ ...m, dayId: d.id })) });
    });
    const absent = marks.filter((m) => m.status === "ABSENT").length;
    let mailed = 0;
    if (fd.get("notify") === "1" && absent) {
      const ids = marks.filter((m) => m.status === "ABSENT").map((m) => m.studentId);
      for (const st of sec.students.filter((x) => ids.includes(x.id) && x.guardianEmail)) {
        await sendMail(st.guardianEmail!, `${st.name} was absent today`, `Dear Parent,\n\n${st.name} (${sec.class.name}-${sec.name}) was marked absent on ${date(day)}.\nIf this is unexpected, please contact the class teacher.\n\nRegards,\n${s.org.name}`);
        mailed++;
      }
      await db.attendanceDay.update({ where: { sectionId_date: { sectionId, date: day } }, data: { notifiedAt: new Date() } });
    }
    await audit(s, "attendance.save", "section", sectionId, { date: dateStr, absent });
    revalidatePath("/school", "layout");
    return { ok: Date.now(), info: `Saved: ${marks.length - absent} present, ${absent} absent.${mailed ? ` Emailed ${mailed} parent${mailed === 1 ? "" : "s"}.` : ""}` };
  } catch (e) { return fail(e); }
}

// ───────────── Exams & marks ─────────────

export async function createExam(_: ActionState, fd: FormData): Promise<ActionState> {
  let id: string;
  try {
    const s = await schoolCtx("manage");
    const name = z.string().trim().min(2, "Name the exam.").max(60).parse(fd.get("name"));
    const maxMarks = z.coerce.number().int().min(5, "Maximum marks must be at least 5.").max(1000).parse(fd.get("maxMarks"));
    const classIds = fd.getAll("classIds").map(String);
    const subjectIds = fd.getAll("subjectIds").map(String);
    if (!classIds.length) return { error: "Tick at least one class." };
    if (!subjectIds.length) return { error: "Tick at least one subject." };
    const [classes, subjects] = await Promise.all([
      db.schoolClass.findMany({ where: { id: { in: classIds }, organizationId: s.org.id } }),
      db.subject.findMany({ where: { id: { in: subjectIds }, organizationId: s.org.id } }),
    ]);
    if (classes.length !== classIds.length || subjects.length !== subjectIds.length) return { error: "Class or subject not found." };
    const year = await currentYear(s.org.id);
    const exam = await db.exam.create({
      data: {
        organizationId: s.org.id, yearId: year.id, name, startsOn: fd.get("startsOn") ? new Date(String(fd.get("startsOn")) + "T00:00:00") : null,
        papers: { create: classes.flatMap((c) => subjects.map((sub) => ({ classId: c.id, subjectId: sub.id, maxMarks }))) },
      },
    });
    await audit(s, "exam.create", "exam", exam.id);
    id = exam.id;
  } catch (e) { return fail(e); }
  redirect(`/school/exams/${id}`);
}

export async function saveMarks(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await schoolCtx("edit");
    const paper = await db.examPaper.findFirst({ where: { id: String(fd.get("paperId")), exam: { organizationId: s.org.id } }, include: { exam: true, subject: true } });
    if (!paper) return { error: "Paper not found." };
    if (paper.exam.published) return { error: "Results are published. Unpublish them to change marks." };
    const sectionId = String(fd.get("sectionId"));
    const students = await db.student.findMany({ where: { sectionId, organizationId: s.org.id, status: "ACTIVE", section: { classId: paper.classId } } });
    const rows: { studentId: string; marks: number | null; absent: boolean }[] = [];
    for (const st of students) {
      const raw = String(fd.get(`m-${st.id}`) ?? "").trim().toUpperCase();
      if (raw === "") continue;
      if (raw === "AB") { rows.push({ studentId: st.id, marks: null, absent: true }); continue; }
      const v = Number(raw);
      if (!Number.isFinite(v) || v < 0 || v > paper.maxMarks || Math.round(v * 2) !== v * 2) return { error: `${st.name}: enter marks from 0 to ${paper.maxMarks} (halves allowed), or AB for absent.` };
      rows.push({ studentId: st.id, marks: v, absent: false });
    }
    await db.$transaction(rows.map((r) => db.mark.upsert({
      where: { paperId_studentId: { paperId: paper.id, studentId: r.studentId } },
      create: { paperId: paper.id, ...r }, update: { marks: r.marks, absent: r.absent },
    })));
    await audit(s, "marks.save", "examPaper", paper.id, { count: rows.length });
    revalidatePath(`/school/exams/${paper.examId}`);
    return { ok: Date.now(), info: `Saved ${paper.subject.name} marks for ${rows.length} student${rows.length === 1 ? "" : "s"}.` };
  } catch (e) { return fail(e); }
}

export async function publishExam(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await schoolCtx("manage");
    const exam = await db.exam.findFirst({ where: { id: String(fd.get("id")), organizationId: s.org.id }, include: { papers: { include: { marks: true, subject: true } } } });
    if (!exam) return { error: "Exam not found." };
    const publish = fd.get("publish") === "1";
    await db.exam.update({ where: { id: exam.id }, data: { published: publish } });
    let mailed = 0;
    if (publish && fd.get("notify") === "1") {
      const students = await db.student.findMany({ where: { organizationId: s.org.id, status: "ACTIVE", guardianEmail: { not: null }, section: { classId: { in: [...new Set(exam.papers.map((p) => p.classId))] } } } });
      for (const st of students) {
        const mine = exam.papers.filter((p) => st.sectionId && p.marks.some((m) => m.studentId === st.id));
        if (!mine.length) continue;
        const lines = mine.map((p) => { const m = p.marks.find((x) => x.studentId === st.id)!; return `${p.subject.name}: ${m.absent ? "Absent" : `${Number(m.marks)} / ${p.maxMarks}`}`; });
        const got = mine.reduce((n, p) => n + Number(p.marks.find((x) => x.studentId === st.id)!.marks ?? 0), 0);
        const max = mine.reduce((n, p) => n + p.maxMarks, 0);
        const pct = (got / max) * 100;
        await sendMail(st.guardianEmail!, `${exam.name} results: ${st.name}`, `Dear Parent,\n\n${exam.name} results for ${st.name}:\n\n${lines.join("\n")}\n\nTotal: ${got} / ${max} (${pct.toFixed(1)}%, grade ${grade(pct)})\n\nThe full report card is available from the school office.\n\nRegards,\n${s.org.name}`);
        mailed++;
      }
    }
    await audit(s, publish ? "exam.publish" : "exam.unpublish", "exam", exam.id);
    revalidatePath(`/school/exams/${exam.id}`);
    return { ok: Date.now(), info: publish ? `Results published.${mailed ? ` Emailed ${mailed} parent${mailed === 1 ? "" : "s"}.` : ""}` : "Results unpublished. Marks can be changed again." };
  } catch (e) { return fail(e); }
}

// ───────────── Circulars ─────────────

export async function sendCircular(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await schoolCtx("manage");
    const p = z.object({
      title: z.string().trim().min(3, "Add a title.").max(120),
      body: z.string().trim().min(10, "Write the circular.").max(8000),
      audience: z.string().regex(/^(all|class:[\w-]+|section:[\w-]+)$/),
    }).safeParse(Object.fromEntries(fd));
    if (!p.success) return { error: p.error.issues[0].message };
    const [kind, id] = p.data.audience.split(":");
    let label = "Whole school";
    const where: Parameters<typeof db.student.findMany>[0] = { where: { organizationId: s.org.id, status: "ACTIVE" } };
    if (kind === "class") {
      const c = await db.schoolClass.findFirst({ where: { id, organizationId: s.org.id } });
      if (!c) return { error: "Class not found." };
      label = c.name; where!.where = { ...where!.where, section: { classId: c.id } };
    } else if (kind === "section") {
      const sec = await db.section.findFirst({ where: { id, class: { organizationId: s.org.id } }, include: { class: true } });
      if (!sec) return { error: "Section not found." };
      label = `${sec.class.name} – ${sec.name}`; where!.where = { ...where!.where, sectionId: sec.id };
    }
    const students = await db.student.findMany({ ...where, select: { guardianEmail: true } });
    const emails = [...new Set(students.map((x) => x.guardianEmail?.toLowerCase()).filter(Boolean))] as string[];
    for (const e of emails) await sendMail(e, `${s.org.name}: ${p.data.title}`, `${p.data.body}\n\n— ${s.org.name}`);
    await db.circular.create({ data: { organizationId: s.org.id, title: p.data.title, body: p.data.body, audience: p.data.audience, audienceLabel: label, recipients: emails.length, sentById: s.user.id } });
    await audit(s, "circular.send", "circular", undefined, { audience: label, recipients: emails.length });
    revalidatePath("/school/circulars");
    return { ok: Date.now(), info: `Sent to ${emails.length} parent email${emails.length === 1 ? "" : "s"} (${label}). ${students.length - emails.length} student${students.length - emails.length === 1 ? " has" : "s have"} no parent email.` };
  } catch (e) { return fail(e); }
}
