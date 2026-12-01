-- Admin tools (FR-016, FR-017, FR-018, KI-016).
begin;
select plan(16);

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'member@test.local', 'authenticated', 'authenticated',
   '{"display_name":"Member","age_confirmed":true,"terms_version":"0.1","privacy_version":"0.1"}'),
  ('33333333-3333-3333-3333-333333333333', 'mod@test.local', 'authenticated', 'authenticated',
   '{"display_name":"Moderator","age_confirmed":true,"terms_version":"0.1","privacy_version":"0.1"}'),
  ('44444444-4444-4444-4444-444444444444', 'admin@test.local', 'authenticated', 'authenticated',
   '{"display_name":"Admin","age_confirmed":true,"terms_version":"0.1","privacy_version":"0.1"}');
insert into public.user_roles (user_id, role) values
  ('33333333-3333-3333-3333-333333333333', 'moderator'),
  ('44444444-4444-4444-4444-444444444444', 'admin');

-- Fixtures: one active, one recently closed, one closed long ago.
insert into public.opportunities
  (title, summary, description, opportunity_type, category_code, provider_name, source_url,
   application_url, closes_at, status, verification_status, published_at)
values
  ('TEST Active', 'S', 'D', 'bursary', 'general', 'Provider', 'https://p.test/a', 'https://p.test/a/apply',
   private.today_sast() + 5, 'published', 'source_checked', now()),
  ('TEST Recently closed', 'S', 'D', 'bursary', 'general', 'Provider', 'https://p.test/b', 'https://p.test/b/apply',
   private.today_sast() - 3, 'published', 'source_checked', now()),
  ('TEST Long closed', 'S', 'D', 'bursary', 'general', 'Provider', 'https://p.test/c', 'https://p.test/c/apply',
   private.today_sast() - 20, 'published', 'source_checked', now());

-- Dashboard ------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select throws_ok($$ select public.admin_dashboard_stats() $$, '42501', null,
  'members cannot view the dashboard');

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
select ok((public.admin_dashboard_stats() ->> 'published_active')::int >= 1,
  'moderators can view the dashboard; active listings counted');
select ok((public.admin_dashboard_stats() ->> 'published_closed')::int >= 2,
  'closed but still published listings are counted separately');
select ok((public.admin_dashboard_stats() ->> 'closing_14_days')::int >= 1,
  'listings closing within 14 days are counted');
select ok(not (public.admin_dashboard_stats() ? 'emails'),
  'the dashboard contains aggregates only');

-- User list ------------------------------------------------------------------
select throws_ok($$ select * from public.admin_list_users() $$, '42501', null,
  'moderators cannot list users (admin only)');

select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}', true);
select ok((select count(*) from public.admin_list_users()) >= 3, 'admins can list users');
select is(
  (select roles from public.admin_list_users('mod@test') limit 1),
  array['moderator']::public.app_role[],
  'the list shows each user''s roles and supports search');
select is_empty($$ select id from public.admin_list_users('%') where email not like '%\%%' $$,
  'search wildcards are matched literally');

reset role;
set local role anon;
select throws_ok($$ select public.admin_dashboard_stats() $$, '42501', null,
  'anon cannot call the dashboard function');
reset role;

-- Archiving ------------------------------------------------------------------
select ok(private.archive_expired_opportunities() >= 1,
  'archiving runs and archives listings closed more than 14 days ago');
select is((select status::text from public.opportunities where title = 'TEST Long closed'), 'archived',
  'the long-closed listing is archived');
select is((select status::text from public.opportunities where title = 'TEST Recently closed'), 'published',
  'a recently closed listing stays visible (marked closed)');
select is((select status::text from public.opportunities where title = 'TEST Active'), 'published',
  'an active listing is untouched');
select is(
  (select count(*)::int from public.opportunity_reviews r join public.opportunities o on o.id = r.opportunity_id
   where o.title = 'TEST Long closed' and r.action = 'archive' and r.reviewer_id is null),
  1, 'automatic archiving is recorded in the review history');
select isnt_empty(
  $$ select jobid from cron.job where jobname = 'archive-expired-opportunities' $$,
  'the daily archiving job is scheduled');

select * from finish();
rollback;
