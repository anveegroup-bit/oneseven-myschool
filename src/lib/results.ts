import "server-only";
import { db } from "./db";
import { grade, rank } from "./school";

/** Section results for one exam: per-student subject marks, total, %, grade and class rank. */
export async function sectionResults(examId: string, sectionId: string, orgId: string) {
  const sec = await db.section.findFirst({ where: { id: sectionId, class: { organizationId: orgId } }, include: { class: true } });
  if (!sec) return null;
  const exam = await db.exam.findFirst({ where: { id: examId, organizationId: orgId }, include: { papers: { where: { classId: sec.classId }, include: { subject: true }, orderBy: { subject: { position: "asc" } } } } });
  if (!exam) return null;
  const students = await db.student.findMany({ where: { sectionId, status: "ACTIVE" }, orderBy: [{ rollNo: "asc" }, { name: "asc" }], include: { marks: { where: { paperId: { in: exam.papers.map((p) => p.id) } } } } });
  const rows = students.map((st) => {
    const subjects = exam.papers.map((p) => {
      const m = st.marks.find((x) => x.paperId === p.id);
      const got = m && !m.absent && m.marks !== null ? Number(m.marks) : null;
      return { paperId: p.id, subject: p.subject.name, max: p.maxMarks, marks: got, absent: !!m?.absent, entered: !!m, grade: got === null ? null : grade((got / p.maxMarks) * 100) };
    });
    const total = subjects.reduce((n, x) => n + (x.marks ?? 0), 0);
    const max = subjects.reduce((n, x) => n + x.max, 0);
    const pct = max ? (total / max) * 100 : 0;
    return { student: st, subjects, total, max, pct, grade: grade(pct), complete: subjects.every((x) => x.entered) };
  });
  return { exam, section: sec, rows: rank(rows, (r) => r.total) };
}
