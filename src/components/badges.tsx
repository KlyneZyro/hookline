import { STATUS_LABEL, type ReportStatus } from "@/lib/labels";

const RISK_STYLE = {
  high: "bg-signal text-white",
  medium: "bg-caution text-white",
  low: "bg-calm/15 text-calm",
} as const;

export function RiskBadge({ level, score }: { level: string; score?: number }) {
  const style = RISK_STYLE[level as keyof typeof RISK_STYLE] ?? RISK_STYLE.low;
  return (
    <span className={`inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 font-mono text-xs font-medium uppercase ${style}`}>
      {level}
      {score !== undefined && <span className="opacity-80">{score}</span>}
    </span>
  );
}

const STATUS_STYLE: Record<ReportStatus, string> = {
  new: "border-signal text-signal",
  triaging: "border-caution text-caution",
  confirmed_phish: "border-ink bg-ink text-paper",
  false_positive: "border-line text-muted",
  closed: "border-line text-muted",
};

export function StatusPill({ status }: { status: ReportStatus }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function when(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }).format(new Date(iso));
}
