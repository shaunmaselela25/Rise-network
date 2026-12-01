# Changelog

All notable changes are recorded here. Format based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added — Phase 5 (administration)

- Staff dashboard with aggregate counts (review queue, reports, rechecks, closing soon,
  members, content) — `/staff/dashboard`.
- Users and roles for administrators: search accounts, grant or revoke moderator and
  administrator roles with confirmation; own roles cannot be changed — `/staff/users`.
- Audit log viewer for administrators with record-type filter and readable summaries —
  `/staff/audit`.
- Daily automatic archiving of listings closed for more than 14 days (pg_cron), recorded in
  review history.
- Migration 6; 16 new database tests; admin integration journey.

## [0.1.0] — 2026-12-01 — first production deployment

### Added

- Production infrastructure: Supabase project `rise-network` (eu-west-2) with all migrations;
  Vercel project with Git deployments of `main`; https://rise-network-mu.vercel.app.
- `vercel.json` with SPA routing, asset caching and security headers (CSP, HSTS, framing,
  nosniff, referrer and permissions policies).
- Production auth configuration via `remotes.production` in `supabase/config.jsonc`.
- Production smoke test suite (`npm run test:e2e:production`).

### Fixed

- Stale auth updates could restore a signed-out session in the UI (race between auth events);
  found by production smoke tests.
- Account deletion no longer re-requests the deleted profile.

### Security

- `cross-spawn` updated to 7.1.2 (GHSA-ghv9-86vm-4v8m, critical, dev dependency).

### Added — Phase 4 (learning and careers)

- Learning directory with title search (wildcards matched literally) and category, level,
  format and cost filters; factual cost labels; no-accreditation notice.
- Career guides grouped by topic, with plain-text guide pages.
- Staff hub (`/staff`) and content management for learning resources and career guides:
  create, edit, publish, archive; slug suggestions; duplicate-slug message.
- Resource integration e2e journey with axe scans.

### Fixed

- Category dropdowns lost their selected value when options loaded after the form
  (editing submissions and learning resources could not be saved; directory filters did not
  show the selected category). Found by the Phase 4 integration test; regression tests added.
- Mobile menu now closes as soon as a link is chosen (lazily loaded pages update the URL
  only after loading).

### Changed

- Shared error handling and loading/error components moved to `lib/` and `components/`.
- Header "Moderation" link replaced by "Staff" hub link.

### Added — Phase 3 (opportunities)

- Opportunity directory: full-text search, filters (type, field, province, qualification,
  closing window, include closed), sorting, pagination, shareable URLs.
- Opportunity detail: verification explanation, source and last-checked date, closed banner,
  https-only apply link, save and report.
- Submissions: submit, save draft, edit, resubmit, delete draft, review history and notes.
- Moderation: review queue, publish/request changes/reject/unpublish/archive, verification
  updates, freshness flag (D-06), reports queue.
- Saved opportunities with progress tracking.
- Migrations 4 (slug default) and 5 (service_role privileges).
- axe-core accessibility scans; lifecycle integration e2e; bundle secret check.

### Added

- Phase 2: Supabase local stack configuration (hardened auth settings, explicit API grants,
  unused services disabled, ports 55320–55329).
- Database migrations: profiles, roles, consent records, append-only audit log;
  opportunities with moderation workflow, saved opportunities, reports, public read model;
  learning and career resources; account deletion. RLS on every table.
- 70 pgTAP database tests; database CI job; integration e2e for the account journey.
- Accounts UI: register (18+, consent), sign in/out, password reset, profile, delete account.
- Product-owner decisions D-01..D-06 and D-10 recorded as approved.

### Changed

- Privacy notice draft now describes account data actually collected.
- Auth and account pages and the Supabase client are code-split from the initial bundle.

- Phase 0 documentation: product requirements catalogue, assumptions register, open
  decisions, architecture, proposed data model, roadmap, ADR-0001 to ADR-0005.
- Phase 1 foundation: Vite + React + TypeScript (strict), ESLint, Prettier, Vitest,
  Testing Library, Playwright.
- Accessible, responsive application shell with interim design tokens.
- Public pages: Home, About, Contact, draft Privacy notice, draft Terms of use, 404 and
  error page; honest placeholder pages for Opportunities, Learning and Careers.
- GitHub Actions CI workflow, issue and PR templates, security policy.
- Security, privacy, content governance, testing, deployment and operations documentation.
