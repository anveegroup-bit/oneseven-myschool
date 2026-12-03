import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { canManage, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { classTree } from "@/lib/school-data";
import { SectionSelect } from "@/components/school-ui";
import { Empty, OS, PageHeader } from "@/components/ui";

export const metadata = { title: "Students" };

export default async function Students({ searchParams }: { searchParams: Promise<{ q?: string; sectionId?: string; left?: string }> }) {
  const s = await requireSession({ app: "school" });
  const sp = await searchParams;
  const q = sp.q?.trim();
  const where: Prisma.StudentWhereInput = {
    organizationId: s.org.id, status: sp.left ? "LEFT" : "ACTIVE",
    ...(sp.sectionId && { sectionId: sp.sectionId }),
    ...(q && { OR: [{ name: { contains: q, mode: "insensitive" } }, { admissionNo: { contains: q, mode: "insensitive" } }, { guardianPhone: { contains: q } }, { fatherName: { contains: q, mode: "insensitive" } }, { motherName: { contains: q, mode: "insensitive" } }] }),
  };
  const [classes, students, total] = await Promise.all([
    classTree(s.org.id),
    db.student.findMany({ where, orderBy: [{ section: { class: { position: "asc" } } }, { section: { name: "asc" } }, { rollNo: "asc" }, { name: "asc" }], take: 300, include: { section: { include: { class: true } } } }),
    db.student.count({ where }),
  ]);
  return (
    <>
      <PageHeader eyebrow={<><OS /> My School</>} title="Students" subtitle={`${total} ${sp.left ? "former" : "current"} student${total === 1 ? "" : "s"}`}
        actions={canManage(s.role) ? <Link href="/school/students/new" className="btn-primary">Admit a student</Link> : undefined} />
      <form className="card mb-5 grid grid-cols-1 items-end gap-3 p-[18px] sm:grid-cols-[1fr_220px_auto_auto]" role="search">
        <div><label className="label" htmlFor="q">Search</label><input className="input" id="q" name="q" defaultValue={q} placeholder="Name, admission no., parent or mobile" /></div>
        <SectionSelect classes={classes} value={sp.sectionId} required={false} label="Class" allowEmpty="All classes" />
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="left" value="1" defaultChecked={!!sp.left} className="h-4 w-4" /> Left school</label>
        <button className="btn-secondary">Filter</button>
      </form>
      {students.length ? (
        <>
          <ul className="space-y-3 sm:hidden">
            {students.map((st) => (
              <li key={st.id}><Link href={`/school/students/${st.id}`} className="card card-hover block p-4">
                <p className="text-[17px] text-ink">{st.name}</p>
                <p className="text-sm text-muted-2">{st.section ? `${st.section.class.name}-${st.section.name}` : "No class"}{st.rollNo ? ` · Roll ${st.rollNo}` : ""} · {st.admissionNo}</p>
              </Link></li>
            ))}
          </ul>
          <div className="card relative hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[720px]">
              <thead className="border-b border-line bg-soft"><tr><th className="th">Student</th><th className="th">Class</th><th className="th">Roll</th><th className="th">Admission no.</th><th className="th">Parent</th><th className="th">Mobile</th></tr></thead>
              <tbody className="divide-y divide-line">
                {students.map((st) => (
                  <tr key={st.id} className="hover:bg-soft">
                    <td className="td"><Link className="text-ink hover:text-link" href={`/school/students/${st.id}`}>{st.name}</Link></td>
                    <td className="td">{st.section ? `${st.section.class.name} – ${st.section.name}` : "—"}</td>
                    <td className="td">{st.rollNo ?? "—"}</td><td className="td">{st.admissionNo}</td>
                    <td className="td">{st.fatherName ?? st.motherName ?? "—"}</td><td className="td">{st.guardianPhone}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : <Empty title={q || sp.sectionId ? "No students match." : "No students yet."}>{classes.length ? "Admit a student, or admit one from an enquiry." : "Set up your classes first in School setup."}</Empty>}
    </>
  );
}
