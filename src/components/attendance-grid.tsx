"use client";

import { useState } from "react";
import { useFormAction, type ActionState } from "./action-form";
import { FormError } from "./ui";

type Row = { id: string; name: string; rollNo: number | null; status: string };
const OPTS = [["PRESENT", "P", "Present"], ["ABSENT", "A", "Absent"], ["LATE", "L", "Late"], ["LEAVE", "Lv", "Leave"]] as const;
const COLOR: Record<string, string> = { PRESENT: "border-ok bg-ok/15 text-ok", ABSENT: "border-bad bg-bad/15 text-bad", LATE: "border-amber-300 bg-amber-400/15 text-amber-200", LEAVE: "border-link bg-blue/20 text-link" };

/** Everyone starts present; tap to change. Saves the whole section at once. */
export function AttendanceGrid({ sectionId, date, rows, action }: { sectionId: string; date: string; rows: Row[]; action: (s: ActionState, fd: FormData) => Promise<ActionState> }) {
  const [state, onSubmit, pending] = useFormAction(action);
  const [st, setSt] = useState<Record<string, string>>(Object.fromEntries(rows.map((r) => [r.id, r.status])));
  const absent = Object.values(st).filter((v) => v === "ABSENT").length;
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <input type="hidden" name="sectionId" value={sectionId} /><input type="hidden" name="date" value={date} />
      <FormError message={state?.error} />
      {state?.info && <p role="status" className="rounded-[10px] border border-ok/30 bg-ok/10 px-3.5 py-2.5 text-[15px] text-ok">{state.info}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] text-muted">{rows.length - absent} present · <span className={absent ? "text-bad" : ""}>{absent} absent</span></p>
        <button type="button" className="link cursor-pointer text-sm" onClick={() => setSt(Object.fromEntries(rows.map((r) => [r.id, "PRESENT"])))}>Mark everyone present</button>
      </div>
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <span className="text-[15px] text-ink"><span className="mr-2 inline-block w-7 text-muted-2">{r.rollNo ?? "–"}</span>{r.name}</span>
            <fieldset className="flex gap-1.5">
              <legend className="sr-only">Attendance for {r.name}</legend>
              {OPTS.map(([v, short, long]) => (
                <label key={v} className={`flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-full border px-2.5 text-sm ${st[r.id] === v ? COLOR[v] : "border-line text-muted hover:text-ink"}`} title={long}>
                  <input type="radio" className="sr-only" name={`s-${r.id}`} value={v} checked={st[r.id] === v} onChange={() => setSt({ ...st, [r.id]: v })} aria-label={`${long}: ${r.name}`} />
                  {short}
                </label>
              ))}
            </fieldset>
          </li>
        ))}
      </ul>
      <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" name="notify" value="1" defaultChecked className="h-4 w-4" /> Email parents of absent students</label>
      <button className="btn-primary w-full sm:w-auto" disabled={pending}>{pending ? "Saving…" : "Save attendance"}</button>
    </form>
  );
}
