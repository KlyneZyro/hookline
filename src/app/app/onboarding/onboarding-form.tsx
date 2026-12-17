"use client";

import { useActionState } from "react";
import { createOrganization, type OnboardState } from "./actions";

export function OnboardingForm() {
  const [state, action, pending] = useActionState<OnboardState, FormData>(createOrganization, {});
  return (
    <form action={action} className="max-w-md space-y-3">
      <label className="block">
        <span className="label">Organisation name</span>
        <input name="name" required minLength={2} maxLength={120} className="field mt-1" />
      </label>
      {state.error && <p role="alert" className="text-sm text-signal">{state.error}</p>}
      <button className="btn" disabled={pending}>Create organisation</button>
    </form>
  );
}
