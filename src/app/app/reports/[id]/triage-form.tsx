"use client";

import { useActionState } from "react";
import { STATUSES } from "@/lib/filters";
import { STATUS_LABEL as LABEL } from "@/lib/labels";
import { triage, type TriageState } from "./actions";

export function TriageForm({ id, status, note }: { id: string; status: string; note: string | null }) {
  const [state, action, pending] = useActionState<TriageState, FormData>(triage, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <label className="block">
        <span className="label">Status</span>
        <select name="status" defaultValue={status} className="field mt-1 text-sm">
          {STATUSES.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}
        </select>
      </label>
      <label className="block">
        <span className="label">Analyst note</span>
        <textarea name="note" rows={4} maxLength={4000} defaultValue={note ?? ""} className="field mt-1 text-sm" />
      </label>
      {state.error && <p role="alert" className="text-sm text-signal">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-calm">Saved.</p>}
      <button className="btn" disabled={pending}>{pending ? "Saving…" : "Save triage"}</button>
    </form>
  );
}
