import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { sectionResults } from "@/lib/results";
import { attendancePct, GRADES } from "@/lib/school";
import { PrintButton } from "@/components/print-button";
import { OS, PageHeader } from "@/components/ui";

export default async function ReportCard({ params }: { params: Promise<{ id: string; studentId: string }> }) {
  const { id, studentId } = await params;
  const s = await requireSession({ app: "school" });
  const st = await db.student.findFirst({ where: { id: studentId, organizationId: s.org.id } });
  if (!st?.sectionId) notFound();
  const r = await sectionResults(id, st.sectionId, s.org.id);
  const me = r?.rows.find((x) => x.student.id === st.id);
  if (!r || !me) notFound();
  const att = await db.attendanceMark.groupBy({ by: ["status"], where: { studentId: st.id }, _count: true });
  const c = (k: string) => att.find((x) => x.status === k)?._count ?? 0;
  const pct = attendancePct({ present: c("PRESENT"), late: c("LATE"), absent: c("ABSENT"), leave: c("LEAVE") });
  return (
    <>
      <div className="no-print">
        <PageHeader eyebrow={<><OS /> My School</>} title={`Report card · ${st.name}`} crumbs={[{ href: `/school/exams/${id}/results?section=${st.sectionId}`, label: "Results" }]}
          actions={<div className="w-56"><PrintButton label="Print report card" /></div>} />
      </div>
      <article className="mx-auto max-w-3xl rounded-[14px] bg-white p-8 text-[#0A1220] shadow-[0_8px_28px_rgba(0,0,0,0.35)] print:shadow-none" aria-label="Report card">
        <header className="border-b border-[#E3E8F0] pb-4 text-center">
          <p className="text-2xl">{s.org.name}</p>
          <p className="mt-1 text-xs tracking-[2px] text-[#0348EA] uppercase">Report card · {r.exam.name}</p>
        </header>
        <dl className="mt-4 grid grid-cols-2 gap-y-1.5 text-sm sm:grid-cols-4">
          <dt className="text-[#5B6B82]">Student</dt><dd>{st.name}</dd>
          <dt className="text-[#5B6B82]">Class</dt><dd>{r.section.class.name} – {r.section.name}</dd>
          <dt className="text-[#5B6B82]">Roll no.</dt><dd>{st.rollNo ?? "—"}</dd>
          <dt className="text-[#5B6B82]">Admission no.</dt><dd>{st.admissionNo}</dd>
        </dl>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[420px] text-sm">
            <thead className="bg-[#F4F6FA] text-left text-xs tracking-[1px] text-[#5B6B82] uppercase"><tr><th className="px-3 py-2 font-normal">Subject</th><th className="px-3 py-2 text-right font-normal">Max</th><th className="px-3 py-2 text-right font-normal">Marks</th><th className="px-3 py-2 font-normal">Grade</th></tr></thead>
            <tbody className="divide-y divide-[#E3E8F0]">
              {me.subjects.map((m) => <tr key={m.paperId}><td className="px-3 py-2">{m.subject}</td><td className="px-3 py-2 text-right">{m.max}</td><td className="px-3 py-2 text-right">{m.absent ? "Absent" : m.marks ?? "—"}</td><td className="px-3 py-2">{m.grade ?? "—"}</td></tr>)}
            </tbody>
            <tfoot className="border-t-2 border-[#0A1220]"><tr><td className="px-3 py-2">Total</td><td className="px-3 py-2 text-right">{me.max}</td><td className="px-3 py-2 text-right">{me.total}</td><td className="px-3 py-2">{me.grade}</td></tr></tfoot>
          </table>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-3 text-center text-sm">
          <div className="rounded-lg bg-[#F4F6FA] p-3"><p className="text-[#5B6B82]">Percentage</p><p className="text-xl">{me.pct.toFixed(1)}%</p></div>
          <div className="rounded-lg bg-[#F4F6FA] p-3"><p className="text-[#5B6B82]">Rank in section</p><p className="text-xl">{me.complete ? `${me.rank} of ${r.rows.length}` : "—"}</p></div>
          <div className="rounded-lg bg-[#F4F6FA] p-3"><p className="text-[#5B6B82]">Attendance</p><p className="text-xl">{pct === null ? "—" : `${pct}%`}</p></div>
        </div>
        <p className="mt-5 text-xs text-[#5B6B82]">Grades: {GRADES.map(([min, g], i) => `${g} ${min}${i ? `–${GRADES[i - 1][0] - 1}` : "–100"}`).join(" · ")}</p>
        <div className="mt-12 grid grid-cols-3 gap-6 text-center text-xs text-[#5B6B82]"><p className="border-t border-[#C9D2E0] pt-1">Class teacher</p><p className="border-t border-[#C9D2E0] pt-1">Principal</p><p className="border-t border-[#C9D2E0] pt-1">Parent</p></div>
      </article>
    </>
  );
}
