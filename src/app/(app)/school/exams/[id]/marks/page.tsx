import { notFound } from "next/navigation";
import { canEdit, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { InfoForm } from "@/components/info-form";
import { OS, PageHeader } from "@/components/ui";
import { saveMarks } from "../../../ops-actions";

export const metadata = { title: "Enter marks" };

export default async function MarksEntry({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ paper?: string; section?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireSession({ app: "school" });
  const paper = await db.examPaper.findFirst({ where: { id: sp.paper, examId: id, exam: { organizationId: s.org.id } }, include: { exam: true, subject: true, class: true } });
  const sec = paper ? await db.section.findFirst({ where: { id: sp.section, classId: paper.classId } }) : null;
  if (!paper || !sec) notFound();
  const students = await db.student.findMany({ where: { sectionId: sec.id, status: "ACTIVE" }, orderBy: [{ rollNo: "asc" }, { name: "asc" }], include: { marks: { where: { paperId: paper.id } } } });
  const locked = paper.exam.published || !canEdit(s.role);
  return (
    <>
      <PageHeader eyebrow={<><OS /> My School · {paper.exam.name}</>} title={`${paper.subject.name} · ${paper.class.name} – ${sec.name}`} subtitle={`Out of ${paper.maxMarks}. Type AB for absent; leave blank if not yet marked.`}
        crumbs={[{ href: `/school/exams/${id}`, label: paper.exam.name }]} />
      <InfoForm action={saveMarks} reset={false} className="card max-w-2xl space-y-4 p-[22px]">
        <input type="hidden" name="paperId" value={paper.id} /><input type="hidden" name="sectionId" value={sec.id} />
        <ul className="divide-y divide-line">
          {students.map((st) => {
            const m = st.marks[0];
            const v = m ? (m.absent ? "AB" : String(Number(m.marks))) : "";
            return (
              <li key={st.id} className="flex items-center justify-between gap-3 py-2">
                <label htmlFor={`m-${st.id}`} className="text-[15px] text-ink"><span className="mr-2 inline-block w-7 text-muted-2">{st.rollNo ?? "–"}</span>{st.name}</label>
                <input className="input w-24 text-right" id={`m-${st.id}`} name={`m-${st.id}`} defaultValue={v} inputMode="decimal" pattern="([0-9]+(\.5)?|[Aa][Bb])" disabled={locked} />
              </li>
            );
          })}
        </ul>
        {!students.length && <p className="text-muted">No students in this section.</p>}
        {!locked && students.length > 0 && <button className="btn-primary">Save marks</button>}
        {paper.exam.published && <p className="text-sm text-muted">Results are published, so marks are locked.</p>}
      </InfoForm>
    </>
  );
}
