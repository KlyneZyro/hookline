import { z } from "zod";

export const STATUSES = ["new", "triaging", "confirmed_phish", "false_positive", "closed"] as const;
export const LEVELS = ["high", "medium", "low"] as const;

const filterSchema = z.object({
  status: z.enum(STATUSES).optional().catch(undefined),
  level: z.enum(LEVELS).optional().catch(undefined),
  q: z.string().max(100).optional().catch(undefined),
});

export type QueueFilters = { status?: (typeof STATUSES)[number]; level?: (typeof LEVELS)[number]; q?: string };

export function parseFilters(params: Record<string, string | string[] | undefined>): QueueFilters {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const parsed = filterSchema.parse({ status: first(params.status), level: first(params.level), q: first(params.q) });
  const q = parsed.q ? sanitizeSearch(parsed.q) : undefined;
  return { status: parsed.status, level: parsed.level, q: q || undefined };
}

/**
 * Search terms are interpolated into a PostgREST `or=(...)` filter, where
 * commas, parentheses and wildcards are syntax. Strip them so a search box
 * can never add extra filter clauses.
 */
export function sanitizeSearch(q: string): string {
  return q.replace(/[,()*%\\:"'.]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
}
