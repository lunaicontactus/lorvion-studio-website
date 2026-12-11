// Shared by the schema tests (supabase/test/run.mjs) and the local stand-in
// server (supabase/local/server.mjs): the pieces of Supabase the schema relies
// on, and the migrations, applied the way a Supabase project applies them.
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

export const MIGRATIONS = join(dirname(fileURLToPath(import.meta.url)), '../migrations')

// Supabase's roles and auth.uid(), shimmed the way Supabase defines them,
// and its default privileges: in a Supabase project every new table and
// function in `public` is granted to anon and authenticated unless a
// migration takes it back. Re-runnable (the local server keeps its data).
export const SHIMS = `
  do $$ begin
    if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if;
    if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
    if not exists (select from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
  end $$;
  -- As on Supabase: pgcrypto lives in the \`extensions\` schema, and the
  -- postgres role's search_path reaches it ("$user", public, extensions).
  -- Functions pinned to search_path = public do NOT see it — the 11-26 bug
  -- this shim now reproduces (digest() not found on the real server).
  create schema if not exists extensions;
  create extension if not exists pgcrypto with schema extensions;
  set search_path = "$user", public, extensions;
  create schema if not exists auth;
  create or replace function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  -- Supabase Storage's two tables, as far as the migrations use them (12-11): the
  -- buckets, and the objects with RLS on, granted to the API roles as on Supabase.
  -- The local server (server.mjs) keeps the bytes on disk and asks these tables'
  -- policies before every write, read of a private bucket, and delete.
  create schema if not exists storage;
  grant usage on schema storage to anon, authenticated;
  create table if not exists storage.buckets (
    id text primary key, name text not null unique, owner uuid, public boolean default false,
    file_size_limit bigint, allowed_mime_types text[],
    created_at timestamptz default now(), updated_at timestamptz default now());
  create table if not exists storage.objects (
    id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text,
    owner uuid, metadata jsonb, created_at timestamptz default now(), updated_at timestamptz default now(),
    unique (bucket_id, name));
  alter table storage.objects enable row level security;
  grant select on storage.buckets to anon, authenticated;
  grant all on storage.objects to anon, authenticated;
  create schema if not exists local_meta;
  revoke all on schema local_meta from public;
  create table if not exists local_meta.migrations (name text primary key, applied_at timestamptz not null default now());
`

/** Apply the shims and every migration not applied yet, in name order. */
export async function migrate(client, log = () => {}) {
  await client.query(SHIMS)
  const done = new Set((await client.query('select name from local_meta.migrations')).rows.map((r) => r.name))
  const applied = []
  for (const f of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(f)) continue
    await client.query('begin')
    try {
      await client.query(readFileSync(join(MIGRATIONS, f), 'utf8'))
      await client.query('insert into local_meta.migrations (name) values ($1)', [f])
      await client.query('commit')
    } catch (e) {
      await client.query('rollback')
      throw new Error(`${f}: ${e.message}`)
    }
    applied.push(f)
    log(`applied ${f}`)
  }
  return applied
}

/**
 * Run `sql` the way PostgREST runs a request: in one transaction, as `role`,
 * with the JWT's `sub` and the request headers as settings.
 */
export async function asRole(client, role, sql, params = [], { uid = null, headers = null } = {}) {
  if (role !== 'anon' && role !== 'authenticated') throw new Error(`role ${role}`)
  await client.query('begin')
  try {
    await client.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? ''])
    await client.query(`select set_config('request.headers', $1, true)`, [headers ? JSON.stringify(headers) : ''])
    await client.query(`set local role ${role}`)
    const r = await client.query(sql, params)
    await client.query('commit')
    return r
  } catch (e) {
    await client.query('rollback')
    throw e
  }
}
