import {
  attachmentNames, extractLinks, header, parseAddress, registrableDomain,
  type Address, type Link, type ParsedMessage,
} from "./parse";

export type Severity = "info" | "low" | "medium" | "high";

export type Signal = {
  id: string;
  severity: Severity;
  weight: number;
  title: string;
  detail: string;
};

export type Context = {
  msg: ParsedMessage;
  from: Address | null;
  links: Link[];
  text: string; // lower-cased body text with tags stripped
  protectedDomains: string[];
};

export function buildContext(msg: ParsedMessage, protectedDomains: string[]): Context {
  const text = msg.body
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase();
  return {
    msg,
    from: parseAddress(header(msg, "from")),
    links: extractLinks(msg.body),
    text,
    protectedDomains: protectedDomains.map((d) => d.toLowerCase()),
  };
}

type Rule = (ctx: Context) => Signal | Signal[] | null;

// ---------------------------------------------------------------- auth results
const authResults: Rule = ({ msg }) => {
  const values = msg.headers.get("authentication-results");
  if (!msg.hasHeaders) return null;
  if (!values?.length) {
    return {
      id: "auth_missing", severity: "info", weight: 5,
      title: "No authentication results",
      detail: "The pasted headers have no Authentication-Results, so SPF/DKIM/DMARC can't be checked.",
    };
  }
  const joined = values.join(" ").toLowerCase();
  const out: Signal[] = [];
  const spf = joined.match(/\bspf=(\w+)/)?.[1];
  const dkim = joined.match(/\bdkim=(\w+)/)?.[1];
  const dmarc = joined.match(/\bdmarc=(\w+)/)?.[1];
  if (spf === "fail") out.push({ id: "spf_fail", severity: "high", weight: 20, title: "SPF failed", detail: "The sending server is not authorised to send for this domain." });
  else if (spf === "softfail") out.push({ id: "spf_softfail", severity: "medium", weight: 10, title: "SPF soft-fail", detail: "The domain's SPF record marks this server as probably not authorised." });
  if (dkim === "fail") out.push({ id: "dkim_fail", severity: "high", weight: 15, title: "DKIM failed", detail: "The DKIM signature did not verify, so content or sender may have been altered." });
  if (dmarc === "fail") out.push({ id: "dmarc_fail", severity: "high", weight: 25, title: "DMARC failed", detail: "The visible From domain is not aligned with an authenticated domain." });
  return out;
};

// ---------------------------------------------------------------- sender mismatches
const replyToMismatch: Rule = ({ msg, from }) => {
  const replyTo = parseAddress(header(msg, "reply-to"));
  if (!from || !replyTo) return null;
  if (registrableDomain(replyTo.domain) === registrableDomain(from.domain)) return null;
  if (lookalikeOf(replyTo.domain, [registrableDomain(from.domain)])) {
    return {
      id: "reply_to_lookalike", severity: "high", weight: 25,
      title: "Replies go to a lookalike of the sender's domain",
      detail: `From is ${from.domain} but Reply-To is ${replyTo.domain}. Classic invoice-redirection setup.`,
    };
  }
  return {
    id: "reply_to_mismatch", severity: "medium", weight: 15,
    title: "Replies go to a different domain",
    detail: `From is ${from.domain} but Reply-To is ${replyTo.domain}. Common in invoice and payroll fraud.`,
  };
};

const returnPathMismatch: Rule = ({ msg, from }) => {
  const rp = parseAddress(header(msg, "return-path"));
  if (!from || !rp) return null;
  if (registrableDomain(rp.domain) === registrableDomain(from.domain)) return null;
  return {
    id: "return_path_mismatch", severity: "low", weight: 5,
    title: "Envelope sender differs from From",
    detail: `Return-Path is ${rp.domain}. Normal for many mailing services, suspicious alongside other signals.`,
  };
};

const displayNameSpoof: Rule = ({ from }) => {
  if (!from?.name) return null;
  const embedded = from.name.match(/[\w.+-]+@([\w-]+\.[\w.-]+)/);
  if (embedded && embedded[1].toLowerCase() !== from.domain) {
    return {
      id: "display_name_spoof", severity: "high", weight: 20,
      title: "Display name shows a different address",
      detail: `The name says "${embedded[0]}" but the real sender is ${from.address}.`,
    };
  }
  return null;
};

