"use client";

import { useActionState, useDeferredValue, useMemo, useState } from "react";
import { analyzeEmail, DEFAULT_PROTECTED_DOMAINS } from "@/lib/analysis";
import { RiskBadge } from "@/components/badges";
import { submitReport, type SubmitState } from "./actions";

export function ReportForm() {
  const [state, action, pending] = useActionState<SubmitState, FormData>(submitReport, {});
  const [raw, setRaw] = useState("");
  const deferred = useDeferredValue(raw);
  // Preview only; the server re-scores with the deployment's own protected domains.
  const preview = useMemo(
    () => (deferred.trim().length >= 10 ? analyzeEmail(deferred, { protectedDomains: DEFAULT_PROTECTED_DOMAINS }) : null),
    [deferred],
  );

  return (
    <form action={action} className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div>
        <label htmlFor="raw" className="label">Raw email (headers + body)</label>
        <textarea id="raw" name="raw" required rows={22} spellCheck={false} value={raw} onChange={(e) => setRaw(e.target.value)}
          placeholder={"From: ...\nSubject: ...\nAuthentication-Results: ...\n\nBody"}
          className="field mt-1 font-mono text-xs leading-relaxed" />
        {state.error && <p role="alert" className="mt-2 text-sm text-signal">{state.error}</p>}
        <div className="mt-3 flex items-center gap-3">
          <button className="btn" disabled={pending || raw.trim().length < 10}>{pending ? "Submitting…" : "Submit report"}</button>
          <p className="text-xs text-muted">Don&apos;t click links or open attachments in the email.</p>
        </div>
      </div>

      <aside aria-live="polite" className="h-fit rounded-md border border-line bg-panel p-4">
        <p className="label">Live preview</p>
        {preview ? (
          <>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-sm font-medium">Risk</span>
              <RiskBadge level={preview.level} score={preview.score} />
            </div>
            <ul className="mt-3 space-y-2 text-sm">
              {preview.signals.map((s, i) => (
                <li key={s.id + i} className="border-l-2 pl-2" style={{ borderColor: s.severity === "high" ? "var(--color-signal)" : s.severity === "medium" ? "var(--color-caution)" : "var(--color-line)" }}>
                  {s.title}
                </li>
              ))}
              {!preview.signals.length && <li className="text-muted">No signals found.</li>}
            </ul>
          </>
        ) : (
          <p className="mt-2 text-sm text-muted">
            In Outlook use <em>View → View message source</em>; in Gmail use <em>Show original</em>. Paste it all here.
          </p>
        )}
      </aside>
    </form>
  );
}
