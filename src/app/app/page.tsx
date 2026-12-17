import type { Metadata } from "next";
import Link from "next/link";
import { RiskBadge, StatusPill, when } from "@/components/badges";
import { LEVELS, parseFilters, STATUSES } from "@/lib/filters";
import { canTriage, requireOrg, STATUS_LABEL } from "@/lib/session";

export const metadata: Metadata = { title: "Queue" };

export default async function QueuePage({ searchParams }: PageProps<"/app">) {
  const { supabase, current, userId } = await requireOrg();
  const filters = parseFilters(await searchParams);
  const analyst = canTriage(current.role);

  let query = supabase
    .from("reports")
    .select("id, subject, sender, risk_score, risk_level, status, created_at, reporter_id")
    .eq("org_id", current.orgId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (!analyst) query = query.eq("reporter_id", userId);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.level) query = query.eq("risk_level", filters.level);
  if (filters.q) query = query.or(`subject.ilike.%${filters.q}%,sender.ilike.%${filters.q}%`);

  const [{ data: reports, error }, stats] = await Promise.all([
    query,
    analyst ? loadStats(supabase, current.orgId) : Promise.resolve(null),
  ]);
  if (error) throw new Error(error.message);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label">{current.orgName}</p>
          <h1 className="mt-1 text-2xl font-semibold">{analyst ? "Report queue" : "My reports"}</h1>
        </div>
        <Link href="/app/report" className="btn">Report an email</Link>
      </header>

      {stats && (
        <section className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line md:grid-cols-4">
          <Stat label="Open" value={stats.open} hint="new + triaging" />
          <Stat label="High risk open" value={stats.highOpen} tone={stats.highOpen ? "signal" : undefined} />
          <Stat label="Confirmed (30d)" value={stats.confirmed30} />
          <Stat label="Median time to triage" value={stats.medianTriage} />
        </section>
      )}

      <form className="flex flex-wrap items-end gap-3" role="search">
        <label>
          <span className="label">Status</span>
          <select name="status" defaultValue={filters.status ?? ""} className="field mt-1 py-1.5 text-sm">
            <option value="">Any</option>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
        <label>
          <span className="label">Risk</span>
          <select name="level" defaultValue={filters.level ?? ""} className="field mt-1 py-1.5 text-sm">
            <option value="">Any</option>
            {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>
        <label className="min-w-48 flex-1">
          <span className="label">Subject or sender</span>
          <input name="q" defaultValue={filters.q ?? ""} maxLength={100} className="field mt-1 py-1.5 text-sm" />
        </label>
        <button className="btn btn-ghost">Filter</button>
      </form>

      <div className="overflow-x-auto rounded-md border border-line bg-panel">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-left">
            <tr>
              <th className="label px-4 py-2 font-normal">Risk</th>
              <th className="label px-4 py-2 font-normal">Subject</th>
              <th className="label px-4 py-2 font-normal">Sender</th>
              <th className="label px-4 py-2 font-normal">Status</th>
              <th className="label px-4 py-2 font-normal">Reported</th>
            </tr>
          </thead>
          <tbody>
            {reports?.map((r) => (
              <tr key={r.id} className="border-b border-line/60 last:border-0 hover:bg-paper">
                <td className="px-4 py-3"><RiskBadge level={r.risk_level ?? "low"} score={r.risk_score} /></td>
                <td className="max-w-80 truncate px-4 py-3">
                  <Link href={`/app/reports/${r.id}`} className="font-medium hover:underline">{r.subject}</Link>
                </td>
                <td className="max-w-60 truncate px-4 py-3 font-mono text-xs">{r.sender}</td>
                <td className="px-4 py-3"><StatusPill status={r.status} /></td>
                <td className="whitespace-nowrap px-4 py-3 text-muted">{when(r.created_at)}</td>
              </tr>
            ))}
            {!reports?.length && (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-muted">No reports match.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string | number; hint?: string; tone?: "signal" }) {
  return (
    <div className="bg-panel p-4">
      <p className="label">{label}</p>
      <p className={`mt-1 font-mono text-2xl ${tone === "signal" ? "text-signal" : ""}`}>{value}</p>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

type Client = Awaited<ReturnType<typeof requireOrg>>["supabase"];

async function loadStats(supabase: Client, orgId: string) {
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const { data, error } = await supabase
    .from("reports")
    .select("status, risk_level, created_at, triaged_at")
    .eq("org_id", orgId)
    .gte("created_at", since);
  if (error) throw new Error(error.message);

  const rows = data ?? [];
  const open = rows.filter((r) => r.status === "new" || r.status === "triaging");
  const minutes = rows
    .filter((r) => r.triaged_at)
    .map((r) => (Date.parse(r.triaged_at!) - Date.parse(r.created_at)) / 60000)
    .sort((a, b) => a - b);
  const median = minutes.length ? minutes[Math.floor(minutes.length / 2)] : null;

  return {
    open: open.length,
    highOpen: open.filter((r) => r.risk_level === "high").length,
    confirmed30: rows.filter((r) => r.status === "confirmed_phish").length,
    medianTriage: median === null ? "–" : median < 60 ? `${Math.round(median)}m` : `${(median / 60).toFixed(1)}h`,
  };
}