const FREEMAIL = new Set(["gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "hotmail.co.uk", "live.co.uk", "yahoo.com", "yahoo.co.uk", "icloud.com", "aol.com", "proton.me", "protonmail.com", "gmx.com"]);
const EXEC_TITLE = /\b(ceo|cfo|coo|md|managing (director|partner)|director|partner|head of finance|finance director)\b/i;

const freemailExecutive: Rule = ({ from }) => {
  if (!from?.name || !FREEMAIL.has(from.domain) || !EXEC_TITLE.test(from.name)) return null;
  return {
    id: "freemail_executive", severity: "medium", weight: 20,
    title: "Executive name on a personal mailbox",
    detail: `"${from.name}" is sending from ${from.domain}. Typical of CEO-fraud and gift-card scams.`,
  };
};

// ---------------------------------------------------------------- lookalikes
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

function deconfuse(s: string): string {
  return s.replace(/rn/g, "m").replace(/vv/g, "w").replace(/0/g, "o").replace(/[1l|]/g, "l").replace(/5/g, "s");
}

export function lookalikeOf(domain: string, protectedDomains: string[]): string | null {
  const reg = registrableDomain(domain);
  for (const p of protectedDomains) {
    if (reg === p || domain.endsWith("." + p)) return null; // genuine
  }
  for (const p of protectedDomains) {
    const label = reg.split(".")[0];
    const pLabel = p.split(".")[0];
    if (pLabel.length < 4) continue;
    const plain = deconfuse(label);
    const target = deconfuse(pLabel);
    if (plain === target) return p;
    if (Math.abs(label.length - pLabel.length) <= 2 && levenshtein(label, pLabel) <= (pLabel.length >= 8 ? 2 : 1)) return p;
    // brand stuffed into another domain: microsoft-support-login.com
    if (plain.includes(target)) return p;
  }
  return null;
}

const lookalikeDomains: Rule = ({ from, links, protectedDomains }) => {
  const out: Signal[] = [];
  const hosts = new Set<string>();
  if (from) hosts.add(from.domain);
  for (const l of links) if (l.host) hosts.add(l.host);
  for (const h of hosts) {
    if (h.split(".").some((label) => label.startsWith("xn--"))) {
      out.push({ id: "punycode_domain", severity: "high", weight: 20, title: "Internationalised (punycode) domain", detail: `${h} uses punycode, often used to imitate familiar domains.` });
      continue;
    }
    const target = lookalikeOf(h, protectedDomains);
    if (target) {
      out.push({ id: "lookalike_domain", severity: "high", weight: 25, title: "Lookalike domain", detail: `${h} imitates ${target}.` });
    }
  }
  return dedupe(out);
};

// ---------------------------------------------------------------- links
const SHORTENERS = new Set(["bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "buff.ly", "rebrand.ly", "cutt.ly", "shorturl.at", "rb.gy"]);

const linkRules: Rule = ({ links }) => {
  const out: Signal[] = [];
  for (const l of links) {
    if (!l.host) continue;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(l.host) || l.host.startsWith("[")) {
      out.push({ id: "ip_link", severity: "high", weight: 20, title: "Link points to a raw IP address", detail: l.href });
    }
    if (SHORTENERS.has(registrableDomain(l.host)) || SHORTENERS.has(l.host)) {
      out.push({ id: "shortened_link", severity: "medium", weight: 10, title: "Shortened link hides the destination", detail: l.href });
    }
    if (l.href.toLowerCase().startsWith("http://")) {
      out.push({ id: "insecure_link", severity: "low", weight: 5, title: "Unencrypted http:// link", detail: l.href });
    }
    if (l.text) {
      const shown = l.text.match(/(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})/i)?.[1]?.toLowerCase();
      if (shown && registrableDomain(shown) !== registrableDomain(l.host)) {
        out.push({ id: "link_text_mismatch", severity: "high", weight: 25, title: "Link text and destination differ", detail: `Shows ${shown} but opens ${l.host}.` });
      }
    }
  }
  return dedupe(out);
};

// ---------------------------------------------------------------- attachments
const RISKY_EXT = /\.(exe|scr|js|jse|vbs|vbe|wsf|hta|lnk|iso|img|vhd|html?|svg|docm|xlsm|pptm|one|msi|bat|cmd|ps1)$/i;

const attachments: Rule = ({ msg }) => {
  const risky = attachmentNames(msg).filter((n) => RISKY_EXT.test(n) || /\.\w+\.(exe|scr|js|html?)$/i.test(n));
  if (!risky.length) return null;
  const disguised = risky.some((n) => /\.(pdf|docx?|xlsx?|jpe?g|png)\.\w+$/i.test(n));
  return {
    id: "risky_attachment", severity: "high", weight: disguised ? 40 : 25,
    title: disguised ? "Attachment disguised with a double extension" : "Risky attachment type",
    detail: `Attachment${risky.length > 1 ? "s" : ""}: ${risky.join(", ")}`,
  };
};

// ---------------------------------------------------------------- language
const URGENCY = [
  "urgent", "immediately", "within 24 hours", "within 48 hours", "account will be suspended",
  "account suspended", "final notice", "action required", "unusual sign-in", "unusual activity",
  "password expires", "password will expire", "verify your account", "confirm your identity",
  "payment overdue", "avoid disruption", "last warning",
];
const CREDENTIAL = ["password", "sign in", "log in", "login", "verify your", "confirm your details", "mfa code", "one-time code"];
const PAYMENT_CHANGE = [
  "change of bank details", "new bank details", "updated bank details", "new account details",
  "sort code", "iban", "remittance", "wire transfer", "gift card", "change our payment",
];

function hits(text: string, phrases: string[]): string[] {
  return phrases.filter((p) => text.includes(p));
}

const language: Rule = ({ text, links }) => {
  const out: Signal[] = [];
  const u = hits(text, URGENCY);
  if (u.length) {
    out.push({ id: "urgency_language", severity: u.length >= 2 ? "medium" : "low", weight: Math.min(15, 5 * u.length), title: "Pressure or urgency language", detail: `Phrases: ${u.slice(0, 4).join(", ")}` });
  }
  const c = hits(text, CREDENTIAL);
  if (c.length && links.length) {
    out.push({ id: "credential_request", severity: "medium", weight: 15, title: "Asks you to sign in via a link", detail: `Mentions ${c.slice(0, 3).join(", ")} and contains ${links.length} link${links.length > 1 ? "s" : ""}.` });
  }
  const p = hits(text, PAYMENT_CHANGE);
  if (p.length) {
    out.push({ id: "payment_change", severity: "high", weight: 20, title: "Payment or bank-detail change request", detail: `Phrases: ${p.slice(0, 4).join(", ")}. Verify by phone using a known number.` });
  }
  return out;
};

function dedupe(signals: Signal[]): Signal[] {
  const seen = new Set<string>();
  return signals.filter((s) => {
    const key = s.id + "|" + s.detail;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const RULES: Rule[] = [
  authResults, replyToMismatch, returnPathMismatch, displayNameSpoof, freemailExecutive,
  lookalikeDomains, linkRules, attachments, language,
];
