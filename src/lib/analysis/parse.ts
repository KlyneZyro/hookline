/**
 * Minimal RFC 5322-ish parser for pasted emails. It is deliberately forgiving:
 * users paste whatever their mail client gives them ("Show original", .eml,
 * or just the body), so nothing here throws.
 */

export type ParsedMessage = {
  headers: Map<string, string[]>;
  body: string;
  hasHeaders: boolean;
};

const HEADER_LINE = /^[A-Za-z0-9-]{1,76}:\s?/;

export function parseMessage(raw: string): ParsedMessage {
  const text = raw.replace(/\r\n?/g, "\n");
  const firstLine = text.split("\n", 1)[0] ?? "";
  if (!HEADER_LINE.test(firstLine)) {
    return { headers: new Map(), body: text, hasHeaders: false };
  }

  const split = text.search(/\n\s*\n/);
  const headerBlock = split === -1 ? text : text.slice(0, split);
  const body = split === -1 ? "" : text.slice(split).replace(/^\n\s*\n/, "");

  const headers = new Map<string, string[]>();
  let current: { name: string; value: string } | null = null;
  const flush = () => {
    if (!current) return;
    const list = headers.get(current.name) ?? [];
    list.push(current.value.trim());
    headers.set(current.name, list);
  };

  for (const line of headerBlock.split("\n")) {
    if (/^[ \t]/.test(line) && current) {
      current.value += " " + line.trim(); // folded continuation
      continue;
    }
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    flush();
    current = { name: line.slice(0, idx).trim().toLowerCase(), value: line.slice(idx + 1) };
  }
  flush();

  return { headers, body, hasHeaders: headers.size > 0 };
}

export function header(msg: ParsedMessage, name: string): string | undefined {
  return msg.headers.get(name.toLowerCase())?.[0];
}

export type Address = { name: string; address: string; domain: string };

export function parseAddress(value: string | undefined): Address | null {
  if (!value) return null;
  const angle = value.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>/);
  const address = (angle ? angle[2] : value).trim().replace(/^mailto:/i, "");
  const at = address.lastIndexOf("@");
  if (at === -1) return null;
  return {
    name: angle ? angle[1].trim() : "",
    address: address.toLowerCase(),
    domain: address.slice(at + 1).toLowerCase().replace(/[>\s].*$/, ""),
  };
}

// Second-level suffixes common in our market. Not a full public-suffix list,
// which is fine for a heuristic comparison of sender vs. reply domains.
const MULTI_PART_SUFFIXES = new Set([
  "co.uk", "org.uk", "ac.uk", "gov.uk", "ltd.uk", "plc.uk", "me.uk", "nhs.uk",
  "com.au", "co.nz", "co.jp", "com.br", "co.in", "com.ph",
]);

export function registrableDomain(host: string): string {
  const labels = host.toLowerCase().replace(/\.$/, "").split(".").filter(Boolean);
  if (labels.length <= 2) return labels.join(".");
  const lastTwo = labels.slice(-2).join(".");
  return MULTI_PART_SUFFIXES.has(lastTwo) ? labels.slice(-3).join(".") : lastTwo;
}

export type Link = { href: string; text: string | null; host: string | null };

export function extractLinks(body: string): Link[] {
  const links: Link[] = [];
  const seen = new Set<string>();

  const anchor = /<a\b[^>]*?href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (const m of body.matchAll(anchor)) {
    const text = m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    links.push({ href: m[1], text: text || null, host: hostOf(m[1]) });
    seen.add(m[1]);
  }

  const bare = /\bhttps?:\/\/[^\s"'<>)\]]+/gi;
  for (const m of body.matchAll(bare)) {
    const href = m[0].replace(/[.,;:!?]+$/, "");
    if (seen.has(href)) continue;
    seen.add(href);
    links.push({ href, text: null, host: hostOf(href) });
  }
  return links;
}

export function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function attachmentNames(msg: ParsedMessage): string[] {
  const names = new Set<string>();
  const re = /(?:filename|name)\*?=\s*"?([^";\n]+)"?/gi;
  for (const m of msg.body.matchAll(re)) names.add(m[1].trim());
  for (const v of msg.headers.get("content-disposition") ?? []) {
    for (const m of v.matchAll(re)) names.add(m[1].trim());
  }
  return [...names];
}
