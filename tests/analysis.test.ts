import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { analyzeEmail, riskLevel } from "@/lib/analysis";
import { parseAddress, parseMessage, registrableDomain, extractLinks } from "@/lib/analysis/parse";
import { levenshtein, lookalikeOf } from "@/lib/analysis/signals";

const fixture = (name: string) => readFileSync(join(__dirname, "fixtures", name), "utf8");
const ids = (raw: string) => analyzeEmail(raw).signals.map((s) => s.id);

describe("parseMessage", () => {
  it("unfolds continuation lines and lower-cases header names", () => {
    const msg = parseMessage("Subject: hello\n world\nX-Test: 1\n\nbody");
    expect(msg.headers.get("subject")).toEqual(["hello world"]);
    expect(msg.body).toBe("body");
  });

  it("treats input without headers as body only", () => {
    const msg = parseMessage("Dear customer, click here");
    expect(msg.hasHeaders).toBe(false);
    expect(msg.body).toContain("click here");
  });

  it("handles CRLF line endings", () => {
    const msg = parseMessage("From: a@b.com\r\nSubject: x\r\n\r\nhi");
    expect(msg.headers.get("from")).toEqual(["a@b.com"]);
    expect(msg.body).toBe("hi");
  });
});

describe("helpers", () => {
  it("parses display-name addresses", () => {
    expect(parseAddress('"Jo Bloggs" <Jo@Example.CO.UK>')).toEqual({ name: "Jo Bloggs", address: "jo@example.co.uk", domain: "example.co.uk" });
    expect(parseAddress("plain@x.com")?.domain).toBe("x.com");
    expect(parseAddress("no address")).toBeNull();
  });

  it("finds the registrable domain for UK second-level suffixes", () => {
    expect(registrableDomain("mail.harrowfield-legal.co.uk")).toBe("harrowfield-legal.co.uk");
    expect(registrableDomain("a.b.example.com")).toBe("example.com");
  });

  it("extracts anchors and bare links without duplicates", () => {
    const links = extractLinks('<a href="https://x.com/a">x</a> and https://x.com/a and https://y.com/b.');
    expect(links.map((l) => l.href)).toEqual(["https://x.com/a", "https://y.com/b"]);
  });

  it("computes edit distance", () => {
    expect(levenshtein("kitten", "sitting")).toBe(3);
    expect(levenshtein("same", "same")).toBe(0);
  });

  it("detects lookalike domains but not the genuine ones", () => {
    const protectedDomains = ["microsoft.com", "paypal.com"];
    expect(lookalikeOf("micros0ft-security.com", protectedDomains)).toBe("microsoft.com");
    expect(lookalikeOf("rnicrosoft.com", protectedDomains)).toBe("microsoft.com");
    expect(lookalikeOf("paypa1.com", protectedDomains)).toBe("paypal.com");
    expect(lookalikeOf("login.microsoft.com", protectedDomains)).toBeNull();
    expect(lookalikeOf("example.org", protectedDomains)).toBeNull();
  });

  it("keeps risk thresholds in sync with the database column", () => {
    expect([riskLevel(0), riskLevel(39), riskLevel(40), riskLevel(69), riskLevel(70), riskLevel(100)])
      .toEqual(["low", "low", "medium", "medium", "high", "high"]);
  });
});

describe("analyzeEmail", () => {
  it("flags business email compromise (bank detail change)", () => {
    const result = analyzeEmail(fixture("bec-bank-change.eml"));
    expect(result.subject).toMatch(/updated bank details/);
    expect(result.sender).toBe("sarah.okafor@harrowfield-legal.co.uk");
    expect(result.signals.map((s) => s.id)).toEqual(
      expect.arrayContaining(["dmarc_fail", "spf_softfail", "reply_to_lookalike", "payment_change", "urgency_language"]),
    );
    expect(result.level).toBe("high");
  });

  it("flags a credential phish with spoofed links", () => {
    const found = ids(fixture("credential-phish.eml"));
    expect(found).toEqual(expect.arrayContaining([
      "spf_fail", "dkim_fail", "dmarc_fail", "display_name_spoof", "lookalike_domain",
      "ip_link", "link_text_mismatch", "shortened_link", "credential_request",
    ]));
    expect(analyzeEmail(fixture("credential-phish.eml")).score).toBe(100);
  });

  it("separates an unrelated Reply-To from a lookalike one", () => {
    const base = 'From: Jo <jo@acme-supplies.co.uk>\nSubject: hi\n';
    expect(ids(base + "Reply-To: jo@gmail.com\n\nhello")).toContain("reply_to_mismatch");
    expect(ids(base + "Reply-To: jo@acme-suppiles.co.uk\n\nhello")).toContain("reply_to_lookalike");
    expect(ids(base + "Reply-To: billing@mail.acme-supplies.co.uk\n\nhello")).not.toContain("reply_to_mismatch");
  });

  it("flags double-extension HTML attachments", () => {
    const result = analyzeEmail(fixture("attachment-lure.eml"));
    expect(result.signals.find((s) => s.id === "risky_attachment")?.detail).toContain("INV-20931.pdf.html");
  });

  it("flags CEO gift-card fraud from a personal mailbox even when it authenticates", () => {
    const result = analyzeEmail(fixture("gift-card-ceo.eml"));
    expect(result.signals.map((s) => s.id)).toEqual(expect.arrayContaining(["freemail_executive", "payment_change"]));
    expect(result.level).toBe("medium");
  });

  it("keeps a clean, authenticated newsletter low", () => {
    const result = analyzeEmail(fixture("legit-newsletter.eml"));
    expect(result.level).toBe("low");
    expect(result.score).toBeLessThan(20);
  });

  it("never throws on junk input and caps the score", () => {
    for (const junk of ["", ":", "\n\n\n", "<a href='", "From: <>\n\n".repeat(500)]) {
      const r = analyzeEmail(junk);
      expect(r.score).toBeGreaterThanOrEqual(0);
      expect(r.score).toBeLessThanOrEqual(100);
    }
  });

  it("honours custom protected domains", () => {
    const raw = "From: Accounts <billing@examp1e-ltd.co.uk>\nSubject: hi\n\nhello";
    const r = analyzeEmail(raw, { protectedDomains: ["example-ltd.co.uk"] });
    expect(r.signals.map((s) => s.id)).toContain("lookalike_domain");
  });
});
