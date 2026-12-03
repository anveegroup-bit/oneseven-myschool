import Link from "next/link";
import { notFound } from "next/navigation";
import { canAdmin, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { studentFees } from "@/lib/school-data";
import { date, inr } from "@/lib/format";
import { InfoForm } from "@/components/info-form";
import { PrintButton } from "@/components/print-button";
import { OS, PageHeader } from "@/components/ui";
import { cancelReceipt } from "../../../ops-actions";

const words = (n: number) => {
  const a = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const t = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const two = (x: number) => (x < 20 ? a[x] : `${t[Math.floor(x / 10)]}${x % 10 ? " " + a[x % 10] : ""}`);
  const three = (x: number) => [Math.floor(x / 100) ? `${a[Math.floor(x / 100)]} Hundred` : "", x % 100 ? two(x % 100) : ""].filter(Boolean).join(" ");
  let r = Math.floor(n); const out: string[] = [];
  const cr = Math.floor(r / 1e7); r %= 1e7; const l = Math.floor(r / 1e5); r %= 1e5; const th = Math.floor(r / 1e3); r %= 1e3;
  if (cr) out.push(`${two(cr)} Crore`); if (l) out.push(`${two(l)} Lakh`); if (th) out.push(`${two(th)} Thousand`); if (r) out.push(three(r));
  return `Rupees ${out.join(" ") || "Zero"} Only`;
};

export default async function Receipt({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession({ app: "school" });
  const p = await db.feePayment.findFirst({ where: { id, organizationId: s.org.id }, include: { student: { include: { section: { include: { class: true } } } } } });
  if (!p) notFound();
  const fees = await studentFees(s.org.id, p.studentId);
  const recorder = p.recordedById ? await db.user.findUnique({ where: { id: p.recordedById }, select: { name: true } }) : null;
  return (
    <>
      <div className="no-print">
        <PageHeader eyebrow={<><OS /> My School</>} title={`Receipt ${p.receiptNo}`} crumbs={[{ href: "/school/fees", label: "Fees" }]}
          actions={<><Link className="btn-secondary" href={`/school/students/${p.studentId}`}>Student</Link><div className="w-56"><PrintButton label="Print receipt" /></div></>} />
      </div>
      <article className="mx-auto max-w-2xl rounded-[14px] bg-white p-8 text-[#0A1220] shadow-[0_8px_28px_rgba(0,0,0,0.35)] print:shadow-none" aria-label="Fee receipt">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E3E8F0] pb-4">
          <div><p className="text-xl">{s.org.name}</p><p className="text-sm text-[#4A5568]">Fee receipt</p></div>
          <div className="text-right"><p className="text-xs tracking-[2px] text-[#0348EA] uppercase">Receipt</p><p className="text-xl">{p.receiptNo}</p><p className="text-sm text-[#4A5568]">{date(p.paidOn)}</p></div>
        </div>
        {p.cancelledAt && <p className="mt-4 rounded bg-[#FDECEC] px-3 py-2 text-sm text-[#B42318]">CANCELLED on {date(p.cancelledAt)}: {p.cancelReason}</p>}
        <dl className="mt-4 grid grid-cols-2 gap-y-2 text-sm">
          <dt className="text-[#5B6B82]">Student</dt><dd>{p.student.name}</dd>
          <dt className="text-[#5B6B82]">Class</dt><dd>{p.student.section ? `${p.student.section.class.name} – ${p.student.section.name}` : "—"}</dd>
          <dt className="text-[#5B6B82]">Admission no.</dt><dd>{p.student.admissionNo}</dd>
          <dt className="text-[#5B6B82]">Paid by</dt><dd>{p.method.replace("_", " ").toLowerCase()}{p.reference ? ` · ${p.reference}` : ""}</dd>
        </dl>
        <div className="mt-5 rounded-lg bg-[#F4F6FA] p-4">
          <p className="flex justify-between text-lg"><span>Amount received</span><span>{inr(p.amount)}</span></p>
          <p className="mt-1 text-sm text-[#4A5568]">{words(Number(p.amount))}</p>
        </div>
        <p className="mt-4 text-sm text-[#4A5568]">Balance due for {fees.year.name} after this payment: <strong className="text-[#0A1220]">{inr(fees.summary.balance / 100)}</strong></p>
        <p className="mt-8 text-right text-sm text-[#4A5568]">Received by {recorder?.name ?? "the school office"}</p>
      </article>
      {canAdmin(s.role) && !p.cancelledAt && (
        <details className="no-print mx-auto mt-6 max-w-2xl">
          <summary className="cursor-pointer text-sm text-bad">Cancel this receipt</summary>
          <InfoForm action={cancelReceipt} reset={false} className="mt-3 flex flex-wrap gap-2">
            <input type="hidden" name="id" value={p.id} />
            <label className="sr-only" htmlFor="reason">Reason</label>
            <input className="input flex-1" id="reason" name="reason" required placeholder="Reason, e.g. cheque bounced" />
            <button className="btn-secondary">Cancel receipt</button>
          </InfoForm>
        </details>
      )}
    </>
  );
}
