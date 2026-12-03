import Link from "next/link";
import { canManage, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { currentYear } from "@/lib/school-data";
import { date } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { Chip } from "@/components/school-ui";
import { Empty, OS, PageHeader } from "@/components/ui";
import { createExam } from "../ops-actions";

export const metadata = { title: "Exams & results" };

export default async function Exams() {
  const s = await requireSession({ app: "school" });
  const year = await currentYear(s.org.id);
  const [exams, classes, subjects] = await Promise.all([
    db.exam.findMany({ where: { organizationId: s.org.id, yearId: year.id }, orderBy: [{ startsOn: "desc" }, { name: "asc" }], include: { papers: { include: { _count: { select: { marks: true } } } } } }),
    db.schoolClass.findMany({ where: { organizationId: s.org.id }, orderBy: { position: "asc" } }),
    db.subject.findMany({ where: { organizationId: s.org.id }, orderBy: { position: "asc" } }),
  ]);
  const manage = canManage(s.role);
  return (
    <>
      <PageHeader eyebrow={<><OS /> My School</>} title="Exams & results" subtitle={`Academic year ${year.name}`} />
      <div className={`grid grid-cols-1 gap-6 ${manage ? "lg:grid-cols-[1fr_340px]" : ""}`}>
        {exams.length ? (
          <ul className="min-w-0 space-y-3">
            {exams.map((e) => {
              const classesIn = new Set(e.papers.map((p) => p.classId)).size;
              const entered = e.papers.filter((p) => p._count.marks > 0).length;
              return (
                <li key={e.id}><Link href={`/school/exams/${e.id}`} className="card card-hover flex flex-wrap items-center justify-between gap-3 p-4">
                  <div><p className="text-[17px] text-ink">{e.name}</p><p className="text-sm text-muted-2">{e.startsOn ? `${date(e.startsOn)} · ` : ""}{classesIn} classes · marks entered for {entered} of {e.papers.length} papers</p></div>
                  <Chip label={e.published ? "Published" : "Marks entry"} dot={e.published ? "#4FD1A5" : "#F5B544"} />
                </Link></li>
              );
            })}
          </ul>
        ) : <Empty title="No exams yet." />}
        {manage && (
          <section className="card self-start p-[22px]" aria-labelledby="add-h">
            <h2 id="add-h" className="mb-3 text-xl">New exam</h2>
            {classes.length && subjects.length ? (
              <ActionForm action={createExam} resetOnSuccess={false} className="space-y-3">
                <div><label className="label" htmlFor="name">Exam name</label><input className="input" id="name" name="name" required placeholder="e.g. Half-yearly exam" /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className="label" htmlFor="startsOn">Starts on</label><input className="input" id="startsOn" name="startsOn" type="date" /></div>
                  <div><label className="label" htmlFor="maxMarks">Max marks / subject</label><input className="input" id="maxMarks" name="maxMarks" type="number" min="5" max="1000" defaultValue={100} required /></div>
                </div>
                <fieldset><legend className="label">Classes</legend>
                  <div className="grid grid-cols-2 gap-1">{classes.map((c) => <label key={c.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="classIds" value={c.id} className="h-4 w-4" defaultChecked />{c.name}</label>)}</div></fieldset>
                <fieldset><legend className="label">Subjects</legend>
                  <div className="grid grid-cols-2 gap-1">{subjects.map((x) => <label key={x.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="subjectIds" value={x.id} className="h-4 w-4" defaultChecked />{x.name}</label>)}</div></fieldset>
                <button className="btn-primary w-full">Create exam</button>
              </ActionForm>
            ) : <p className="text-sm text-muted">Add classes and subjects in School setup first.</p>}
          </section>
        )}
      </div>
    </>
  );
}
