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

_To be recorded after PR #5 is merged and deployed: deployment ID, commit SHA, production
smoke results (`npm run test:e2e:production`)._

## 5. Known limitations and risks at release

See [KNOWN_ISSUES.md](KNOWN_ISSUES.md). Launch blockers for **public** use: KI-018 (email
delivery), KI-021 (free-plan pausing and no PITR), KI-022 (legal drafts, contact channel,
Information Officer). Phase 5 (admin dashboard, user/role management UI, audit viewer) is not
built; roles can be managed with the `set_user_role` database function.
