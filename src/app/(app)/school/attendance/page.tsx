import Link from "next/link";
import { canManage, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { classTree } from "@/lib/school-data";
import { date } from "@/lib/format";
import { AttendanceGrid } from "@/components/attendance-grid";
import { ParentWhatsApp } from "@/components/school-ui";
import { Empty, OS, PageHeader } from "@/components/ui";
import { saveAttendance } from "../ops-actions";

export const metadata = { title: "Attendance" };

export default async function Attendance({ searchParams }: { searchParams: Promise<{ section?: string; date?: string }> }) {
  const s = await requireSession({ app: "school" });
  const sp = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") && sp.date! <= today ? sp.date! : today;
  const classes = await classTree(s.org.id);
  const sections = classes.flatMap((c) => c.sections.map((x) => ({ ...x, className: c.name })));
  const mine = canManage(s.role) ? sections : sections.filter((x) => x.classTeacher?.id === s.user.id);
  const taken = await db.attendanceDay.findMany({ where: { sectionId: { in: sections.map((x) => x.id) }, date: new Date(day + "T00:00:00Z") }, include: { marks: true } });
  const sel = mine.find((x) => x.id === sp.section) ?? (mine.length === 1 ? mine[0] : undefined);
  const students = sel ? await db.student.findMany({ where: { sectionId: sel.id, status: "ACTIVE" }, orderBy: [{ rollNo: "asc" }, { name: "asc" }] }) : [];
  const existing = sel ? taken.find((t) => t.sectionId === sel.id) : undefined;
  const absentees = existing ? students.filter((st) => existing.marks.some((m) => m.studentId === st.id && m.status === "ABSENT")) : [];
  return (
    <>
      <PageHeader eyebrow={<><OS /> My School</>} title="Attendance" subtitle={date(new Date(day + "T00:00:00"))} />
      <form className="card mb-5 flex flex-wrap items-end gap-3 p-[18px]">
        <div><label className="label" htmlFor="date">Date</label><input className="input" id="date" name="date" type="date" max={today} defaultValue={day} /></div>
        {sel && <input type="hidden" name="section" value={sel.id} />}
        <button className="btn-secondary">Go</button>
      </form>
      {!mine.length ? (
        <Empty title={sections.length ? "You're not the class teacher of any section." : "No classes set up yet."}>{sections.length ? "Ask an admin to set you as class teacher in School setup." : "Add classes in School setup."}</Empty>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr]">
          <nav aria-label="Sections" className="card self-start p-3">
            <ul className="space-y-1">
              {mine.map((x) => {
                const t = taken.find((d) => d.sectionId === x.id);
                const a = t?.marks.filter((m) => m.status === "ABSENT").length ?? 0;
                return (
                  <li key={x.id}>
                    <Link href={`/school/attendance?section=${x.id}&date=${day}`} aria-current={sel?.id === x.id ? "page" : undefined}
                      className={`flex items-center justify-between rounded-lg px-3 py-2 text-[15px] ${sel?.id === x.id ? "bg-blue/20 text-ink" : "text-muted hover:bg-soft hover:text-ink"}`}>
                      <span>{x.className} – {x.name}</span>
                      <span className={`text-xs ${t ? (a ? "text-bad" : "text-ok") : "text-muted-2"}`}>{t ? (a ? `${a} absent` : "All present") : "Not taken"}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <section className="card min-w-0 p-[22px]" aria-labelledby="att-h">
            {sel ? (
              <>
                <h2 id="att-h" className="mb-1 text-xl">{sel.className} – {sel.name}</h2>
                <p className="mb-4 text-sm text-muted-2">{existing ? `Taken ${date(existing.takenAt)}. Saving again replaces it.` : "Not taken yet."}{sel.classTeacher ? ` Class teacher: ${sel.classTeacher.name}.` : ""}</p>
                {students.length ? (
                  <AttendanceGrid key={`${sel.id}-${day}`} sectionId={sel.id} date={day} action={saveAttendance}
                    rows={students.map((st) => ({ id: st.id, name: st.name, rollNo: st.rollNo, status: existing?.marks.find((m) => m.studentId === st.id)?.status ?? "PRESENT" }))} />
                ) : <p className="text-muted">No students in this section.</p>}
                {absentees.length > 0 && (
                  <div className="mt-6 border-t border-line pt-4">
                    <h3 className="mb-2 text-lg">Absent today: message parents</h3>
                    <ul className="space-y-1.5">
                      {absentees.map((st) => (
                        <li key={st.id} className="flex flex-wrap justify-between gap-2 text-sm">
                          <span className="text-ink">{st.name}</span>
                          <ParentWhatsApp phone={st.guardianPhone} text={`Dear Parent, ${st.name} is absent from school today (${date(new Date(day + "T00:00:00"))}). Please let us know the reason. – ${s.org.name}`} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : <p className="text-muted">Choose a section.</p>}
          </section>
        </div>
      )}
    </>
  );
}
