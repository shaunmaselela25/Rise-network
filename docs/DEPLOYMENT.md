# RISE NETWORK — Deployment

> **Status:** Deployed to production on Vercel + Supabase on 2026-12-01 (D-07 and D-08
> decided by the product owner that day). Last updated: 2026-12-01.

## 1. Environments

| Environment | Frontend                                   | Supabase                                                                       | Backend configured?                                    |
| ----------- | ------------------------------------------ | ------------------------------------------------------------------------------ | ------------------------------------------------------ |
| Local       | `npm run dev` (Vite, :5173)                | CLI stack in Docker, ports 55320–55329                                         | Yes, via `.env.local`                                  |
| CI          | Built per job on GitHub Actions            | Throwaway CLI stack per run                                                    | Yes (integration job)                                  |
| Preview     | Vercel preview deployment per branch/PR    | **None** — previews show "not available" states                                | No (intentional: previews never touch production data) |
| Production  | Vercel, https://rise-network-mu.vercel.app | Project `rise-network` (`xwghedaqybwlocapsjpx`), eu-west-2 (London), free plan | Yes                                                    |

There is no separate staging Supabase project yet (free-plan limit; see KNOWN_ISSUES KI-019).

## 2. Environment variable inventory

| Name                                                           | Purpose                                      | Required                                             | Source                                            | Environments          | Sensitive             | In browser |
| -------------------------------------------------------------- | -------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------- | --------------------- | --------------------- | ---------- |
| `VITE_SUPABASE_URL`                                            | Supabase API URL                             | Yes (else accounts/directories show "not available") | Supabase dashboard → Settings → API               | Local, CI, Production | No                    | Yes        |
| `VITE_SUPABASE_ANON_KEY`                                       | Public anon key; access enforced by RLS      | Yes (as above)                                       | Supabase dashboard → Settings → API keys (`anon`) | Local, CI, Production | No (public by design) | Yes        |
| `SUPABASE_SERVICE_ROLE_KEY`                                    | Integration-test setup (local/CI stack only) | Tests only                                           | `supabase status` (local)                         | Local, CI             | Yes                   | **Never**  |
| `PROD_SERVICE_ROLE_KEY`                                        | Production smoke test account setup/cleanup  | Optional                                             | Supabase dashboard (production)                   | Operator machine only | **Yes**               | **Never**  |
| `PROD_BASE_URL`, `PROD_SUPABASE_URL`, `PROD_SUPABASE_ANON_KEY` | Production smoke tests                       | Smoke tests only                                     | As above                                          | Operator machine      | No                    | n/a        |
| `MAILPIT_URL`                                                  | Local email catcher for auth e2e             | Tests only                                           | `supabase status`                                 | Local, CI             | No                    | n/a        |
| Database password                                              | Migrations (`supabase db push`)              | Operators only                                       | Supabase dashboard (resettable)                   | Operator machine      | **Yes**               | **Never**  |

Vercel production variables are stored as Vercel Environment Variables (Production scope only).
Only `VITE_`-prefixed variables reach the bundle; the integration suite asserts the service key
is absent from every JavaScript chunk.

## 3. Hosting configuration (`vercel.json`)

- Framework Vite; `npm ci` then `npm run build`; output `dist/`.
- SPA fallback: all paths rewrite to `/index.html` (static files take precedence).
- Hashed assets under `/assets/` are cached for a year (`immutable`).
- Security headers on every response:
  - `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://xwghedaqybwlocapsjpx.supabase.co; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests`
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains`
  - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
    `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera,
    microphone, geolocation, payment, usb disabled), `Cross-Origin-Opener-Policy: same-origin`.
  - `'unsafe-inline'` for styles only (React style attributes; `style-src-attr` is not
    supported by older iOS Safari). Scripts are restricted to `'self'`.
- **If the Supabase project changes, update `connect-src` in `vercel.json`.**

## 4. Supabase production configuration

- Migrations applied with `supabase db push --remote` (all 5 on 2026-12-01; `supabase migration
list --remote` matches local). No seed data in production.
- Auth settings managed in `supabase/config.jsonc`; the `remotes.production` block overrides
  production values (site URL, redirect URL) and keeps the hosted project's stronger defaults.
  Apply with `supabase config diff` (review) then `supabase config push`.
- Enforced in production (verified by smoke tests): email confirmation, minimum password length
  10 with letters and digits, secure password change.
- **Email:** the project uses Supabase's built-in email service, which only delivers to members of
  the Supabase organisation. Public sign-up cannot complete until a custom SMTP provider is
  configured (Dashboard → Authentication → SMTP). See KNOWN_ISSUES KI-018.

## 5. Deployment procedure

1. Open a PR; CI must be green (quality, e2e, database + integration). Vercel builds a preview.
2. Product-owner approval, then merge to `main`.
3. If the PR adds migrations: `supabase db push --remote --dry-run`, review, then
   `supabase db push --remote` **before** the frontend that depends on them goes live
   (or ensure the change is backward compatible).
4. If auth config changed: `supabase config diff`, then `supabase config push`.
5. Vercel deploys `main` to production automatically (Git integration). Confirm the deployment
   is **Ready**: `vercel ls rise-network --environment production`.
6. Run production smoke tests (§8) and record results in `docs/TESTING.md`.

## 6. Database migrations

- `supabase/migrations/` is the only way the schema changes.
- A migration is **immutable once applied to production**; fix mistakes with a new migration.
- Destructive migrations must document their rollback in the PR and require a fresh backup.
- **Rollback:** forward-fix migration; for data loss, restore from backup (§7).

## 7. Backups and recovery

- Free plan: no point-in-time recovery; check Dashboard → Database → Backups for what the plan
  provides. Restorable daily backups and PITR require a paid plan (product-owner decision).
- Interim procedure for a manual logical backup before risky changes:
  `supabase db dump --remote -f backup-schema.sql` and
  `supabase db dump --remote --data-only -f backup-data.sql` (store securely; contains
  personal data; never commit).
- Frontend rollback: in Vercel, promote the previous production deployment
  (`vercel rollback` or Dashboard → Deployments → Promote).

## 8. Production smoke tests

```powershell
# Public values; the service key is optional and enables the signed-in journey.
$env:PROD_BASE_URL='https://rise-network-mu.vercel.app'
$env:PROD_SUPABASE_URL='https://xwghedaqybwlocapsjpx.supabase.co'
$env:PROD_SUPABASE_ANON_KEY='<anon key from the dashboard>'
$env:PROD_SERVICE_ROLE_KEY='<service key — never commit or share>'
npm run test:e2e:production
```

The suite checks every public page loads without console errors (catches CSP violations),
directories reach the database, anonymous API access is limited to public data, the password
policy is enforced, and a full member journey (sign in, profile edit, draft submission, account
deletion). The test account is created via the Auth admin API and removed afterwards; one
`delete_account` audit entry with a non-identifying ID remains by design.

## 9. First administrator in production

There is no self-service path to the admin role. Once:

1. Register on the production site with an email address that is a member of the Supabase
   organisation (only those receive confirmation emails until SMTP is configured — KI-018),
   and confirm it.
2. In Supabase Dashboard → SQL Editor (runs as `postgres`):
   `insert into public.user_roles (user_id, role) select id, 'admin' from auth.users where email = '<your email>';`
3. Sign out and in again. Further roles are managed at `/staff/users`.

## 10. Custom domain

None configured. To add one: Vercel → Project → Settings → Domains, then update the Supabase
site URL/redirect URLs (`remotes.production` in `supabase/config.jsonc`) and push.
