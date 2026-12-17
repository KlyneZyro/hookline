import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col px-6 py-10">
      <header className="flex items-center justify-between">
        <span className="font-mono text-sm font-medium tracking-tight">hookline_</span>
        <Link href="/login" className="btn btn-ghost">Sign in</Link>
      </header>

      <section className="mt-24 grid gap-12 md:grid-cols-[1.3fr_1fr]">
        <div>
          <p className="label">Phishing report triage</p>
          <h1 className="mt-3 text-4xl font-semibold leading-tight md:text-5xl">
            Staff paste the suspicious email.<br />Your analysts get a ranked queue.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted">
            Hookline checks SPF/DKIM/DMARC results, lookalike domains, disguised links and
            payment-change language, then routes each report to the right people with
            tenant isolation enforced in Postgres.
          </p>
          <div className="mt-8 flex gap-3">
            <Link href="/login" className="btn">Open the demo</Link>
            <a href="https://github.com/KlyneZyro/hookline" className="btn btn-ghost">Source</a>
          </div>
        </div>

        <ol className="space-y-4 self-end border-l border-line pl-6 font-mono text-sm">
          {[
            ["01", "Report", "Paste raw headers + body. Live risk preview as you type."],
            ["02", "Score", "Eight rule groups produce explainable signals, capped at 100."],
            ["03", "Triage", "Analysts set status and notes. Every change is audited."],
            ["04", "Isolate", "Row-level security keeps every organisation's data separate."],
          ].map(([n, title, body]) => (
            <li key={n}>
              <span className="text-signal">{n}</span> <span className="font-medium">{title}</span>
              <p className="mt-1 font-sans text-muted">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="rule mt-auto" />
      <footer className="pt-4 text-xs text-muted">Portfolio demo. Not affiliated with any vendor. No real email is processed.</footer>
    </main>
  );
}
