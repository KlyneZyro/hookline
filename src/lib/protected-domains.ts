import { DEFAULT_PROTECTED_DOMAINS } from "@/lib/analysis";

/** Built-in brand list plus the deployment's own domains (comma-separated env var). */
export function protectedDomains(): string[] {
  const extra = (process.env.HOOKLINE_PROTECTED_DOMAINS ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter((d) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d));
  return [...new Set([...DEFAULT_PROTECTED_DOMAINS, ...extra])];
}
