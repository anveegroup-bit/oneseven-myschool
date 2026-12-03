import Link from "next/link";
import { notFound } from "next/navigation";
import { canManage, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { classTree, studentFees } from "@/lib/school-data";
import { attendancePct, grade } from "@/lib/school";
import { date, inr } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { StudentFields } from "@/components/student-fields";
import { FeeChip, ParentWhatsApp } from "@/components/school-ui";
import { OS, PageHeader } from "@/components/ui";
import { saveStudent, setStudentStatus } from "../../actions";

export default async function StudentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ admitted?: string }> }) {
  const { id } = await params;
  const { admitted } = await searchParams;
  const s = await requireSession({ app: "school" });
  const st = await db.student.findFirst({ where: { id, organizationId: s.org.id }, include: { section: { include: { class: true } } } });
  if (!st) notFound();
  const manage = canManage(s.role);
  const [fees, payments, att, exams, classes] = await Promise.all([
    studentFees(s.org.id, st.id),
    db.feePayment.findMany({ where: { studentId: st.id }, orderBy: { paidOn: "desc" }, take: 20 }),
    db.attendanceMark.groupBy({ by: ["status"], where: { studentId: st.id, day: { date: { gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) } } }, _count: true }),
    db.exam.findMany({ where: { organizationId: s.org.id, papers: { some: { marks: { some: { studentId: st.id } } } } }, orderBy: { startsOn: "desc" }, include: { papers: { include: { marks: { where: { studentId: st.id } } } } } }),
    manage ? classTree(s.org.id) : Promise.resolve([]),
  ]);
  const c = (k: string) => att.find((x) => x.status === k)?._count ?? 0;
  const pct = attendancePct({ present: c("PRESENT"), late: c("LATE"), absent: c("ABSENT"), leave: c("LEAVE") });
  const cls = st.section ? `${st.section.class.name} – ${st.section.name}` : "No class";
  return (
    <>
      <PageHeader eyebrow={<><OS /> My School · Student</>} title={st.name} subtitle={`${cls}${st.rollNo ? ` · Roll ${st.rollNo}` : ""} · ${st.admissionNo}${st.status === "LEFT" ? " · Left school" : ""}`}
        crumbs={[{ href: "/school/students", label: "Students" }]}
        actions={manage && st.status === "ACTIVE" ? <Link href={`/school/fees/collect?student=${st.id}`} className="btn-primary">Collect fee</Link> : undefined} />
      {admitted && <p role="status" className="mb-6 rounded-[10px] border border-ok/30 bg-ok/10 px-4 py-3 text-[15px] text-ok">Admitted. Admission number {st.admissionNo}.</p>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="card p-[22px]"><p className="text-[15px] text-muted">Fees due ({fees.year.name})</p><p className="mt-2 text-[30px] font-light">{inr(fees.summary.balance / 100)}</p><p className="mt-1 text-sm text-muted-2">{fees.summary.overdue > 0 ? <span className="text-bad">{inr(fees.summary.overdue / 100)} overdue</span> : "Nothing overdue"}</p></div>
        <div className="card p-[22px]"><p className="text-[15px] text-muted">Attendance this month</p><p className="mt-2 text-[30px] font-light">{pct === null ? "—" : `${pct}%`}</p><p className="mt-1 text-sm text-muted-2">{c("ABSENT")} absent, {c("LATE")} late</p></div>
        <div className="card p-[22px]"><p className="text-[15px] text-muted">Parent</p><p className="mt-2 text-lg">{st.fatherName ?? st.motherName ?? "—"}</p><p className="mt-1 text-sm text-muted-2">{st.guardianPhone}{st.guardianEmail ? ` · ${st.guardianEmail}` : ""}</p>
          <div className="mt-2 flex gap-4"><a className="link text-sm" href={`tel:${st.guardianPhone.replace(/[^\d+]/g, "")}`}>Call</a><ParentWhatsApp phone={st.guardianPhone} text={`Dear Parent of ${st.name}, `} /></div></div>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="card min-w-0 p-[22px]" aria-labelledby="fee-h">
          <h2 id="fee-h" className="text-xl">Fees {fees.year.name}</h2>
          {Number(st.concessionPct) > 0 && <p className="mt-1 text-sm text-muted">{Number(st.concessionPct)}% concession{st.concessionNote ? ` (${st.concessionNote})` : ""}</p>}
          {fees.lines.length ? (
            <ul className="mt-3 divide-y divide-line">
              {fees.lines.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div><p className="text-[15px] text-ink">{l.name}</p><p className="text-xs text-muted-2">Due {date(l.dueDate)} · {inr(l.payable / 100)}{l.concession ? ` after ${inr(l.concession / 100)} concession` : ""}</p></div>
                  <div className="flex items-center gap-3"><span className="text-sm">{l.balance ? inr(l.balance / 100) : ""}</span><FeeChip status={l.status} /></div>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-muted">No fees set for this class yet.</p>}
          {payments.length > 0 && (
            <>
              <h3 className="mt-5 mb-2 text-lg">Receipts</h3>
              <ul className="space-y-1.5 text-sm">
                {payments.map((p) => (
                  <li key={p.id} className="flex justify-between gap-3">
                    <Link className={p.cancelledAt ? "text-muted-2 line-through" : "link"} href={`/school/fees/receipts/${p.id}`}>{p.receiptNo}</Link>
                    <span className="text-muted-2">{date(p.paidOn)} · {p.method.replace("_", " ").toLowerCase()}</span>
                    <span className={p.cancelledAt ? "text-muted-2 line-through" : ""}>{inr(p.amount)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
        <section className="card min-w-0 p-[22px]" aria-labelledby="ex-h">
          <h2 id="ex-h" className="text-xl">Results</h2>
          {exams.length ? (
            <ul className="mt-3 divide-y divide-line">
              {exams.map((e) => {
                const ps = e.papers.filter((p) => p.marks.length);
                const got = ps.reduce((n, p) => n + Number(p.marks[0].marks ?? 0), 0), max = ps.reduce((n, p) => n + p.maxMarks, 0);
                const pc = max ? (got / max) * 100 : 0;
                return (
                  <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                    <Link className="link" href={`/school/exams/${e.id}/report/${st.id}`}>{e.name}</Link>
                    <span className="text-sm">{got}/{max} · {pc.toFixed(1)}% · {grade(pc)}</span>
                  </li>
                );
              })}
            </ul>
          ) : <p className="mt-3 text-muted">No marks yet.</p>}
        </section>
      </div>
      {manage && (
        <section className="card mt-6 p-[22px]">
          <details>
            <summary className="link cursor-pointer">Edit student details</summary>
            <ActionForm action={saveStudent} resetOnSuccess={false} className="mt-4 space-y-4">
              <input type="hidden" name="id" value={st.id} />
              <StudentFields d={st} classes={classes} />
              <button className="btn-primary">Save changes</button>
            </ActionForm>
          </details>
          <form action={setStudentStatus} className="mt-4 border-t border-line pt-4">
            <input type="hidden" name="id" value={st.id} /><input type="hidden" name="status" value={st.status === "ACTIVE" ? "LEFT" : "ACTIVE"} />
            <button className={`cursor-pointer text-sm hover:underline ${st.status === "ACTIVE" ? "text-bad" : "text-link"}`}>{st.status === "ACTIVE" ? "Mark as left school" : "Re-admit (mark as current)"}</button>
          </form>
        </section>
      )}
    </>
  );
}
