import { test } from "node:test";
import assert from "node:assert/strict";
import { academicYear, allocateFees, attendancePct, feeSummary, formatNo, grade, rank } from "../../src/lib/school";

const d = (s: string) => new Date(s + "T00:00:00");
const items = [
  { id: "t2", name: "Tuition – Term 2", amount: 1800000, dueDate: d("2026-10-10") },
  { id: "t1", name: "Tuition – Term 1", amount: 1800000, dueDate: d("2026-06-10") },
  { id: "tr", name: "Transport – Year", amount: 900000, dueDate: d("2027-01-10") },
];

test("fees: oldest due paid first, overdue and upcoming", () => {
  const l = allocateFees(items, 0, 2500000, d("2026-12-03"));
  assert.deepEqual(l.map((x) => [x.id, x.paid, x.balance, x.status]), [
    ["t1", 1800000, 0, "PAID"], ["t2", 700000, 1100000, "OVERDUE"], ["tr", 0, 900000, "UPCOMING"],
  ]);
  const s = feeSummary(l, d("2026-12-03"));
  assert.deepEqual(s, { payable: 4500000, paid: 2500000, balance: 2000000, overdue: 1100000, concession: 0 });
});

test("fees: concession % reduces every item; due within 30 days", () => {
  const l = allocateFees(items, 10, 0, d("2026-12-20"));
  assert.deepEqual(l.map((x) => x.payable), [1620000, 1620000, 810000]);
  assert.equal(l[2].status, "DUE"); // 10 Jan is within 30 days of 20 Dec
  assert.equal(feeSummary(l, d("2026-12-20")).concession, 450000);
});

test("CBSE grades at the boundaries", () => {
  assert.deepEqual([100, 91, 90.99, 81, 71, 61, 51, 41, 33, 32.99, 0].map(grade), ["A1", "A1", "A2", "A2", "B1", "B2", "C1", "C2", "D", "E", "E"]);
});

test("attendance %", () => {
  assert.equal(attendancePct({ present: 18, late: 1, absent: 1, leave: 0 }), 95);
  assert.equal(attendancePct({ present: 2, late: 0, absent: 0, leave: 1 }), 66.7);
  assert.equal(attendancePct({ present: 0, late: 0, absent: 0, leave: 0 }), null);
});

test("ranks share ties and skip", () => {
  const r = rank([{ n: "a", t: 90 }, { n: "b", t: 95 }, { n: "c", t: 90 }, { n: "d", t: 80 }], (x) => x.t);
  assert.deepEqual(r.map((x) => [x.n, x.rank]), [["b", 1], ["a", 2], ["c", 2], ["d", 4]]);
});

test("academic year and numbers", () => {
  assert.equal(academicYear(d("2026-12-03")), "2026-27");
  assert.equal(academicYear(d("2027-03-31")), "2026-27");
  assert.equal(academicYear(d("2027-04-01")), "2027-28");
  assert.equal(formatNo("RCPT", "2026-27", 7), "RCPT/2026-27/0007");
});
