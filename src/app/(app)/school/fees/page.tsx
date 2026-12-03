import Link from "next/link";
import { canAdmin, canManage, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { allStudentFees, classTree, currentYear } from "@/lib/school-data";
import { date, inr } from "@/lib/format";
import { InfoForm } from "@/components/info-form";
import { ParentWhatsApp } from "@/components/school-ui";
import { OS, PageHeader, Stat } from "@/components/ui";
import { addFeeItem, deleteFeeItem, sendFeeReminders } from "../ops-actions";

export const metadata = { title: "Fees" };

export default async function Fees({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const s = await requireSession({ app: "school" });
  const view = (await searchParams).view === "structure" ? "structure" : "dues";
  const year = await currentYear(s.org.id);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [rows, classes, items, month] = await Promise.all([
    allStudentFees(s.org.id), classTree(s.org.id),
    db.feeItem.findMany({ where: { organizationId: s.org.id, yearId: year.id }, orderBy: [{ dueDate: "asc" }, { name: "asc" }], include: { class: true } }),
    db.feePayment.aggregate({ where: { organizationId: s.org.id, cancelledAt: null, paidOn: { gte: monthStart } }, _sum: { amount: true }, _count: true }),
  ]);
  const tot = (k: "payable" | "paid" | "balance" | "overdue") => rows.reduce((n, r) => n + r.summary[k], 0) / 100;
  const defaulters = rows.filter((r) => r.summary.overdue > 0).sort((a, b) => b.summary.overdue - a.summary.overdue);
  const manage = canManage(s.role), admin = canAdmin(s.role);
  return (
    <>
      <PageHeader eyebrow={<><OS /> My School</>} title="Fees" subtitle={`Academic year ${year.name}`}
        actions={manage ? <Link href="/school/fees/collect" className="btn-primary">Collect fee</Link> : undefined} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Collected this month" value={inr(month._sum.amount ?? 0, { compact: true })} hint={`${month._count} receipts`} />
        <Stat label="Collected this year" value={inr(tot("paid"), { compact: true })} hint={`of ${inr(tot("payable"), { compact: true })} payable`} />
        <Stat label="Still due" value={inr(tot("balance"), { compact: true })} hint="This year, all students" />
        <Stat label="Overdue" value={inr(tot("overdue"), { compact: true })} hint={`${defaulters.length} students`} />
      </div>
      <nav aria-label="View" className="my-6 flex gap-2">
        {[["dues", "Overdue fees"], ["structure", "Fee structure"]].map(([k, l]) => (
          <Link key={k} href={k === "dues" ? "/school/fees" : "/school/fees?view=structure"} aria-current={view === k ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-sm ${view === k ? "border-focus bg-blue/20 text-ink" : "border-line text-muted hover:text-ink"}`}>{l}</Link>
        ))}
      </nav>
      {view === "dues" ? (
        <section className="card p-[22px]" aria-labelledby="def-h">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="def-h" className="text-xl">Students with overdue fees</h2>
            {manage && defaulters.length > 0 && <InfoForm action={sendFeeReminders} reset={false} className="space-y-2"><button className="btn-secondary min-h-10 text-sm">Email reminders to all</button></InfoForm>}
          </div>
          {defaulters.length ? (
            <ul className="mt-3 divide-y divide-line">
              {defaulters.map(({ student: st, summary }) => (
                <li key={st.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <Link className="text-ink hover:text-link" href={`/school/students/${st.id}`}>{st.name}</Link>
                    <p className="text-sm text-muted-2">{st.section ? `${st.section.class.name}-${st.section.name}` : ""} · {st.admissionNo} · {st.guardianPhone}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="text-bad">{inr(summary.overdue / 100)} overdue</span>
                    <ParentWhatsApp phone={st.guardianPhone} text={`Dear Parent, school fees of ${inr(summary.overdue / 100)} for ${st.name} are overdue. Kindly pay at the earliest. – ${s.org.name}`} label="WhatsApp" />
                    {manage && <Link className="link text-sm" href={`/school/fees/collect?student=${st.id}`}>Collect</Link>}
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-muted">No overdue fees.</p>}
        </section>
      ) : (
        <div className={`grid grid-cols-1 gap-6 ${admin ? "lg:grid-cols-[1fr_340px]" : ""}`}>
          <section className="card min-w-0 p-[22px]" aria-labelledby="str-h">
            <h2 id="str-h" className="text-xl">Fee structure {year.name}</h2>
            {classes.map((c) => {
              const its = items.filter((i) => i.classId === c.id);
              return (
                <div key={c.id} className="mt-4">
                  <h3 className="flex justify-between text-[17px]"><span>{c.name}</span><span className="text-muted">{inr(its.reduce((n, i) => n + Number(i.amount), 0))} / year</span></h3>
                  {its.length ? (
                    <ul className="mt-1 divide-y divide-line text-sm">
                      {its.map((i) => (
                        <li key={i.id} className="flex items-center justify-between gap-3 py-2">
                          <span className="text-ink-2">{i.name} <span className="text-muted-2">· due {date(i.dueDate)}</span></span>
                          <span className="flex items-center gap-3">{inr(i.amount)}
                            {admin && <form action={deleteFeeItem}><input type="hidden" name="id" value={i.id} /><button className="cursor-pointer text-bad hover:underline" aria-label={`Remove ${i.name} from ${c.name}`}>Remove</button></form>}</span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="mt-1 text-sm text-muted-2">No fees yet.</p>}
                </div>
              );
            })}
          </section>
          {admin && (
            <section className="card self-start p-[22px]" aria-labelledby="add-h">
              <h2 id="add-h" className="mb-3 text-xl">Add a fee</h2>
              <InfoForm action={addFeeItem} className="space-y-3">
                <div><label className="label" htmlFor="name">Fee name</label><input className="input" id="name" name="name" required placeholder="e.g. Tuition – Term 1" /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className="label" htmlFor="amount">Amount (₹)</label><input className="input" id="amount" name="amount" type="number" min="1" step="1" required /></div>
                  <div><label className="label" htmlFor="dueDate">Due date</label><input className="input" id="dueDate" name="dueDate" type="date" required /></div>
                </div>
                <fieldset><legend className="label">For classes</legend>
                  <div className="grid grid-cols-2 gap-1">{classes.map((c) => <label key={c.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="classIds" value={c.id} className="h-4 w-4" />{c.name}</label>)}</div>
                </fieldset>
                <button className="btn-primary w-full">Add fee</button>
              </InfoForm>
            </section>
          )}
        </div>
      )}
    </>
  );
}
