import { SectionSelect } from "./school-ui";

type St = Partial<{ name: string; gender: string | null; dob: Date | null; sectionId: string | null; rollNo: number | null; fatherName: string | null; motherName: string | null; guardianPhone: string; guardianEmail: string | null; address: string | null; concessionPct: unknown; concessionNote: string | null; admittedOn: Date }>;
const v = (x: unknown) => (x === null || x === undefined ? "" : String(x));
const iso = (d?: Date | null) => (d ? new Date(d).toISOString().slice(0, 10) : "");

export function StudentFields({ d = {}, classes }: { d?: St; classes: { id: string; name: string; sections: { id: string; name: string }[] }[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div><label className="label" htmlFor="name">Student name *</label><input className="input" id="name" name="name" required defaultValue={v(d.name)} /></div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label" htmlFor="gender">Gender</label>
          <select className="input" id="gender" name="gender" defaultValue={v(d.gender)}><option value="">—</option><option>Girl</option><option>Boy</option><option>Other</option></select></div>
        <div><label className="label" htmlFor="dob">Date of birth</label><input className="input" id="dob" name="dob" type="date" defaultValue={iso(d.dob)} /></div>
      </div>
      <SectionSelect classes={classes} value={d.sectionId} label="Class and section *" />
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label" htmlFor="rollNo">Roll no.</label><input className="input" id="rollNo" name="rollNo" type="number" min="1" defaultValue={v(d.rollNo)} /></div>
        <div><label className="label" htmlFor="admittedOn">Admitted on *</label><input className="input" id="admittedOn" name="admittedOn" type="date" required defaultValue={iso(d.admittedOn ?? new Date())} /></div>
      </div>
      <div><label className="label" htmlFor="fatherName">Father&apos;s name</label><input className="input" id="fatherName" name="fatherName" defaultValue={v(d.fatherName)} /></div>
      <div><label className="label" htmlFor="motherName">Mother&apos;s name</label><input className="input" id="motherName" name="motherName" defaultValue={v(d.motherName)} /></div>
      <div><label className="label" htmlFor="guardianPhone">Parent mobile *</label><input className="input" id="guardianPhone" name="guardianPhone" type="tel" required placeholder="+91" defaultValue={v(d.guardianPhone)} /></div>
      <div><label className="label" htmlFor="guardianEmail">Parent email</label><input className="input" id="guardianEmail" name="guardianEmail" type="email" defaultValue={v(d.guardianEmail)} /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="address">Address</label><input className="input" id="address" name="address" defaultValue={v(d.address)} /></div>
      <div><label className="label" htmlFor="concessionPct">Fee concession %</label><input className="input" id="concessionPct" name="concessionPct" type="number" min="0" max="100" step="0.01" defaultValue={v(d.concessionPct === undefined ? 0 : Number(d.concessionPct))} /></div>
      <div><label className="label" htmlFor="concessionNote">Concession reason</label><input className="input" id="concessionNote" name="concessionNote" placeholder="e.g. Sibling, staff ward, merit" defaultValue={v(d.concessionNote)} /></div>
    </div>
  );
}
