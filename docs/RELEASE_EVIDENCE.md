# RISE NETWORK — Production Release Evidence

> Release 0.1.0 — first production deployment, 2026-12-01. Facts only; every result below was
> produced by an executed command. No secrets appear in this document.

## 1. Release identification

| Item             | Value                                                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------------------------------- |
| Repository       | https://github.com/shaunmaselela25/Rise-network                                                                     |
| Release branch   | `main` (via PR #4 hosting config, PR #5 production fixes)                                                           |
| Production URL   | https://rise-network-mu.vercel.app                                                                                  |
| Vercel project   | `rise-network` (team `shaunmaselela25s-projects`, Hobby plan), Git-connected to `main`                              |
| Supabase project | `rise-network` / `xwghedaqybwlocapsjpx`, eu-west-2 (London), free plan                                              |
| Approvals        | Product owner approved infrastructure creation, London region and launching with email confirmation on (2026-12-01) |

## 2. Infrastructure status

| Component             | Provider                              | Status                                                               |
| --------------------- | ------------------------------------- | -------------------------------------------------------------------- |
| Frontend (static SPA) | Vercel                                | Deployed; production deployment Ready; HTTPS with HSTS               |
| Backend / API         | Supabase PostgREST (no custom server) | Live; RLS on every table                                             |
| Database              | Supabase Postgres 17                  | 5/5 migrations applied; local and remote history match; no seed data |
| Authentication        | Supabase Auth                         | Live; confirmation required; password ≥ 10 with letters and digits   |
| Email                 | Supabase built-in                     | **Restricted** — delivers only to organisation members (KI-018)      |
| File storage          | —                                     | Not used                                                             |
| External integrations | —                                     | None                                                                 |

## 3. Verification performed before and during deployment

| Check                                                       | Result                                                                                       |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `npm run typecheck`, `npm run lint`, `npm run format:check` | Pass                                                                                         |
| `npm test`                                                  | 141 passed, 0 failed, 0 skipped                                                              |
| `npm run test:e2e` (smoke + axe, desktop + mobile)          | 29 passed, 0 failed, 1 skipped (intentional, desktop-only keyboard test)                     |
| `npm run test:db` (pgTAP, fresh local DB)                   | 70 passed                                                                                    |
| `npm run test:e2e:integration` (local stack)                | 4 passed                                                                                     |
| `npm audit --audit-level=high`                              | 0 vulnerabilities (after cross-spawn update)                                                 |
| `npm run build`                                             | Success; initial JS ≈ 107 KB gzip                                                            |
| `supabase db push --remote --dry-run` then apply            | Exactly the 5 migrations; applied without error                                              |
| `supabase config diff` after push                           | No differences                                                                               |
| Production HTTP checks (curl)                               | 200 on `/`; deep links 200; HTTP → HTTPS 308; all security headers present                   |
| Production smoke suite, first run                           | 30/31 passed; the failure exposed an auth-state race (fixed in PR #5 with a regression test) |
| CI on PR #4                                                 | All jobs green; Vercel preview built                                                         |

## 4. Final production verification

| Item                                                   | Value                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Release commit on `main`                               | `de75b5b0cb840560e0e2b57804d764ee05b68865` (merge of PR #5) — https://github.com/shaunmaselela25/Rise-network/commit/de75b5b0cb840560e0e2b57804d764ee05b68865                                                                                                                                                                                                                                                  |
| CI on PR #5                                            | All jobs green (quality, e2e, database + integration); Vercel preview built                                                                                                                                                                                                                                                                                                                                    |
| Vercel deployment                                      | `dpl_AHqNQLRdjSo2NbqcDbD4b1q37FZQ` — Ready, target production, created 2026-12-01T06:55:34Z; Vercel commit status "success" on `de75b5b`                                                                                                                                                                                                                                                                       |
| Production alias                                       | https://rise-network-mu.vercel.app → the deployment above                                                                                                                                                                                                                                                                                                                                                      |
| Production smoke tests (`npm run test:e2e:production`) | **31 passed, 0 failed, 0 skipped — three consecutive runs** (06:56Z, 06:57Z, 06:58Z): 9 public pages without console errors, database-backed directories with axe scan, not-found states, 7 anonymous-access checks (public view readable; profiles, roles, audit log, opportunities, reports, saved items unreadable; no anonymous writes or RPC), password policy, full member journey with account deletion |
| Production data after smoke tests                      | 0 auth users; 0 rows in all content tables; 16 audit entries from smoke runs (draft deletions and account deletions, non-identifying IDs) — retained by design (append-only)                                                                                                                                                                                                                                   |

## 4a. Phase 5 deployment (same day)

| Item                              | Value                                                                                                                                                                                                                                                                                                                |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Release commit on `main`          | `a09803f6f7fb40cb6747ae6dd782dac424fb0fdb` (merge of PR #7) — https://github.com/shaunmaselela25/Rise-network/commit/a09803f6f7fb40cb6747ae6dd782dac424fb0fdb                                                                                                                                                        |
| Database                          | Migration 6 (`20261201100000_admin_tools.sql`) applied with `supabase db push --remote` after a dry run listed only that file; remote history 6/6 matches local; `cron.job` contains `archive-expired-opportunities`; functions `admin_dashboard_stats`, `admin_list_users`, `archive_expired_opportunities` present |
| CI on PR #7                       | All jobs green (incl. pg_cron migration on a fresh stack)                                                                                                                                                                                                                                                            |
| Vercel deployment                 | `dpl_3qHRNTtYzMMbEaBAmzu2FGZpuHSq` — Ready, production, created 2026-12-01T07:24:08Z                                                                                                                                                                                                                                 |
| Production smoke tests            | **32 passed, 0 failed, 0 skipped — three consecutive runs** (07:25Z, 07:26Z, 07:27Z); adds an administration journey (dashboard, grant and revoke moderator via UI, audit entries visible)                                                                                                                           |
| Production data after smoke tests | All smoke-test accounts removed. One real account (registered through the site at 07:05Z, not created by tests) was left untouched. 0 content rows. Audit log holds 28 entries from smoke runs (draft and account deletions, role grant/revoke), retained by design                                                  |
| Dependency audit                  | `npm audit --audit-level=high`: 0 vulnerabilities                                                                                                                                                                                                                                                                    |

## 5. Known limitations and risks at release

See [KNOWN_ISSUES.md](KNOWN_ISSUES.md). Launch blockers for **public** use: KI-018 (email
delivery), KI-021 (free-plan pausing and no PITR), KI-022 (legal drafts, contact channel,
Information Officer). Phase 5 (admin dashboard, user/role management, audit viewer, daily archiving) is deployed.
The first administrator must be created once with SQL (DEPLOYMENT.md §9).
