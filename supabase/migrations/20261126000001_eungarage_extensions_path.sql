-- EUNGARAGE 2.0 — reach pgcrypto where Supabase keeps it (11-26).
--
-- On Supabase, pgcrypto is installed in the `extensions` schema. The site's
-- SECURITY DEFINER functions pin `search_path = public` (so nobody can slip a
-- look-alike function in front of them), which also hides `digest()` and
-- `gen_random_bytes()` from them: visitor hashing, the guestbook owner check,
-- the visit counter and the stars' codes all failed with 42883 "function
-- digest does not exist" on the real server, while the local stand-in (where
-- pgcrypto sat in `public`) passed.
--
-- Fix, without touching the two migrations before it: every function in
-- `public` that calls a pgcrypto function gets `search_path = public,
-- extensions`. `extensions` is owned by Supabase's admin role and is not
-- writable by anon or authenticated, so the pin is just as safe. Idempotent.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosrc ~ '(digest|gen_random_bytes|hmac|crypt|gen_salt)\s*\('
  loop
    execute format('alter function %s set search_path = public, extensions', f.sig);
  end loop;
end $$;
