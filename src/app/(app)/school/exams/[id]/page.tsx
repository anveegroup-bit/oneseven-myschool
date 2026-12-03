import Link from "next/link";
import { notFound } from "next/navigation";
import { canManage, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { InfoForm } from "@/components/info-form";
import { Chip } from "@/components/school-ui";
import { OS, PageHeader } from "@/components/ui";
import { publishExam } from "../../ops-actions";

export default async function ExamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession({ app: "school" });
  const exam = await db.exam.findFirst({
    where: { id, organizationId: s.org.id },
    include: { papers: { include: { subject: true, class: { include: { sections: { orderBy: { name: "asc" }, include: { _count: { select: { students: { where: { status: "ACTIVE" } } } } } } } }, marks: { select: { student: { select: { sectionId: true } } } } } } },
  });
  if (!exam) notFound();
  const classes = [...new Map(exam.papers.map((p) => [p.classId, p.class])).values()].sort((a, b) => a.position - b.position);
  return (
    <>
      <PageHeader eyebrow={<><OS /> My School · Exam</>} title={exam.name} subtitle={exam.published ? "Results published. Unpublish to change marks." : "Enter marks for each class, section and subject."}
        crumbs={[{ href: "/school/exams", label: "Exams" }]} actions={<Chip label={exam.published ? "Published" : "Marks entry"} dot={exam.published ? "#4FD1A5" : "#F5B544"} />} />
      {canManage(s.role) && (
        <section className="card mb-6 p-[22px]">
          <InfoForm action={publishExam} reset={false} className="flex flex-wrap items-center gap-4">
            <input type="hidden" name="id" value={exam.id} /><input type="hidden" name="publish" value={exam.published ? "0" : "1"} />
            {!exam.published && <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" name="notify" value="1" defaultChecked className="h-4 w-4" /> Email each parent their child&apos;s marks</label>}
            <button className={exam.published ? "btn-secondary" : "btn-primary"}>{exam.published ? "Unpublish results" : "Publish results"}</button>
          </InfoForm>
        </section>
      )}
      <div className="space-y-6">
        {classes.map((c) => (
          <section key={c.id} className="card min-w-0 p-[22px]" aria-labelledby={`c-${c.id}`}>
            <h2 id={`c-${c.id}`} className="text-xl">{c.name}</h2>
            {c.sections.map((sec) => (
              <div key={sec.id} className="mt-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-[17px]">Section {sec.name} <span className="text-sm text-muted-2">· {sec._count.students} students</span></h3>
                  <Link className="link text-sm" href={`/school/exams/${exam.id}/results?section=${sec.id}`}>Results and report cards →</Link>
                </div>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {exam.papers.filter((p) => p.classId === c.id).sort((a, b) => a.subject.position - b.subject.position).map((p) => {
                    const done = p.marks.filter((m) => m.student.sectionId === sec.id).length;
                    const full = sec._count.students > 0 && done >= sec._count.students;
                    return (
                      <li key={p.id}>
                        <Link href={`/school/exams/${exam.id}/marks?paper=${p.id}&section=${sec.id}`}
                          className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-sm ${full ? "border-ok/50 text-ok" : done ? "border-amber-300/50 text-amber-200" : "border-line text-muted hover:text-ink"}`}>
                          {p.subject.name} <span className="text-xs opacity-80">{done}/{sec._count.students}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}
