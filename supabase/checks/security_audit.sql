-- EUNGARAGE 2.0 — security audit (read-only).
--
-- Run it in the Supabase SQL Editor of the REAL project after the two
-- migrations and after the admin account is set up (docs/SUPABASE_SETUP.md
-- step 5). It changes nothing. Every row must say ok = true; any false row is
-- a stop: do not connect the site until it is fixed.
--
-- The same file runs in the local schema tests (supabase/test/run.mjs) on an
-- embedded Postgres, so a change to the migrations that breaks a rule here is
-- caught before it ever reaches the real project.
with
pub_tables as (
  select c.oid, c.relname, c.relrowsecurity
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p')
),
pub_fns as (
  select p.oid, p.proname, p.prosecdef, coalesce(array_to_string(p.proconfig, ','), '') as cfg,
         has_function_privilege('anon', p.oid, 'execute') as anon_x,
         has_function_privilege('authenticated', p.oid, 'execute') as auth_x
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
),
-- What a visitor may call: exactly this list (docs/SUPABASE_SETUP.md §4).
public_ok(name) as (values
  ('guestbook_list'), ('guestbook_submit'), ('guestbook_report'), ('guestbook_mine'), ('guestbook_delete_request'),
  ('visit_counts'), ('visit_hit'), ('stars_list'), ('star_find'), ('star_report'),
  ('posts_list'), ('status_current'), ('game_overrides_list'), ('character_lines_list'), ('clean_text')
),
checks(n, check_name, ok, detail) as (
  select 1, 'every public table has row level security on',
         bool_and(relrowsecurity),
         coalesce(string_agg(relname, ', ') filter (where not relrowsecurity), 'all on')
  from pub_tables
  union all
  select 2, 'no RLS policy opens a table (the site only uses RPC functions)',
         count(*) = 0, coalesce(string_agg(tablename || ':' || policyname, ', '), 'none')
  from pg_policies where schemaname = 'public'
  union all
  select 3, 'anon has no direct privilege on any public table',
         not bool_or(has_table_privilege('anon', oid, 'select') or has_table_privilege('anon', oid, 'insert')
                  or has_table_privilege('anon', oid, 'update') or has_table_privilege('anon', oid, 'delete')),
         coalesce(string_agg(relname, ', ') filter (where has_table_privilege('anon', oid, 'select')
                  or has_table_privilege('anon', oid, 'insert') or has_table_privilege('anon', oid, 'update')
                  or has_table_privilege('anon', oid, 'delete')), 'none')
  from pub_tables
  union all
  select 4, 'a signed-in user has no direct privilege on any public table',
         not bool_or(has_table_privilege('authenticated', oid, 'select') or has_table_privilege('authenticated', oid, 'insert')
                  or has_table_privilege('authenticated', oid, 'update') or has_table_privilege('authenticated', oid, 'delete')),
         coalesce(string_agg(relname, ', ') filter (where has_table_privilege('authenticated', oid, 'select')
                  or has_table_privilege('authenticated', oid, 'insert') or has_table_privilege('authenticated', oid, 'update')
                  or has_table_privilege('authenticated', oid, 'delete')), 'none')
  from pub_tables
  union all
  select 5, 'anon can execute exactly the 15 visitor functions',
         (select count(distinct proname) from pub_fns where anon_x) = 15
           and not exists (select 1 from pub_fns where anon_x and proname not in (select name from public_ok))
           and not exists (select 1 from public_ok where name not in (select proname from pub_fns where anon_x)),
         'extra: ' || coalesce((select string_agg(distinct proname, ', ') from pub_fns where anon_x and proname not in (select name from public_ok)), 'none')
           || ' · missing: ' || coalesce((select string_agg(name, ', ') from public_ok where name not in (select proname from pub_fns where anon_x)), 'none')
  union all
  select 6, 'every admin_* function exists for signed-in users and is not open to anon',
         (select count(*) from pub_fns where proname like 'admin\_%') >= 30
           and not exists (select 1 from pub_fns where proname like 'admin\_%' and anon_x),
         (select count(*) from pub_fns where proname like 'admin\_%')::text || ' admin functions'
  union all
  select 7, 'every SECURITY DEFINER function pins its search_path',
         not exists (select 1 from pub_fns where prosecdef and cfg not like '%search_path=%'),
         coalesce((select string_agg(proname, ', ') from pub_fns where prosecdef and cfg not like '%search_path=%'), 'all pinned')
  union all
  select 8, 'the visitor hash salt exists (64 hex chars) and is not readable by the site',
         (select length(value) = 64 from public.site_settings where key = 'hash_salt')
           and not has_table_privilege('anon', 'public.site_settings', 'select'),
         'salt present: ' || exists (select 1 from public.site_settings where key = 'hash_salt')::text
  union all
  select 9, 'guestbook moderation is on (new notes wait for the admin)',
         coalesce((select value from public.site_settings where key = 'guestbook_moderation'), 'on') <> 'off',
         coalesce((select value from public.site_settings where key = 'guestbook_moderation'), 'on (default)')
  union all
  select 10, 'paid stars are closed: support_verify() is the stub that always refuses',
         public.support_verify('audit-check') is false
           and not has_function_privilege('anon', 'public.support_verify(text)', 'execute'),
         'support_verify(''audit-check'') = ' || coalesce(public.support_verify('audit-check')::text, 'null')
  union all
  select 11, 'at least one admin is set up (step 5)',
         (select count(*) from public.admins) >= 1,
         (select count(*) from public.admins)::text || ' admin(s)'
  union all
  select 12, 'every admin is a real auth user',
         not exists (select 1 from public.admins a where not exists (select 1 from auth.users u where u.id = a.user_id)),
         coalesce((select string_agg(a.user_id::text, ', ') from public.admins a
                   where not exists (select 1 from auth.users u where u.id = a.user_id)), 'all found')
)
select n, check_name, ok, detail from checks order by n;
