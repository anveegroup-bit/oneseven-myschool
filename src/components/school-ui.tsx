import type { FeeLine } from "@/lib/school";
import { whatsappLink } from "@/lib/phone";

export function Chip({ label, dot }: { label: string; dot: string }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-[rgba(127,140,170,0.08)] px-3 py-1 text-[13px] whitespace-nowrap text-ink">
      <i aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: dot }} />
      {label}
    </span>
  );
}

const FEE: Record<FeeLine["status"], { label: string; dot: string }> = {
  PAID: { label: "Paid", dot: "#4FD1A5" }, PART: { label: "Part paid", dot: "#F5B544" },
  DUE: { label: "Due soon", dot: "#82A8FF" }, OVERDUE: { label: "Overdue", dot: "#FF9A8A" }, UPCOMING: { label: "Upcoming", dot: "#9AA7BC" },
};
export const FeeChip = ({ status }: { status: FeeLine["status"] }) => <Chip {...FEE[status]} />;

export const ATT_DOT = { PRESENT: "#4FD1A5", ABSENT: "#FF9A8A", LATE: "#F5B544", LEAVE: "#82A8FF" } as const;

/** Small WhatsApp link to a parent with a ready message (opens wa.me). */
export function ParentWhatsApp({ phone, text, label = "WhatsApp parent" }: { phone: string; text: string; label?: string }) {
  const href = whatsappLink(phone, text);
  if (!href) return null;
  return <a href={href} target="_blank" rel="noopener" className="text-sm text-[#4FD1A5] hover:underline">{label}</a>;
}

/** Select of every section, grouped by class. */
export function SectionSelect({
  id = "sectionId", name = "sectionId", classes, value, required = true, label = "Class and section", allowEmpty,
}: {
  id?: string; name?: string; value?: string | null; required?: boolean; label?: string; allowEmpty?: string;
  classes: { id: string; name: string; sections: { id: string; name: string }[] }[];
}) {
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <select className="input" id={id} name={name} defaultValue={value ?? ""} required={required}>
        <option value="">{allowEmpty ?? "Choose…"}</option>
        {classes.map((c) => (
          <optgroup key={c.id} label={c.name}>
            {c.sections.map((s) => <option key={s.id} value={s.id}>{c.name} – {s.name}</option>)}
          </optgroup>
        ))}
      </select>
    </div>
  );
}
