# Security model

## Assets and threats

| Asset | Main threats | Controls |
| --- | --- | --- |
| Reported emails (may contain personal data, internal addresses) | Cross-tenant read, reporters reading colleagues' reports | RLS on every table; reporters see only their own rows; analysts only their org |
| Triage decisions and audit trail | Tampering, repudiation | Only `status` and `analyst_note` are updatable (column grants); `triaged_by/at` set by trigger; audit rows written only by `SECURITY DEFINER` triggers, no client INSERT/UPDATE/DELETE |
| Membership / roles | Privilege escalation, lock-out | No direct writes to `memberships`; changes go through `set_member_role()` which checks admin role and refuses to remove the last admin |
| User sessions | Session theft, open redirect | Supabase SSR cookies refreshed in `src/proxy.ts`; server trusts `getClaims()` not `getSession()`; `?next=` limited to same-origin paths |
| Analysts' browsers | Malicious content inside reported emails | Raw messages are rendered as text in a `<pre>`; email HTML is never interpreted or linked |
| Platform | Abuse / flooding | 30 reports per user per hour enforced in a database trigger |

## Access matrix (enforced in Postgres, tested in `supabase/tests/rls.test.sql`)

| | anon | reporter | analyst | admin |
| --- | --- | --- | --- | --- |
| Read own reports | ✗ | ✓ | ✓ | ✓ |
| Read all org reports | ✗ | ✗ | ✓ | ✓ |
| Read other orgs | ✗ | ✗ | ✗ | ✗ |
| Submit report to own org | ✗ | ✓ | ✓ | ✓ |
| Set status on submit / impersonate reporter | ✗ | ✗ | ✗ | ✗ |
| Triage (status, note) | ✗ | ✗ | ✓ | ✓ |
| Change risk score, move org, delete | ✗ | ✗ | ✗ | ✗ |
| Read audit trail | ✗ | ✗ | ✓ | ✓ |
| List members | ✗ | ✗ | ✓ | ✓ |
| Manage members | ✗ | ✗ | ✗ | ✓ |

The app uses only the publishable key. Authorisation checks in server actions exist for clear
error messages; the database is the actual gate, so calling the REST API directly with a user's
token gives the same result.

## Design notes

- Helper functions that policies call (`private.has_org_role`) are `SECURITY DEFINER` with
  `search_path = ''`, live in a schema the API does not expose, and wrap `auth.uid()` in a
  sub-select so Postgres evaluates it once per query.
- Default Supabase table grants are revoked and replaced with the minimum each role needs.
- Search terms are stripped of PostgREST filter syntax before being used in `or=(...)`.
- Login errors are identical for unknown users and wrong passwords.
- Security headers: CSP, `frame-ancestors 'none'`, HSTS, `nosniff`, strict referrer, permissions policy.

## Known limitations / next steps

- **Risk score is client-supplied to the database.** The server action computes it, but a user calling
  the API directly could submit their own score for their own report. Impact is limited to queue
  ordering of that user's report, and the detail page re-scores and flags mismatches. A fix is to
  score in a Supabase Edge Function or a Postgres function and drop the column grant.
- CSP still allows inline scripts (needed by Next.js hydration). Next step: nonce-based CSP via the proxy.
- No MFA enforcement yet; Supabase Auth supports TOTP and the policies could require `aal2` for analysts.
- Retention: no automatic deletion of old reports. A scheduled job should purge raw messages after an
  agreed retention period.
- Rate limiting covers report submission only; auth endpoints rely on Supabase's built-in limits.
