import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { sectionResults } from "@/lib/results";
import { OS, PageHeader } from "@/components/ui";

export default async function Results({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ section?: string }> }) {
  const { id } = await params;
  const s = await requireSession({ app: "school" });
  const r = await sectionResults(id, (await searchParams).section ?? "", s.org.id);
  if (!r) notFound();
  const avg = r.rows.length ? r.rows.reduce((n, x) => n + x.pct, 0) / r.rows.length : 0;
  return (
    <>
      <PageHeader eyebrow={<><OS /> My School · {r.exam.name}</>} title={`Results · ${r.section.class.name} – ${r.section.name}`} subtitle={`Class average ${avg.toFixed(1)}%`} crumbs={[{ href: `/school/exams/${id}`, label: r.exam.name }]} />
      <div className="card relative overflow-x-auto">
        <table className="w-full min-w-[640px]">
          <thead className="border-b border-line bg-soft">
            <tr><th className="th">Rank</th><th className="th">Student</th>{r.exam.papers.map((p) => <th key={p.id} className="th text-right">{p.subject.name}<span className="block normal-case tracking-normal">/{p.maxMarks}</span></th>)}<th className="th text-right">Total</th><th className="th text-right">%</th><th className="th">Grade</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {r.rows.map((x) => (
              <tr key={x.student.id}>
                <td className="td">{x.complete ? x.rank : "—"}</td>
                <td className="td"><Link className="text-ink hover:text-link" href={`/school/exams/${id}/report/${x.student.id}`}>{x.student.name}</Link></td>
                {x.subjects.map((m) => <td key={m.paperId} className={`td text-right ${m.absent ? "text-bad" : ""}`}>{m.absent ? "AB" : m.marks ?? "—"}</td>)}
                <td className="td text-right">{x.total}/{x.max}</td><td className="td text-right">{x.pct.toFixed(1)}</td><td className="td">{x.grade}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-muted-2">Ranks show once all marks are entered. Click a name for the printable report card.</p>
    </>
  );
}
