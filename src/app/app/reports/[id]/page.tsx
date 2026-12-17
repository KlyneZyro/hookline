import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { RiskBadge, StatusPill, when } from "@/components/badges";
import { analyzeEmail, type Signal } from "@/lib/analysis";
import { protectedDomains } from "@/lib/protected-domains";
import { canTriage, requireOrg, STATUS_LABEL } from "@/lib/session";
import { TriageForm } from "./triage-form";

export const metadata: Metadata = { title: "Report" };

const SEV_COLOR = { high: "var(--color-signal)", medium: "var(--color-caution)", low: "var(--color-line)", info: "var(--color-line)" };

export default async function ReportDetail({ params, searchParams }: PageProps<"/app/reports/[id]">) {
  const { id } = await params;
  const { submitted } = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();

  const { supabase, current, userId } = await requireOrg();
  const { data: report } = await supabase.from("reports").select("*").eq("id", id).maybeSingle();
  if (!report) notFound(); // missing, or hidden by RLS: same response either way

  const analyst = canTriage(current.role) && report.org_id === current.orgId;
  const [events, members] = analyst
    ? await Promise.all([
        supabase.from("report_events").select("id, action, from_status, to_status, actor_id, created_at").eq("report_id", id).order("created_at"),
        supabase.rpc("list_org_members", { p_org: report.org_id }),
      ])
    : [null, null];
  const emailOf = new Map((members?.data ?? []).map((m) => [m.user_id, m.email]));
  const who = (uid: string | null) => (uid === userId ? "you" : (uid && emailOf.get(uid)) || "someone");

  // Integrity check: re-score the stored message. A mismatch means the rules
  // changed since submission, or the score was supplied by something other than this app.
  const recheck = analyzeEmail(report.raw_message, { protectedDomains: protectedDomains() });
  const signals = report.signals as unknown as Signal[];

  return (
    <div className="space-y-8">
      <Link href="/app" className="text-sm text-muted hover:underline">← Back to {analyst ? "queue" : "my reports"}</Link>

      {submitted && (
        <p role="status" className="rounded-md border border-calm/40 bg-calm/10 p-3 text-sm">
          Thanks, your report was sent to your security team. Please delete the email from your inbox.
        </p>
      )}

      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <RiskBadge level={report.risk_level ?? "low"} score={report.risk_score} />
          <StatusPill status={report.status} />
        </div>
        <h1 className="text-2xl font-semibold break-words">{report.subject}</h1>
        <p className="font-mono text-sm text-muted">
          from {report.sender} · reported {when(report.created_at)} by {who(report.reporter_id)}
        </p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-8">
          <section>
            <h2 className="label">Signals</h2>
            <ul className="mt-2 divide-y divide-line rounded-md border border-line bg-panel">
              {signals.map((s, i) => (
                <li key={s.id + i} className="border-l-4 p-3" style={{ borderLeftColor: SEV_COLOR[s.severity] }}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium">{s.title}</span>
                    <span className="font-mono text-xs text-muted">+{s.weight}</span>
                  </div>
                  <p className="mt-1 break-words text-sm text-muted">{s.detail}</p>
                </li>
              ))}
              {!signals.length && <li className="p-3 text-sm text-muted">No signals.</li>}
            </ul>
            {recheck.score !== report.risk_score && (
              <p className="mt-2 text-xs text-caution">
                Re-check scores this message {recheck.score} (stored {report.risk_score}). Rules may have changed since it was submitted.
              </p>
            )}
          </section>

          <section>
            <h2 className="label">Raw message</h2>
            {/* Rendered as text only. Email HTML is never interpreted. */}
            <pre className="mt-2 max-h-[32rem] overflow-auto whitespace-pre-wrap break-words rounded-md border border-line bg-ink p-4 font-mono text-xs leading-relaxed text-paper">
              {report.raw_message}
            </pre>
          </section>
        </div>

        <aside className="space-y-6">
          {analyst ? (
            <section className="rounded-md border border-line bg-panel p-4">
              <h2 className="label mb-3">Triage</h2>
              <TriageForm id={report.id} status={report.status} note={report.analyst_note} />
            </section>
          ) : (
            report.analyst_note && (
              <section className="rounded-md border border-line bg-panel p-4">
                <h2 className="label">Note from security</h2>
                <p className="mt-2 text-sm">{report.analyst_note}</p>
              </section>
            )
          )}

          {events?.data && (
            <section>
              <h2 className="label">Audit trail</h2>
              <ol className="mt-2 space-y-2 border-l border-line pl-4 text-sm">
                {events.data.map((e) => (
                  <li key={e.id}>
                    <p>
                      {e.action === "created" && "Reported"}
                      {e.action === "status_changed" && <>Status {e.from_status ? STATUS_LABEL[e.from_status] : "?"} → {e.to_status ? STATUS_LABEL[e.to_status] : "?"}</>}
                      {e.action === "note_updated" && "Note updated"}
                      <span className="text-muted"> by {who(e.actor_id)}</span>
                    </p>
                    <p className="font-mono text-xs text-muted">{when(e.created_at)}</p>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
