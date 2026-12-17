/**
 * Only allow same-origin relative paths as post-login destinations.
 * Rejects absolute URLs, protocol-relative "//evil.com", backslash tricks
 * ("/\\evil.com") and anything with control characters.
 */
export function safeNext(next: unknown, fallback = "/app"): string {
  if (typeof next !== "string" || next.length === 0 || next.length > 512) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\\]/.test(next)) return fallback;
  return next;
}
