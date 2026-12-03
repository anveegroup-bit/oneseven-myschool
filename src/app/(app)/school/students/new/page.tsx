import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { classTree } from "@/lib/school-data";
import { ActionForm } from "@/components/action-form";
import { StudentFields } from "@/components/student-fields";
import { OS, PageHeader } from "@/components/ui";
import { saveStudent } from "../../actions";

export const metadata = { title: "Admit a student" };

export default async function NewStudent({ searchParams }: { searchParams: Promise<{ enquiry?: string }> }) {
  const s = await requireSession({ app: "school", roles: ["OWNER", "ADMIN", "MANAGER"] });
  const { enquiry } = await searchParams;
  const [classes, enq] = await Promise.all([
    classTree(s.org.id),
    enquiry ? db.enquiry.findFirst({ where: { id: enquiry, organizationId: s.org.id, studentId: null } }) : Promise.resolve(null),
  ]);
  const firstSection = enq?.classId ? classes.find((c) => c.id === enq.classId)?.sections[0]?.id : undefined;
  return (
    <>
      <PageHeader eyebrow={<><OS /> My School</>} title="Admit a student" subtitle={enq ? `From the enquiry by ${enq.parentName}` : "An admission number is given automatically."} crumbs={[{ href: "/school/students", label: "Students" }]} />
      <ActionForm action={saveStudent} resetOnSuccess={false} className="card max-w-3xl space-y-5 p-[22px] sm:p-[30px]">
        {enq && <input type="hidden" name="enquiryId" value={enq.id} />}
        <StudentFields classes={classes} d={enq ? { name: enq.studentName, sectionId: firstSection, fatherName: enq.parentName, guardianPhone: enq.phone, guardianEmail: enq.email } : {}} />
        <button className="btn-primary">Admit student</button>
      </ActionForm>
    </>
  );
}
