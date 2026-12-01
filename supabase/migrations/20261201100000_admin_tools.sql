-- =============================================================================
-- RISE NETWORK — Migration 6: admin tools (Phase 5)
--   * admin_dashboard_stats()  — aggregate counts only (FR-017), staff
--   * admin_list_users()        — account list with roles (FR-016), admins only
--   * daily archiving of listings closed for more than 14 days (KI-016)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Dashboard: aggregates only, no personal data.
-- -----------------------------------------------------------------------------
create function public.admin_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  _today date := private.today_sast();
begin
  if (select auth.uid()) is null or not private.is_staff() then
    raise exception 'Only moderators and administrators can view the dashboard' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'published_active', (select count(*) from public.opportunities
                         where status = 'published' and (closes_at is null or closes_at >= _today)),
    'published_closed', (select count(*) from public.opportunities
                         where status = 'published' and closes_at < _today),
    'closing_14_days', (select count(*) from public.opportunities
                        where status = 'published' and closes_at between _today and _today + 14),
    'pending_review', (select count(*) from public.opportunities where status = 'pending_review'),
    'changes_requested', (select count(*) from public.opportunities where status = 'changes_requested'),
    'needs_recheck', (select count(*) from public.opportunities
                      where status = 'published'
                        and (verification_status = 'needs_recheck'
                             or last_checked_at is null
                             or last_checked_at < now() - interval '30 days')),
    'open_reports', (select count(*) from public.reports where status = 'open'),
    'members', (select count(*) from public.profiles),
    'saved_total', (select count(*) from public.saved_opportunities),
    'learning_published', (select count(*) from public.learning_resources where status = 'published'),
    'careers_published', (select count(*) from public.career_resources where status = 'published'),
    'by_type', coalesce((
      select jsonb_object_agg(opportunity_type, n)
      from (select opportunity_type, count(*) as n from public.opportunities
            where status = 'published' and (closes_at is null or closes_at >= _today)
            group by opportunity_type) t
    ), '{}'::jsonb),
    'generated_at', now()
  );
end;
$$;

revoke execute on function public.admin_dashboard_stats() from public, anon;
grant execute on function public.admin_dashboard_stats() to authenticated;

-- -----------------------------------------------------------------------------
-- User list for role management. Email comes from auth.users, so this runs as
-- security definer and checks the admin role itself.
-- -----------------------------------------------------------------------------
create function public.admin_list_users(search text default null, page_number integer default 1)
returns table (
  id uuid,
  email text,
  display_name text,
  roles public.app_role[],
  email_confirmed boolean,
  created_at timestamptz,
  last_sign_in_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  _pattern text;
begin
  if (select auth.uid()) is null or not private.has_role('admin') then
    raise exception 'Only administrators can list users' using errcode = '42501';
  end if;
  if search is not null and char_length(btrim(search)) > 0 then
    -- Escape LIKE wildcards so the search is literal.
    _pattern := '%' || replace(replace(replace(btrim(left(search, 100)), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  return query
  select
    p.id,
    u.email::text,
    p.display_name,
    coalesce(array_agg(r.role order by r.role) filter (where r.role is not null), '{}'),
    u.email_confirmed_at is not null,
    p.created_at,
    u.last_sign_in_at
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.user_roles r on r.user_id = p.id
  where _pattern is null or u.email ilike _pattern or p.display_name ilike _pattern
  group by p.id, u.email, p.display_name, u.email_confirmed_at, p.created_at, u.last_sign_in_at
  order by p.created_at desc
  limit 50 offset (greatest(coalesce(page_number, 1), 1) - 1) * 50;
end;
$$;

revoke execute on function public.admin_list_users(text, integer) from public, anon;
grant execute on function public.admin_list_users(text, integer) to authenticated;

-- -----------------------------------------------------------------------------
-- Automatic archiving (KI-016). Closed listings stay visible (marked closed) for
-- 14 days for reference, then are archived. Each archive is recorded in
-- opportunity_reviews (reviewer NULL = system) and in the audit log via trigger.
-- -----------------------------------------------------------------------------
create function private.archive_expired_opportunities()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  _count integer;
begin
  with archived as (
    update public.opportunities
       set status = 'archived'
     where status = 'published'
       and closes_at < private.today_sast() - 14
    returning id, verification_status
  ), logged as (
    insert into public.opportunity_reviews
      (opportunity_id, reviewer_id, action, from_status, to_status, verification_status, note)
    select id, null, 'archive', 'published', 'archived', verification_status,
           'Automatically archived 14 days after the closing date'
    from archived
    returning 1
  )
  select count(*) into _count from logged;
  return _count;
end;
$$;

revoke execute on function private.archive_expired_opportunities() from public, anon, authenticated;

create extension if not exists pg_cron with schema pg_catalog;

-- 00:15 UTC = 02:15 South African time.
select cron.schedule(
  'archive-expired-opportunities',
  '15 0 * * *',
  $$select private.archive_expired_opportunities()$$
);
