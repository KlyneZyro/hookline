# Working on Hookline

Guide for anyone (human, Claude Code or Codex) changing this repo.

## Commands

- `npm run dev`: app on :3000 (needs `npx supabase start` and `.env.local`)
- `npm run check`: lint + typecheck + unit tests. Run before every commit.
- `npm run db:reset && npm run test:db`: rebuild the local DB and run the RLS tests
- `npm run test:e2e`: Playwright against a production build (reset the DB first)
- `npm run db:types`: regenerate `src/lib/supabase/database.types.ts` after any schema change

## Rules

- **Security lives in the database.** Every new table gets RLS enabled, explicit grants, and pgTAP tests
  in `supabase/tests/` for each role (anon, reporter, analyst, admin) and for a second tenant.
- Never use the service-role key in the app. If something seems to need it, write a narrow
  `SECURITY DEFINER` function with `set search_path = ''` and a role check instead.
- Never edit an applied migration; add a new one.
- Validate every server action input with zod. Treat `FormData` and search params as hostile.
- Never render email HTML. Raw messages are displayed as text only.
- `src/lib/analysis` must stay pure (no I/O) so it runs in the browser preview and in tests.
  New rules need a fixture in `tests/fixtures/` and a test.
- Keep `riskLevel()` thresholds in sync with the `reports.risk_level` generated column.
- Pages read cookies, so dynamic content must sit inside `<Suspense>` (Cache Components is on).
- Update `docs/SECURITY.md` when the access model changes, and `README.md` when commands change.

## Layout

See the "Project layout" section of README.md.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
