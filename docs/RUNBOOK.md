# Runbook

## Making a change

1. Branch from `main`. Keep pull requests small and single-purpose.
2. Schema change? Add a new file with `npx supabase migration new <name>`. Never edit an applied migration.
3. Run `npm run db:reset && npm run test:db` and add pgTAP cases for any new table, policy or RPC.
   A new table without RLS fails the first test.
4. Regenerate types: `npm run db:types`.
5. `npm run check` and `npm run test:e2e` locally; CI runs the same.
6. Open a PR. Vercel builds a preview; check it against a staging Supabase project, not production.

## Releasing

- Merge to `main` → Vercel deploys. Apply migrations to production with `npx supabase db push`
  **before** merging if the new code depends on them, and make migrations backwards compatible
  (add columns first, remove old ones in a later release).

## Rolling back

- App: promote the previous deployment in Vercel (instant).
- Database: write a forward migration that reverses the change. Restore from a backup only for data loss.

## Responding to an alert

1. **Contain**: if credentials or a key may be exposed, rotate it in Supabase (API keys / JWT signing key)
   and Vercel env vars, then redeploy.
2. **Scope**: use the Supabase logs (API, Auth, Postgres) and `report_events` to see who accessed or changed what.
3. **Fix** through a PR with a test that reproduces the issue.
4. **Record** what happened, impact, and follow-ups in the incident log. If personal data may have been
   exposed, escalate to the data controller straight away so they can decide on notification.

## Useful commands

```bash
npx supabase status              # local URLs and keys
npx supabase db diff -f <name>   # generate a migration from changes made in Studio
npx supabase db lint             # check functions for errors
npx supabase migration list      # compare local vs. linked project
```
