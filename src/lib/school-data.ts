import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { canEdit, canManage, canAdmin, requireSession, type SessionCtx } from "./auth";
import { academicYear, allocateFees, feeSummary, formatNo, toPaise } from "./school";

type Tx = Prisma.TransactionClient;

export async function schoolCtx(level: "view" | "edit" | "manage" | "admin" = "view"): Promise<SessionCtx> {
  const s = await requireSession({ app: "school" });
  const ok = level === "view" || (level === "admin" ? canAdmin(s.role) : level === "manage" ? canManage(s.role) : canEdit(s.role));
  if (!ok) throw new Error("Your role cannot do this.");
  return s;
}

/** The current academic year, created on first use (April–March). */
export async function currentYear(orgId: string) {
  const cur = await db.academicYear.findFirst({ where: { organizationId: orgId, current: true } });
  if (cur) return cur;
  const now = new Date();
  const name = academicYear(now);
  const y = Number(name.slice(0, 4));
  return db.academicYear.upsert({
    where: { organizationId_name: { organizationId: orgId, name } },
    create: { organizationId: orgId, name, startDate: new Date(y, 3, 1), endDate: new Date(y + 1, 2, 31), current: true },
    update: { current: true },
  });
}

export async function classTree(orgId: string) {
  return db.schoolClass.findMany({
    where: { organizationId: orgId }, orderBy: { position: "asc" },
    include: { sections: { orderBy: { name: "asc" }, include: { classTeacher: { select: { id: true, name: true } }, _count: { select: { students: { where: { status: "ACTIVE" } } } } } } },
  });
}

export const sectionLabel = (s: { name: string; class: { name: string } }) => `${s.class.name} – ${s.name}`;

export async function nextNumber(tx: Tx, orgId: string, series: string, prefix: string, period: string) {
  const c = await tx.counter.upsert({
    where: { organizationId_series: { organizationId: orgId, series } },
    create: { organizationId: orgId, series, next: 2 },
    update: { next: { increment: 1 } },
  });
  return formatNo(prefix, period, c.next - 1);
}

/** Fee position of one student for the current year: item-wise lines and totals (paise). */
export async function studentFees(orgId: string, studentId: string) {
  const year = await currentYear(orgId);
  const st = await db.student.findFirstOrThrow({ where: { id: studentId, organizationId: orgId }, include: { section: true } });
  const [items, paidAgg] = await Promise.all([
    st.section ? db.feeItem.findMany({ where: { organizationId: orgId, yearId: year.id, classId: st.section.classId } }) : Promise.resolve([]),
    db.feePayment.aggregate({ where: { studentId, cancelledAt: null, paidOn: { gte: year.startDate, lte: year.endDate } }, _sum: { amount: true } }),
  ]);
  const lines = allocateFees(items.map((i) => ({ id: i.id, name: i.name, amount: toPaise(String(i.amount)), dueDate: i.dueDate })), Number(st.concessionPct), toPaise(String(paidAgg._sum.amount ?? 0)), new Date());
  return { year, lines, summary: feeSummary(lines, new Date()) };
}

/** Fee position of every active student (for dues lists and the dashboard). */
export async function allStudentFees(orgId: string) {
  const year = await currentYear(orgId);
  const [students, items, paid] = await Promise.all([
    db.student.findMany({ where: { organizationId: orgId, status: "ACTIVE" }, include: { section: { include: { class: true } } }, orderBy: [{ name: "asc" }] }),
    db.feeItem.findMany({ where: { organizationId: orgId, yearId: year.id } }),
    db.feePayment.groupBy({ by: ["studentId"], where: { organizationId: orgId, cancelledAt: null, paidOn: { gte: year.startDate, lte: year.endDate } }, _sum: { amount: true } }),
  ]);
  const paidBy = new Map(paid.map((p) => [p.studentId, toPaise(String(p._sum.amount ?? 0))]));
  const today = new Date();
  return students.map((s) => {
    const its = s.section ? items.filter((i) => i.classId === s.section!.classId) : [];
    const lines = allocateFees(its.map((i) => ({ id: i.id, name: i.name, amount: toPaise(String(i.amount)), dueDate: i.dueDate })), Number(s.concessionPct), paidBy.get(s.id) ?? 0, today);
    return { student: s, summary: feeSummary(lines, today) };
  });
}
