import Link from "next/link";
import { canAdmin, canManage, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { allStudentFees, classTree, currentYear } from "@/lib/school-data";
import { inr } from "@/lib/format";
import { OS, PageHeader, Stat } from "@/components/ui";

export const metadata = { title: "My School" };

export default async function SchoolHome({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const s = await requireSession({ app: "school" });
  const org = s.org.id;
  const { notice } = await searchParams;
  const today = new Date(); const todayUtc = new Date(today.toISOString().slice(0, 10) + "T00:00:00Z");
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const [year, classes, students, todayDays, month, enquiries, fees] = await Promise.all([
    currentYear(org), classTree(org),
    db.student.count({ where: { organizationId: org, status: "ACTIVE" } }),
    db.attendanceDay.findMany({ where: { date: todayUtc, section: { class: { organizationId: org } } }, include: { marks: { select: { status: true } } } }),
    db.feePayment.aggregate({ where: { organizationId: org, cancelledAt: null, paidOn: { gte: monthStart } }, _sum: { amount: true } }),
    db.enquiry.count({ where: { organizationId: org, status: { in: ["NEW", "VISITED"] } } }),
    allStudentFees(org),
  ]);
  const sections = classes.flatMap((c) => c.sections.map((x) => ({ ...x, className: c.name })));
  const marks = todayDays.flatMap((d) => d.marks);
  const present = marks.filter((m) => m.status === "PRESENT" || m.status === "LATE").length;
  const notTaken = sections.filter((x) => x._count.students > 0 && !todayDays.some((d) => d.sectionId === x.id));
  const overdue = fees.reduce((n, f) => n + f.summary.overdue, 0) / 100;
  const overdueCount = fees.filter((f) => f.summary.overdue > 0).length;
  return (
    <>
      <PageHeader eyebrow={<><OS /> My School</>} title="Dashboard" subtitle={`${s.org.name} · ${year.name}`} />
      {notice && (
        <p role="status" className={`mb-6 rounded-[10px] border px-4 py-3 text-[15px] ${notice === "denied" ? "border-amber-300/30 bg-amber-400/10 text-amber-200" : "border-ok/30 bg-ok/10 text-ok"}`}>
          {notice === "reset" ? "Your password has been changed." : notice === "welcome" ? `Welcome to ${s.org.name}!` : "Your role doesn't have access to that page."}
        </p>
      )}
      {!classes.length && (
        <div role="status" className="mb-6 rounded-[14px] border border-focus/40 bg-blue/15 p-5">
          <p className="text-lg text-ink">Set up your school</p>
          <p className="mt-1 text-[15px] text-muted">Add your classes, sections and subjects, then fees. After that you can admit students.</p>
          {canAdmin(s.role) ? <Link href="/school/setup" className="btn-primary mt-4">Open school setup</Link> : <p className="mt-3 text-sm text-muted-2">Ask an owner or admin to do this.</p>}
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Students" value={students.toLocaleString("en-IN")} hint={`${sections.length} sections`} />
        <Stat label="Present today" value={marks.length ? `${Math.round((present / marks.length) * 100)}%` : "—"} hint={marks.length ? `${marks.length - present} absent so far` : "No attendance yet today"} />
        <Stat label="Fees collected this month" value={inr(month._sum.amount ?? 0, { compact: true })} hint={`${inr(overdue, { compact: true })} overdue (${overdueCount} students)`} />
        <Stat label="Open admission enquiries" value={String(enquiries)} />
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="card p-[22px]" aria-labelledby="nt-h">
          <h2 id="nt-h" className="text-xl">Attendance not taken today</h2>
          {notTaken.length ? (
            <ul className="mt-3 flex flex-wrap gap-2">
              {notTaken.map((x) => <li key={x.id}><Link href={`/school/attendance?section=${x.id}`} className="inline-flex min-h-10 items-center rounded-full border border-amber-300/40 px-3.5 text-sm text-amber-200 hover:border-amber-300">{x.className} – {x.name}{x.classTeacher ? ` · ${x.classTeacher.name}` : ""}</Link></li>)}
            </ul>
          ) : <p className="mt-3 text-ok">{sections.length ? "Every section has been marked." : "No sections yet."}</p>}
        </section>
        <section className="card p-[22px]" aria-labelledby="q-h">
          <h2 id="q-h" className="text-xl">Quick actions</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/school/attendance" className="btn-secondary min-h-10 text-sm">Take attendance</Link>
            {canManage(s.role) && <Link href="/school/fees/collect" className="btn-secondary min-h-10 text-sm">Collect fee</Link>}
            {canManage(s.role) && <Link href="/school/students/new" className="btn-secondary min-h-10 text-sm">Admit a student</Link>}
            <Link href="/school/enquiries" className="btn-secondary min-h-10 text-sm">New enquiry</Link>
            {canManage(s.role) && <Link href="/school/circulars" className="btn-secondary min-h-10 text-sm">Send a circular</Link>}
            {overdueCount > 0 && <Link href="/school/fees" className="btn-secondary min-h-10 text-sm">Overdue fees</Link>}
          </div>
        </section>
      </div>
    </>
  );
}
