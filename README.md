# Hookline

Phishing report triage for small security teams. Staff paste a suspicious email,
Hookline scores it with explainable signals, and analysts work a ranked queue
with every change audited. Each organisation's data is isolated by Postgres
row-level security, not by application code.

Built with **Next.js 16 (App Router, Server Actions)**, **Supabase** (Auth + Postgres + RLS),
**TypeScript**, **Tailwind CSS 4**, **Vitest**, **pgTAP** and **Playwright**. Deploys to **Vercel**.

**Live demo:** https://hookline-demo.vercel.app (one-click demo logins on the sign-in page)

> Portfolio project. Organisation names, people and emails in the seed data are fictional.

![Queue](docs/screenshots/queue.png)

| Report with live preview | Analyst detail view |
| --- | --- |
| ![Report form](docs/screenshots/report-form.png) | ![Detail](docs/screenshots/report-detail.png) |

## What it does

| Role | Can |
| --- | --- |
| Reporter | Paste a raw email (headers + body), see a live risk preview, submit, track their own reports |
| Analyst | Everything above, plus see the whole org queue, filter, triage (status + note), read the audit trail |
| Admin | Everything above, plus add people and change roles |

**Analysis** (`src/lib/analysis`) is a pure TypeScript rules engine with no network calls:

- SPF / DKIM / DMARC results from `Authentication-Results`
- Reply-To and Return-Path domain mismatches, including Reply-To lookalikes of the sender's own domain
- Display-name spoofing (`"it-support@yourco.co.uk" <x@evil.com>`) and executive names on free-mail accounts
- Lookalike and punycode domains against a protected list (`micros0ft`, `rnicrosoft`, `paypa1`, brand-stuffed domains)
- Links whose text shows one domain but open another, raw-IP links, URL shorteners, plain `http://`
- Risky and double-extension attachments (`invoice.pdf.html`)
- Urgency, credential-harvest and payment-change language (BEC / invoice redirection)

Each rule adds a weighted, human-readable signal; the score is capped at 100
(`low` < 40 ≤ `medium` < 70 ≤ `high`). The detail page re-scores the stored
message and warns if the stored score no longer matches.

## Run it locally

Requirements: Node 22+, Docker (for the local Supabase stack).

```bash
npm install
npx supabase start                 # Postgres, Auth, API; applies migrations + seed
cp .env.example .env.local         # then paste the publishable key from `npx supabase status`
npm run dev                        # http://localhost:3000
```

Demo accounts (local seed only, password `hookline-demo-123`):
`staff@northgate.test` (reporter), `analyst@northgate.test`, `admin@northgate.test`,
and `admin@harbourlaw.test` in a second organisation to show tenant isolation.

## Tests

| Command | What it covers |
| --- | --- |
| `npm test` | Vitest: email parser, every analysis rule, redirect and filter sanitising (31 tests) |
| `npm run test:db` | pgTAP: RLS and privilege matrix across 3 roles and 2 tenants, audit trigger, rate limit (36 tests) |
| `npm run test:e2e` | Playwright against a production build: sign-in, submit, triage, isolation, headers (8 tests) |
| `npm run check` | Lint + typecheck + unit tests |

E2E tests expect fresh seed data: run `npm run db:reset` before re-running them locally.

CI (`.github/workflows/ci.yml`) runs all of the above on every push and pull request, plus a
check that `database.types.ts` matches the migrated schema.

## Deploying (Vercel + Supabase)

1. Create a Supabase project. Link and push the schema: `npx supabase link --project-ref <ref> && npx supabase db push`.
   **Only run `seed.sql` against a throwaway demo project** (it creates users with a published password).
   The live demo above is a dedicated demo project seeded this way.
2. In Supabase Auth settings, set the Site URL to your Vercel domain and keep email confirmation on.
3. Import the repo in Vercel and set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   and optionally `HOOKLINE_PROTECTED_DOMAINS`. Leave `NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS` unset.
4. Schema changes ship as new files in `supabase/migrations/` through a pull request; see `docs/RUNBOOK.md`.

No service-role key is used by the app, so a leaked server environment can't bypass RLS.

## Project layout

```
src/
  app/                  routes (landing, login, /app queue, report, reports/[id], team, onboarding)
  lib/analysis/         parser + rules engine (pure, unit tested)
  lib/supabase/         server client, session-refresh proxy, generated DB types
  lib/session.ts        current user, memberships, selected org
supabase/
  migrations/           schema, grants, RLS policies, triggers, RPCs
  tests/                pgTAP tests
  seed.sql              local demo data
e2e/                    Playwright specs
tests/                  Vitest specs + .eml fixtures
docs/                   SECURITY.md (threat model), RUNBOOK.md (operations)
```

## Docs

- [docs/SECURITY.md](docs/SECURITY.md): threat model, access matrix, known limitations
- [docs/RUNBOOK.md](docs/RUNBOOK.md): migrations, releases, rollbacks, responding to alerts
- [AGENTS.md](AGENTS.md): conventions for working on this repo with Claude Code or Codex

## License

MIT
