import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { classTree, currentYear } from "@/lib/school-data";
import { date } from "@/lib/format";
import { InfoForm } from "@/components/info-form";
import { OS, PageHeader } from "@/components/ui";
import { addClass, addSection, addSubject, setClassTeacher } from "../actions";

export const metadata = { title: "School setup" };

export default async function Setup() {
  const s = await requireSession({ app: "school", roles: ["OWNER", "ADMIN"] });
  const [year, classes, subjects, staff] = await Promise.all([
    currentYear(s.org.id), classTree(s.org.id),
    db.subject.findMany({ where: { organizationId: s.org.id }, orderBy: { position: "asc" } }),
    db.membership.findMany({ where: { organizationId: s.org.id, role: { not: "VIEWER" } }, include: { user: { select: { id: true, name: true } } } }),
  ]);
  return (
    <>
      <PageHeader eyebrow={<><OS /> My School</>} title="School setup" subtitle={`Academic year ${year.name} (${date(year.startDate)} to ${date(year.endDate)})`} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
        <section className="card min-w-0 p-[22px]" aria-labelledby="cls-h">
          <h2 id="cls-h" className="text-xl">Classes and sections</h2>
          {classes.length ? (
            <ul className="mt-3 divide-y divide-line">
              {classes.map((c) => (
                <li key={c.id} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[17px] text-ink">{c.name}</p>
                    <form action={addSection}><input type="hidden" name="classId" value={c.id} /><button className="link cursor-pointer text-sm">+ Add section</button></form>
                  </div>
                  <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {c.sections.map((sec) => (
                      <li key={sec.id} className="rounded-[10px] bg-soft p-3">
                        <p className="text-sm text-ink">Section {sec.name} <span className="text-muted-2">· {sec._count.students} students</span></p>
                        <form action={setClassTeacher} className="mt-2 flex gap-2">
                          <input type="hidden" name="sectionId" value={sec.id} />
                          <label className="sr-only" htmlFor={`t-${sec.id}`}>Class teacher for {c.name} {sec.name}</label>
                          <select className="input min-h-9 py-1 text-sm" id={`t-${sec.id}`} name="teacherId" defaultValue={sec.classTeacher?.id ?? ""}>
                            <option value="">No class teacher</option>
                            {staff.map((m) => <option key={m.user.id} value={m.user.id}>{m.user.name}</option>)}
                          </select>
                          <button className="btn-secondary min-h-9 px-3 py-1 text-sm">Save</button>
                        </form>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-muted">No classes yet. Add your first class on the right.</p>}
          <p className="mt-4 text-sm text-muted-2">Class teachers can take attendance for their own section. The office (managers and above) can take it for any section.</p>
        </section>
        <div className="space-y-6">
          <section className="card p-[22px]" aria-labelledby="add-h">
            <h2 id="add-h" className="mb-3 text-xl">Add a class</h2>
            <InfoForm action={addClass} className="space-y-3">
              <div><label className="label" htmlFor="name">Class name</label><input className="input" id="name" name="name" required placeholder="e.g. Class 6 or Nursery" /></div>
              <div><label className="label" htmlFor="sections">Sections</label><input className="input" id="sections" name="sections" defaultValue="A, B" /></div>
              <button className="btn-primary w-full">Add class</button>
            </InfoForm>
          </section>
          <section className="card p-[22px]" aria-labelledby="sub-h">
            <h2 id="sub-h" className="mb-1 text-xl">Subjects</h2>
            <p className="mb-3 text-sm text-muted">{subjects.length ? subjects.map((x) => x.name).join(", ") : "None yet."}</p>
            <InfoForm action={addSubject} className="space-y-3">
              <div><label className="label" htmlFor="names">Add subjects (comma separated)</label><input className="input" id="names" name="names" placeholder="English, Hindi, Marathi, Mathematics" /></div>
              <button className="btn-secondary w-full">Add subjects</button>
            </InfoForm>
          </section>
        </div>
      </div>
    </>
  );
}
