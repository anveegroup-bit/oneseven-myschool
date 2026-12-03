import { canManage, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { classTree } from "@/lib/school-data";
import { dateTime } from "@/lib/format";
import { InfoForm } from "@/components/info-form";
import { Empty, OS, PageHeader } from "@/components/ui";
import { sendCircular } from "../ops-actions";

export const metadata = { title: "Circulars" };

export default async function Circulars() {
  const s = await requireSession({ app: "school" });
  const [circulars, classes] = await Promise.all([
    db.circular.findMany({ where: { organizationId: s.org.id }, orderBy: { sentAt: "desc" }, take: 100 }),
    classTree(s.org.id),
  ]);
  const manage = canManage(s.role);
  return (
    <>
      <PageHeader eyebrow={<><OS /> My School</>} title="Circulars" subtitle="Notices to parents by email: holidays, fee dates, events, PTMs." />
      <div className={`grid grid-cols-1 gap-6 ${manage ? "lg:grid-cols-[1fr_380px]" : ""}`}>
        {circulars.length ? (
          <ul className="min-w-0 space-y-3">
            {circulars.map((c) => (
              <li key={c.id} className="card p-[22px]">
                <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-lg text-ink">{c.title}</h2><span className="text-sm text-muted-2">{dateTime(c.sentAt)}</span></div>
                <p className="text-sm text-link">{c.audienceLabel} · {c.recipients} parent email{c.recipients === 1 ? "" : "s"}</p>
                <p className="mt-2 line-clamp-4 whitespace-pre-line text-[15px] text-ink-2">{c.body}</p>
              </li>
            ))}
          </ul>
        ) : <Empty title="No circulars sent yet." />}
        {manage && (
          <section className="card self-start p-[22px]" aria-labelledby="new-h">
            <h2 id="new-h" className="mb-3 text-xl">New circular</h2>
            <InfoForm action={sendCircular} className="space-y-3">
              <div><label className="label" htmlFor="audience">Send to</label>
                <select className="input" id="audience" name="audience" defaultValue="all">
                  <option value="all">Whole school</option>
                  {classes.map((c) => (
                    <optgroup key={c.id} label={c.name}>
                      <option value={`class:${c.id}`}>All of {c.name}</option>
                      {c.sections.map((x) => <option key={x.id} value={`section:${x.id}`}>{c.name} – {x.name}</option>)}
                    </optgroup>
                  ))}
                </select></div>
              <div><label className="label" htmlFor="title">Title</label><input className="input" id="title" name="title" required maxLength={120} placeholder="e.g. Diwali vacation" /></div>
              <div><label className="label" htmlFor="body">Message</label><textarea className="input min-h-40" id="body" name="body" required maxLength={8000} defaultValue={"Dear Parents,\n\n"} /></div>
              <button className="btn-primary w-full">Send circular</button>
            </InfoForm>
          </section>
        )}
      </div>
    </>
  );
}
