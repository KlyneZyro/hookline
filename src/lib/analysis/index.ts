import { header, parseMessage, parseAddress } from "./parse";
import { buildContext, RULES, type Signal } from "./signals";

export type { Signal } from "./signals";

export const DEFAULT_PROTECTED_DOMAINS = [
  "microsoft.com", "office.com", "outlook.com", "live.com", "sharepoint.com",
  "google.com", "apple.com", "paypal.com", "docusign.com", "dropbox.com", "adobe.com",
  "amazon.co.uk", "amazon.com", "hmrc.gov.uk", "gov.uk", "royalmail.com",
  "barclays.co.uk", "hsbc.co.uk", "lloydsbank.com", "natwest.com", "santander.co.uk",
];

export type RiskLevel = "low" | "medium" | "high";

export type Analysis = {
  subject: string;
  sender: string;
  score: number;
  level: RiskLevel;
  signals: Signal[];
  linkCount: number;
};

const SEVERITY_ORDER = { high: 0, medium: 1, low: 2, info: 3 } as const;

export function riskLevel(score: number): RiskLevel {
  // Keep in sync with the generated column `reports.risk_level`.
  if (score >= 70) return "high";
  if (score >= 40) return "medium";
  return "low";
}

export function analyzeEmail(raw: string, opts: { protectedDomains?: string[] } = {}): Analysis {
  const msg = parseMessage(raw);
  const ctx = buildContext(msg, opts.protectedDomains ?? DEFAULT_PROTECTED_DOMAINS);

  const signals = RULES.flatMap((rule) => {
    const r = rule(ctx);
    return r == null ? [] : Array.isArray(r) ? r : [r];
  }).sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.weight - a.weight);

  const score = Math.min(100, signals.reduce((sum, s) => sum + s.weight, 0));
  const from = parseAddress(header(msg, "from"));

  return {
    subject: (header(msg, "subject") ?? "(no subject)").slice(0, 500),
    sender: (from?.address ?? header(msg, "from") ?? "(unknown sender)").slice(0, 320),
    score,
    level: riskLevel(score),
    signals,
    linkCount: ctx.links.length,
  };
}
