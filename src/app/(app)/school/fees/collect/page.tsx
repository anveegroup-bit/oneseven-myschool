import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { studentFees } from "@/lib/school-data";
import { FEE_METHODS } from "@/lib/school";
import { date, inr } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { FeeChip } from "@/components/school-ui";
import { Empty, OS, PageHeader } from "@/components/ui";
import { collectFee } from "../../ops-actions";

export const metadata = { title: "Collect fee" };

export default async function Collect({ searchParams }: { searchParams: Promise<{ student?: string; q?: string }> }) {
  const s = await requireSession({ app: "school", roles: ["OWNER", "ADMIN", "MANAGER"] });
  const sp = await searchParams;
  const q = sp.q?.trim();
  const st = sp.student ? await db.student.findFirst({ where: { id: sp.student, organizationId: s.org.id }, include: { section: { include: { class: true } } } }) : null;
  const matches = !st && q ? await db.student.findMany({
    where: { organizationId: s.org.id, status: "ACTIVE", OR: [{ name: { contains: q, mode: "insensitive" } }, { admissionNo: { contains: q, mode: "insensitive" } }, { guardianPhone: { contains: q } }] },
    take: 20, include: { section: { include: { class: true } } }, orderBy: { name: "asc" },
  }) : [];
  const fees = st ? await studentFees(s.org.id, st.id) : null;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <PageHeader eyebrow={<><OS /> My School</>} title="Collect fee" crumbs={[{ href: "/school/fees", label: "Fees" }]} />
      {!st ? (
        <>
          <form className="card mb-5 flex gap-2 p-[18px]" role="search">
            <label className="sr-only" htmlFor="q">Find student</label>
            <input className="input" id="q" name="q" defaultValue={q} placeholder="Student name, admission no. or parent mobile" autoFocus />
            <button className="btn-primary">Find</button>
          </form>
          {q && (matches.length ? (
            <ul className="space-y-2">{matches.map((m) => (
              <li key={m.id}><Link href={`/school/fees/collect?student=${m.id}`} className="card card-hover block p-4">
                <p className="text-ink">{m.name}</p><p className="text-sm text-muted-2">{m.section ? `${m.section.class.name}-${m.section.name}` : ""} · {m.admissionNo} · {m.guardianPhone}</p>
              </Link></li>
            ))}</ul>
          ) : <Empty title="No student found." />)}
        </>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
          <section className="card min-w-0 p-[22px]" aria-labelledby="due-h">
            <h2 id="due-h" className="text-xl"><Link className="hover:text-link" href={`/school/students/${st.id}`}>{st.name}</Link></h2>
            <p className="text-sm text-muted-2">{st.section ? `${st.section.class.name} – ${st.section.name}` : "No class"} · {st.admissionNo}{Number(st.concessionPct) > 0 ? ` · ${Number(st.concessionPct)}% concession` : ""}</p>
            <ul className="mt-4 divide-y divide-line">
              {fees!.lines.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div><p className="text-[15px] text-ink">{l.name}</p><p className="text-xs text-muted-2">Due {date(l.dueDate)} · payable {inr(l.payable / 100)} · paid {inr(l.paid / 100)}</p></div>
                  <div className="flex items-center gap-3"><span>{l.balance ? inr(l.balance / 100) : ""}</span><FeeChip status={l.status} /></div>
                </li>
              ))}
            </ul>
            <p className="mt-4 flex justify-between border-t border-line pt-3 text-lg"><span>Balance for {fees!.year.name}</span><span>{inr(fees!.summary.balance / 100)}</span></p>
          </section>
          <section className="card self-start p-[22px]" aria-labelledby="pay-h">
            <h2 id="pay-h" className="mb-3 text-xl">Receive payment</h2>
            {fees!.summary.balance > 0 ? (
              <ActionForm action={collectFee} resetOnSuccess={false} className="space-y-3">
                <input type="hidden" name="studentId" value={st.id} />
                <div><label className="label" htmlFor="amount">Amount (₹)</label><input className="input" id="amount" name="amount" type="number" min="1" step="0.01" max={fees!.summary.balance / 100} required defaultValue={(fees!.summary.overdue || fees!.summary.balance) / 100} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className="label" htmlFor="method">Mode</label><select className="input" id="method" name="method">{FEE_METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
                  <div><label className="label" htmlFor="paidOn">Date</label><input className="input" id="paidOn" name="paidOn" type="date" max={today} defaultValue={today} required /></div>
                </div>
                <div><label className="label" htmlFor="reference">UTR / cheque no.</label><input className="input" id="reference" name="reference" placeholder="Not needed for cash" /></div>
                <button className="btn-primary w-full">Save and print receipt</button>
              </ActionForm>
            ) : <p className="text-ok">All fees for this year are paid.</p>}
          </section>
        </div>
      )}
    </>
  );
}
