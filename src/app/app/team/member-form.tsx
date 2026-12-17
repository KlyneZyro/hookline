"use client";

import { useActionState } from "react";
import { setMemberRole, type TeamState } from "./actions";

export function MemberForm() {
  const [state, action, pending] = useActionState<TeamState, FormData>(setMemberRole, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <label className="min-w-60 flex-1">
        <span className="label">Email of an existing account</span>
        <input name="email" type="email" required className="field mt-1 text-sm" />
      </label>
      <label>
        <span className="label">Role</span>
        <select name="role" defaultValue="reporter" className="field mt-1 text-sm">
          <option value="reporter">Reporter</option>
          <option value="analyst">Analyst</option>
          <option value="admin">Admin</option>
        </select>
      </label>
      <button className="btn" disabled={pending}>Add or update</button>
      {state.error && <p role="alert" className="w-full text-sm text-signal">{state.error}</p>}
      {state.ok && <p role="status" className="w-full text-sm text-calm">{state.ok}</p>}
    </form>
  );
}
