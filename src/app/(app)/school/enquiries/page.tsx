import Link from "next/link";
import type { EnquiryStatus } from "@prisma/client";
import { canEdit, canManage, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { date } from "@/lib/format";
import { InfoForm } from "@/components/info-form";
import { Chip, ParentWhatsApp } from "@/components/school-ui";
import { Empty, OS, PageHeader } from "@/components/ui";
import { saveEnquiry, updateEnquiry } from "../actions";

export const metadata = { title: "Admissions" };

const ST: Record<EnquiryStatus, { label: string; dot: string }> = {
  NEW: { label: "New", dot: "#9AA7BC" }, VISITED: { label: "Visited", dot: "#82A8FF" }, ADMITTED: { label: "Admitted", dot: "#4FD1A5" }, CLOSED: { label: "Closed", dot: "#FF9A8A" },
};

export default async function Enquiries({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const s = await requireSession({ app: "school" });
  const f = (await searchParams).f;
  const where = f === "admitted" ? { status: "ADMITTED" as const } : f === "closed" ? { status: "CLOSED" as const } : { status: { in: ["NEW" as const, "VISITED" as const] } };
  const [enquiries, classes, counts] = await Promise.all([
    db.enquiry.findMany({ where: { organizationId: s.org.id, ...where }, orderBy: [{ followUpOn: "asc" }, { createdAt: "desc" }], take: 300, include: { class: true } }),
    db.schoolClass.findMany({ where: { organizationId: s.org.id }, orderBy: { position: "asc" } }),
    db.enquiry.groupBy({ by: ["status"], where: { organizationId: s.org.id }, _count: true }),
  ]);
  const n = (k: string) => counts.find((x) => x.status === k)?._count ?? 0;
  const today = new Date(new Date().setHours(0, 0, 0, 0));
  const edit = canEdit(s.role), manage = canManage(s.role);
  const tabs = [["", `Open (${n("NEW") + n("VISITED")})`], ["admitted", `Admitted (${n("ADMITTED")})`], ["closed", `Closed (${n("CLOSED")})`]];
  return (
    <>
      <PageHeader eyebrow={<><OS /> My School</>} title="Admissions" subtitle="Enquiries from parents, through to admission." />
      <nav aria-label="Filter" className="mb-5 flex flex-wrap gap-2">
        {tabs.map(([k, label]) => (
          <Link key={k} href={k ? `/school/enquiries?f=${k}` : "/school/enquiries"} aria-current={(f ?? "") === k ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-sm ${(f ?? "") === k ? "border-focus bg-blue/20 text-ink" : "border-line text-muted hover:text-ink"}`}>{label}</Link>
        ))}
      </nav>
      <div className={`grid grid-cols-1 gap-6 ${edit ? "lg:grid-cols-[1fr_340px]" : ""}`}>
        {enquiries.length ? (
          <ul className="min-w-0 space-y-3">
            {enquiries.map((e) => (
              <li key={e.id} className="card space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[17px] text-ink">{e.studentName}{e.class && <span className="text-muted"> · for {e.class.name}</span>}</p>
                    <p className="text-sm text-muted-2">{e.parentName} · {e.phone}{e.email ? ` · ${e.email}` : ""}{e.source ? ` · via ${e.source}` : ""} · {date(e.createdAt)}</p>
                    {e.notes && <p className="mt-1 text-sm text-ink-2">{e.notes}</p>}
                    {e.followUpOn && e.status !== "ADMITTED" && e.status !== "CLOSED" && <p className={`mt-1 text-sm ${e.followUpOn < today ? "text-bad" : "text-muted"}`}>Follow up {e.followUpOn < today ? "was due" : "on"} {date(e.followUpOn)}</p>}
                    {e.closedReason && <p className="mt-1 text-sm text-bad">Closed: {e.closedReason}</p>}
                  </div>
                  <Chip {...ST[e.status]} />
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <ParentWhatsApp phone={e.phone} text={`Dear ${e.parentName}, thank you for your enquiry about admission for ${e.studentName} at ${s.org.name}. `} />
                  {e.status === "ADMITTED" && e.studentId && <Link className="link text-sm" href={`/school/students/${e.studentId}`}>Open student</Link>}
                  {manage && (e.status === "NEW" || e.status === "VISITED") && <Link className="link text-sm" href={`/school/students/new?enquiry=${e.id}`}>Admit →</Link>}
                </div>
                {edit && (e.status === "NEW" || e.status === "VISITED") && (
                  <form action={updateEnquiry} className="grid grid-cols-1 gap-2 border-t border-line pt-3 sm:grid-cols-[150px_160px_1fr_auto]">
                    <input type="hidden" name="id" value={e.id} />
                    <label className="sr-only" htmlFor={`st-${e.id}`}>Status</label>
                    <select className="input min-h-10 py-1.5 text-sm" id={`st-${e.id}`} name="status" defaultValue={e.status}><option value="NEW">New</option><option value="VISITED">Visited school</option><option value="CLOSED">Close</option></select>
                    <label className="sr-only" htmlFor={`fu-${e.id}`}>Follow up on</label>
                    <input className="input min-h-10 py-1.5 text-sm" id={`fu-${e.id}`} name="followUpOn" type="date" defaultValue={e.followUpOn ? e.followUpOn.toISOString().slice(0, 10) : ""} />
                    <label className="sr-only" htmlFor={`r-${e.id}`}>Reason if closing</label>
                    <input className="input min-h-10 py-1.5 text-sm" id={`r-${e.id}`} name="reason" placeholder="Reason if closing" />
                    <button className="btn-secondary min-h-10 px-4 text-sm">Update</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : <Empty title="No enquiries here." />}
        {edit && (
          <section className="card self-start p-[22px]" aria-labelledby="add-h">
            <h2 id="add-h" className="mb-4 text-xl">New enquiry</h2>
            <InfoForm action={saveEnquiry} className="space-y-3">
              <div><label className="label" htmlFor="studentName">Child&apos;s name *</label><input className="input" id="studentName" name="studentName" required /></div>
              <div><label className="label" htmlFor="classId">For class</label>
                <select className="input" id="classId" name="classId" defaultValue=""><option value="">Not sure</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
              <div><label className="label" htmlFor="parentName">Parent&apos;s name *</label><input className="input" id="parentName" name="parentName" required /></div>
              <div><label className="label" htmlFor="phone">Mobile *</label><input className="input" id="phone" name="phone" type="tel" required placeholder="+91" /></div>
              <div><label className="label" htmlFor="email">Email</label><input className="input" id="email" name="email" type="email" /></div>
              <div><label className="label" htmlFor="source">How they heard</label>
                <select className="input" id="source" name="source" defaultValue=""><option value="">—</option>{["Walk-in", "Phone", "Website", "Existing parent", "Newspaper", "Social media", "Other"].map((x) => <option key={x}>{x}</option>)}</select></div>
              <div><label className="label" htmlFor="followUpOn">Follow up on</label><input className="input" id="followUpOn" name="followUpOn" type="date" /></div>
              <div><label className="label" htmlFor="notes">Notes</label><textarea className="input min-h-20" id="notes" name="notes" maxLength={2000} /></div>
              <button className="btn-primary w-full">Save enquiry</button>
            </InfoForm>
          </section>
        )}
      </div>
    </>
  );
}
