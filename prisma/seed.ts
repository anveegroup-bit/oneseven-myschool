/* oneSEVEN My School demo data: run with `npm run db:seed`. Login: demo@oneseven.local / demo12345 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { academicYear } from "../src/lib/school";

const db = new PrismaClient();

async function main() {
  const email = "demo@oneseven.local";
  const existing = await db.user.findUnique({ where: { email } });
  if (existing && process.env.SEED_IF_MISSING === "1") {
    console.log("Demo data already present, skipping.");
    return;
  }
  if (existing) {
    const m = await db.membership.findFirst({ where: { userId: existing.id } });
    if (m) await db.organization.delete({ where: { id: m.organizationId } });
    await db.user.delete({ where: { id: existing.id } });
    await db.user.deleteMany({ where: { email: { in: ["priya@oneseven.local", "rahul@oneseven.local"] } } });
  }
  const hash = await bcrypt.hash("demo12345", 12);
  const org = await db.organization.create({ data: { name: "Gyanodaya Public School, Pune", city: "Pune" } });

  const owner = await db.user.create({ data: { name: "Anand Kulkarni (Principal)", email, passwordHash: hash } });
  const priya = await db.user.create({ data: { name: "Priya Deshmukh (Office)", email: "priya@oneseven.local", passwordHash: hash } });
  const rahul = await db.user.create({ data: { name: "Rahul Patil (Teacher)", email: "rahul@oneseven.local", passwordHash: hash } });
  await db.membership.createMany({
    data: [
      { userId: owner.id, organizationId: org.id, role: "OWNER" },
      { userId: priya.id, organizationId: org.id, role: "MANAGER" },
      { userId: rahul.id, organizationId: org.id, role: "AGENT" },
    ],
  });

  await seedSchool(org.id, { owner, office: priya, teacher: rahul });
  console.log("Seeded demo organisation. Sign in as demo@oneseven.local / demo12345");
}

/** My School demo: classes, students, fee structure and receipts, two weeks of attendance, exams, enquiries. */
async function seedSchool(orgId: string, team: { owner: { id: string }; office: { id: string }; teacher: { id: string } }) {
  await db.subscription.create({ data: { organizationId: orgId, appKey: "school", status: "ACTIVE", plan: "PROFESSIONAL" } });
  const now = new Date();
  const yName = academicYear(now); const y = Number(yName.slice(0, 4));
  const year = await db.academicYear.create({ data: { organizationId: orgId, name: yName, startDate: new Date(y, 3, 1), endDate: new Date(y + 1, 2, 31), current: true } });
  const subjects = await Promise.all(["English", "Hindi", "Marathi", "Mathematics", "Science", "Social Studies"].map((name, i) => db.subject.create({ data: { organizationId: orgId, name, position: i } })));
  const classNames = ["Class 1", "Class 5", "Class 8", "Class 10"];
  const classes = await Promise.all(classNames.map((name, i) => db.schoolClass.create({ data: { organizationId: orgId, name, position: i, sections: { create: [{ name: "A" }, { name: "B" }] } }, include: { sections: { orderBy: { name: "asc" } } } })));
  await db.section.update({ where: { id: classes[1].sections[0].id }, data: { classTeacherId: team.teacher.id } }); // Rahul: Class 5-A
  await db.section.update({ where: { id: classes[2].sections[0].id }, data: { classTeacherId: team.office.id } });
  const fees: [string, number, number, number][] = [["Annual charges", 4, 15, 0.25], ["Tuition – Term 1", 6, 10, 1], ["Tuition – Term 2", 10, 10, 1], ["Tuition – Term 3", 1, 10, 1]];
  for (const [i, c] of classes.entries()) {
    const base = [12000, 16000, 20000, 24000][i];
    await db.feeItem.createMany({ data: fees.map(([name, m, d, k]) => ({ organizationId: orgId, yearId: year.id, classId: c.id, name, amount: Math.round(base * k), dueDate: new Date(m >= 4 ? y : y + 1, m - 1, d) })) });
  }
  const first = ["Aarav", "Ananya", "Vihaan", "Diya", "Arjun", "Ishita", "Reyansh", "Saanvi", "Kabir", "Myra", "Atharva", "Anvi"];
  const last = ["Patil", "Kulkarni", "Deshmukh", "Joshi", "Shinde", "Pawar", "Gokhale", "Jadhav", "Kale", "More", "Bhosale", "Iyer"];
  let n = 0, rcpt = 0;
  const rcptFy = academicYear(now);
  for (const c of classes) for (const sec of c.sections) for (let r = 1; r <= 6; r++) {
    n++;
    const f = first[(n * 7) % 12], l = last[(n * 5) % 12];
    const st = await db.student.create({ data: {
      organizationId: orgId, admissionNo: `ADM/${y}/${String(n).padStart(4, "0")}`, name: `${f} ${l}`, gender: n % 2 ? "Boy" : "Girl", sectionId: sec.id, rollNo: r,
      fatherName: `${["Sanjay", "Rahul", "Amit", "Vikram", "Nitin", "Prashant"][n % 6]} ${l}`, motherName: `${["Meera", "Sneha", "Pooja", "Kavita", "Swati", "Neha"][n % 6]} ${l}`,
      guardianPhone: `98${String(22000000 + n * 1373).padStart(8, "0")}`, guardianEmail: n % 4 === 0 ? null : `parent${n}@example.com`,
      concessionPct: n % 9 === 0 ? 10 : 0, concessionNote: n % 9 === 0 ? "Sibling" : null, admittedOn: new Date(y - (n % 5), 5, 1),
    } });
    const items = await db.feeItem.findMany({ where: { classId: c.id, yearId: year.id }, orderBy: { dueDate: "asc" } });
    const payable = items.map((i) => Number(i.amount) * (1 - Number(st.concessionPct) / 100));
    const due = items.filter((i) => i.dueDate < now).length;
    const paidItems = n % 5 === 0 ? Math.max(0, due - 1) : n % 7 === 0 ? 1 : due; // some families behind
    let paidOn = new Date(y, 3, 20);
    for (let k = 0; k < paidItems; k++) {
      rcpt++;
      paidOn = new Date(Math.max(items[k].dueDate.getTime() - 3 * 864e5, new Date(y, 3, 5).getTime()));
      await db.feePayment.create({ data: { organizationId: orgId, studentId: st.id, receiptNo: `RCPT/${rcptFy}/${String(rcpt).padStart(4, "0")}`, amount: Math.round(payable[k]), method: ["UPI", "CASH", "CHEQUE", "BANK_TRANSFER"][rcpt % 4], reference: rcpt % 4 === 1 ? null : `4120${String(rcpt).padStart(8, "0")}`, paidOn, recordedById: team.office.id } });
    }
  }
  await db.counter.createMany({ data: [
    { organizationId: orgId, series: `ADM:${y}`, next: n + 1 }, { organizationId: orgId, series: `RCPT:${rcptFy}`, next: rcpt + 1 },
  ] });
  // Attendance for the last 10 school days (Mon–Sat), not today.
  const sections = classes.flatMap((c) => c.sections);
  let d = new Date(now.toISOString().slice(0, 10) + "T00:00:00Z"); let days = 0;
  while (days < 10) {
    d = new Date(d.getTime() - 864e5);
    if (d.getUTCDay() === 0) continue;
    days++;
    for (const [si, sec] of sections.entries()) {
      const sts = await db.student.findMany({ where: { sectionId: sec.id } });
      await db.attendanceDay.create({ data: { sectionId: sec.id, date: d, takenById: team.teacher.id, marks: { create: sts.map((st, k) => ({ studentId: st.id, status: (k + days + si) % 13 === 0 ? "ABSENT" : (k + days) % 17 === 0 ? "LATE" : "PRESENT" })) } } });
    }
  }
  // Exams: Unit Test 1 (published, all marks), Half-yearly (marks for Class 5 only).
  const ut = await db.exam.create({ data: { organizationId: orgId, yearId: year.id, name: "Unit Test 1", startsOn: new Date(y, 6, 15), published: true } });
  const hy = await db.exam.create({ data: { organizationId: orgId, yearId: year.id, name: "Half-yearly exam", startsOn: new Date(y, 9, 1) } });
  for (const [ei, exam] of [ut, hy].entries()) for (const c of classes) for (const sub of subjects) {
    const max = ei === 0 ? 25 : 80;
    const paper = await db.examPaper.create({ data: { examId: exam.id, classId: c.id, subjectId: sub.id, maxMarks: max } });
    if (ei === 1 && c.name !== "Class 5") continue;
    const sts = await db.student.findMany({ where: { section: { classId: c.id } } });
    await db.mark.createMany({ data: sts.map((st, k) => {
      const absent = (k + sub.position) % 23 === 0;
      const pct = 0.45 + (((k * 37 + sub.position * 11 + ei * 5) % 50) / 100);
      return { paperId: paper.id, studentId: st.id, absent, marks: absent ? null : Math.round(max * pct * 2) / 2 };
    }) });
  }
  const sec5 = classes[1];
  await db.enquiry.createMany({ data: [
    { organizationId: orgId, studentName: "Riya Sawant", classId: classes[0].id, parentName: "Ravi Sawant", phone: "9822055555", email: "ravi.sawant@example.com", source: "Walk-in", followUpOn: new Date(now.getTime() - 864e5), notes: "Wants transport from Kothrud." },
    { organizationId: orgId, studentName: "Ayaan Shaikh", classId: sec5.id, parentName: "Imran Shaikh", phone: "9822100001", source: "Website", status: "VISITED", followUpOn: new Date(now.getTime() + 2 * 864e5) },
    { organizationId: orgId, studentName: "Tara Nair", classId: classes[2].id, parentName: "Pooja Nair", phone: "9845100002", email: "pooja.nair@example.com", source: "Existing parent" },
    { organizationId: orgId, studentName: "Om Thakur", classId: classes[3].id, parentName: "Manoj Thakur", phone: "9890100005", source: "Phone", status: "CLOSED", closedReason: "Chose a school nearer home" },
  ] });
  await db.circular.create({ data: { organizationId: orgId, title: "Winter vacation", body: "Dear Parents,\n\nThe school will remain closed for winter vacation from 24 December to 1 January. Classes resume on 2 January.\n\nRegards,\nPrincipal", audience: "all", audienceLabel: "Whole school", recipients: 36, sentById: team.owner.id, sentAt: new Date(now.getTime() - 2 * 864e5) } });
}

main().finally(() => db.$disconnect());
