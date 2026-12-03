/** Pure My School rules (no database), unit-tested in tests/unit/school.test.ts. All money in paise. */

export const toPaise = (rupees: number | string) => Math.round(Number(rupees) * 100);

export type FeeItemIn = { id: string; name: string; amount: number; dueDate: Date }; // amount in paise
export type FeeLine = FeeItemIn & { concession: number; payable: number; paid: number; balance: number; status: "PAID" | "PART" | "DUE" | "OVERDUE" | "UPCOMING" };

/**
 * Apply the student's concession % to each item, then spread what they have paid over the
 * items oldest-due first. Overdue = unpaid balance after the due date.
 */
export function allocateFees(items: FeeItemIn[], concessionPct: number, paid: number, today: Date): FeeLine[] {
  let left = paid;
  const day = new Date(today); day.setHours(0, 0, 0, 0);
  return [...items].sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime() || a.name.localeCompare(b.name)).map((it) => {
    const concession = Math.round((it.amount * concessionPct) / 100);
    const payable = it.amount - concession;
    const take = Math.min(left, payable);
    left -= take;
    const balance = payable - take;
    const status = balance === 0 ? "PAID" : take > 0 ? "PART" : it.dueDate < day ? "OVERDUE" : it.dueDate.getTime() - day.getTime() <= 30 * 864e5 ? "DUE" : "UPCOMING";
    return { ...it, concession, payable, paid: take, balance, status: status === "PART" && it.dueDate < day ? "OVERDUE" : status };
  });
}

export function feeSummary(lines: FeeLine[], today: Date) {
  const day = new Date(today); day.setHours(0, 0, 0, 0);
  const sum = (f: (l: FeeLine) => number) => lines.reduce((n, l) => n + f(l), 0);
  return {
    payable: sum((l) => l.payable), paid: sum((l) => l.paid), balance: sum((l) => l.balance),
    overdue: sum((l) => (l.dueDate < day ? l.balance : 0)), concession: sum((l) => l.concession),
  };
}

/** CBSE-style 8-point grade from a percentage. */
export const GRADES: [number, string][] = [[91, "A1"], [81, "A2"], [71, "B1"], [61, "B2"], [51, "C1"], [41, "C2"], [33, "D"], [0, "E"]];
export function grade(pct: number): string {
  const p = Math.round(pct * 100) / 100;
  return GRADES.find(([min]) => p >= min)![1];
}

/** Attendance % = present or late, out of days marked; leave counts as not present. One decimal. */
export function attendancePct(c: { present: number; late: number; absent: number; leave: number }): number | null {
  const total = c.present + c.late + c.absent + c.leave;
  return total ? Math.round(((c.present + c.late) / total) * 1000) / 10 : null;
}

/** Standard competition ranking: equal totals share a rank and the next rank is skipped (1, 2, 2, 4). */
export function rank<T>(rows: T[], score: (r: T) => number): (T & { rank: number })[] {
  const sorted = [...rows].sort((a, b) => score(b) - score(a));
  return sorted.map((r, i) => ({ ...r, rank: i > 0 && score(sorted[i - 1]) === score(r) ? 0 : i + 1 }))
    .map((r, i, arr) => ({ ...r, rank: r.rank || arr.slice(0, i).reverse().find((x) => x.rank)!.rank }));
}

/** Indian academic / financial year label, April to March: 2026-12-03 → "2026-27". */
export function academicYear(d: Date): string {
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
}

export const formatNo = (prefix: string, period: string, n: number) => `${prefix}/${period}/${String(n).padStart(4, "0")}`;

export const ATTENDANCE_LABEL = { PRESENT: "Present", ABSENT: "Absent", LATE: "Late", LEAVE: "Leave" } as const;
export const FEE_METHODS = [["CASH", "Cash"], ["UPI", "UPI"], ["CHEQUE", "Cheque"], ["BANK_TRANSFER", "Bank transfer"], ["CARD", "Card"]] as const;
