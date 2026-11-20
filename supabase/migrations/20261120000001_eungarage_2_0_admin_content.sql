-- EUNGARAGE 2.0 — admin content, moderation review, visitor delete requests,
-- star styles and history. Applied after 20261119000001_eungarage_2_0.sql.
--
-- Same access model as the first migration: RLS on, no table policies, the
-- site reaches only the SECURITY DEFINER functions granted at the bottom.
-- Admin functions start with require_admin() and write to audit_log.
-- Everything stored is plain text (clean_text); pages escape on output.
--
-- Nothing existing is dropped except functions whose result columns grow
-- (Postgres cannot change a function's result type in place): they are
-- dropped and created again in this file, with the same arguments.
-- Payments are NOT here: a star's `source` can say 'support', but issuing one
-- needs support_verify(), which is a stub that always says no.

-- ── shared validation ────────────────────────────────────────────────────
-- "This browser wrote it": the browser's random id only, never the address,
-- so two people behind one café router cannot touch each other's notes.
create or replace function public.owner_hash(p_client text) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if p_client is null or char_length(p_client) not between 8 and 64 then
    raise exception 'bad client id' using errcode = '22023';
  end if;
  return encode(digest(public.setting('hash_salt') || ':owner:' || p_client, 'sha256'), 'hex');
end $$;
revoke all on function public.owner_hash(text) from public, anon, authenticated;

-- Words the admin does not want on the board (comma separated, lowercase).
insert into public.site_settings (key, value) values ('spam_words', '')
on conflict (key) do nothing;

-- Why a visitor's text is refused, or null when it is fine. Links, e-mail
-- addresses and phone numbers (other people's or one's own) are not posted.
create or replace function public.spam_reason(p text) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  t text := lower(coalesce(p, ''));
  w text;
begin
  if t ~ '(https?://|www\.|[a-z0-9-]+\.(com|net|org|kr|io|xyz|me|ly|gg|site|shop|top|co|app|info|link|click)(/|$|[^a-z]))' then return 'link'; end if;
  if t ~ '[^\s@]+@[^\s@]+\.[a-z]{2,}' then return 'contact'; end if;
  if t ~ '01[016789][\s.-]?[0-9]{3,4}[\s.-]?[0-9]{4}' then return 'contact'; end if;
  if t ~ '(.)\1{19,}' then return 'repeat'; end if;
  foreach w in array string_to_array(coalesce(public.setting('spam_words'), ''), ',') loop
    w := btrim(w);
    if w <> '' and position(w in t) > 0 then return 'word'; end if;
  end loop;
  return null;
end $$;
revoke all on function public.spam_reason(text) from public, anon, authenticated;

-- A picture or link the admin enters: a path on this site or an https URL.
create or replace function public.safe_url(p text) returns boolean
language sql immutable as $$
  select p is null
      or (char_length(p) <= 300
          and (p ~ '^/[A-Za-z0-9._~/%()+-]*$' or p ~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?(/[^\s"''<>\\]*)?$'))
$$;
revoke all on function public.safe_url(text) from public, anon, authenticated;

-- ── guestbook: owner, delete requests, report review ─────────────────────
alter table public.guestbook_entries add column if not exists owner_hash text;
alter table public.guestbook_entries add column if not exists delete_requested_at timestamptz;
-- True when three reports hid it, false when an admin decided.
alter table public.guestbook_entries add column if not exists auto_hidden boolean not null default false;
create index if not exists guestbook_owner_idx on public.guestbook_entries (owner_hash);

alter table public.guestbook_reports add column if not exists status text not null default 'open'
  check (status in ('open', 'dismissed', 'resolved'));
alter table public.guestbook_reports add column if not exists reviewed_at timestamptz;
alter table public.guestbook_reports add column if not exists reviewed_by uuid;
alter table public.star_reports add column if not exists status text not null default 'open'
  check (status in ('open', 'dismissed', 'resolved'));
alter table public.star_reports add column if not exists reviewed_at timestamptz;
alter table public.star_reports add column if not exists reviewed_by uuid;

-- Approved, not withdrawn by its writer.
create or replace function public.guestbook_list(p_before bigint default null, p_limit int default 20)
returns table (id bigint, nickname text, message text, sticker text, reply text, reply_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select e.id, e.nickname, e.message, e.sticker, e.reply, e.reply_at, e.created_at
  from public.guestbook_entries e
  where e.status = 'approved' and e.delete_requested_at is null and (p_before is null or e.id < p_before)
  order by e.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50)
$$;

create or replace function public.guestbook_submit(p_nickname text, p_message text, p_sticker text, p_client text)
returns table (id bigint, status text)
language plpgsql security definer set search_path = public as $$
declare
  nick text := public.clean_text(p_nickname);
  msg text := public.clean_text(p_message);
  h text := public.client_hash(p_client);
  o text := public.owner_hash(p_client);
  st text := case when public.setting('guestbook_moderation') = 'off' then 'approved' else 'pending' end;
  why text;
  new_id bigint;
begin
  if char_length(nick) < 1 or char_length(nick) > 20 then raise exception 'nickname must be 1-20 characters' using errcode = '22023'; end if;
  if char_length(msg) < 1 or char_length(msg) > 200 then raise exception 'message must be 1-200 characters' using errcode = '22023'; end if;
  if p_sticker not in ('heart', 'star', 'moon', 'ribbon', 'flower', 'paw') then raise exception 'unknown sticker' using errcode = '22023'; end if;
  why := coalesce(public.spam_reason(msg), public.spam_reason(nick));
  if why = 'link' then raise exception 'links are not allowed' using errcode = '22023'; end if;
  if why = 'contact' then raise exception 'contact details are not allowed' using errcode = '22023'; end if;
  if why is not null then raise exception 'looks like spam (%)', why using errcode = '22023'; end if;
  if not public.rate_ok('gb:' || h, 3, interval '10 minutes') then raise exception 'too many notes, try later' using errcode = '53400'; end if;
  if not public.rate_ok('gbo:' || o, 3, interval '10 minutes') then raise exception 'too many notes, try later' using errcode = '53400'; end if;
  if not public.rate_ok('gb:all', 120, interval '1 hour') then raise exception 'guestbook is busy, try later' using errcode = '53400'; end if;
  if exists (select 1 from public.guestbook_entries g where (g.author_hash = h or g.owner_hash = o) and g.message = msg and g.created_at > now() - interval '1 day') then
    raise exception 'duplicate note' using errcode = '23505';
  end if;
  -- The same words from three browsers within the hour is a script, not a visitor.
  if (select count(*) from public.guestbook_entries g where g.message = msg and g.created_at > now() - interval '1 hour') >= 2 then
    raise exception 'duplicate note' using errcode = '23505';
  end if;
  insert into public.guestbook_entries (nickname, message, sticker, status, author_hash, owner_hash)
  values (nick, msg, p_sticker, st, h, o) returning guestbook_entries.id into new_id;
  return query select new_id, st;
end $$;

-- This browser's own notes, whatever their state, so it can see "waiting
-- for review" and ask for one to be taken down.
create or replace function public.guestbook_mine(p_client text)
returns table (id bigint, nickname text, message text, sticker text, status text, reply text, delete_requested boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select e.id, e.nickname, e.message, e.sticker,
         case when e.status = 'approved' then 'approved' when e.status = 'pending' then 'pending' else 'hidden' end,
         e.reply, e.delete_requested_at is not null, e.created_at
  from public.guestbook_entries e
  where e.owner_hash = public.owner_hash(p_client)
  order by e.id desc
  limit 50
$$;

-- "Please take my note down." Only the browser that wrote it can ask; the
-- note leaves the public list at once and an admin deletes it. Returns false
-- for a note that is not there or not this browser's (the two look the same
-- from outside) — false, not an error, so the attempt still counts against
-- the limit instead of being rolled back with it.
create or replace function public.guestbook_delete_request(p_id bigint, p_client text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  o text := public.owner_hash(p_client);
begin
  if not public.rate_ok('gbdel:' || public.client_hash(p_client), 10, interval '1 hour') then
    raise exception 'too many requests' using errcode = '53400';
  end if;
  update public.guestbook_entries set delete_requested_at = coalesce(delete_requested_at, now())
  where guestbook_entries.id = p_id and owner_hash = o;
  return found;
end $$;

-- Three distinct OPEN reports hide a note until an admin looks.
create or replace function public.guestbook_report(p_id bigint, p_reason text, p_client text)
returns void language plpgsql security definer set search_path = public as $$
declare
  h text := public.client_hash(p_client);
  r text := public.clean_text(p_reason);
begin
  if char_length(r) < 1 then r := '(no reason)'; end if;
  if char_length(r) > 200 then r := left(r, 200); end if;
  if not exists (select 1 from public.guestbook_entries where guestbook_entries.id = p_id and status = 'approved' and delete_requested_at is null) then
    raise exception 'no such entry' using errcode = 'P0002';
  end if;
  if not public.rate_ok('rep:' || h, 10, interval '1 hour') then raise exception 'too many reports' using errcode = '53400'; end if;
  insert into public.guestbook_reports (entry_id, reason, reporter_hash) values (p_id, r, h)
  on conflict (entry_id, reporter_hash) do nothing;
  if (select count(*) from public.guestbook_reports where entry_id = p_id and status = 'open') >= 3 then
    update public.guestbook_entries set status = 'hidden', auto_hidden = true where guestbook_entries.id = p_id;
  end if;
end $$;

-- ── visits: one address cannot inflate the count ─────────────────────────
create or replace function public.visit_hit(p_client text)
returns table (today bigint, total bigint)
language plpgsql security definer set search_path = public as $$
declare
  d date := (now() at time zone 'Asia/Seoul')::date;
  v text;
begin
  if p_client is null or char_length(p_client) not between 8 and 64 then
    raise exception 'bad client id' using errcode = '22023';
  end if;
  v := encode(digest(public.setting('hash_salt') || ':' || d::text || ':' || p_client, 'sha256'), 'hex');
  -- Only a NEW visitor costs a hit, so reloading is free; 200 new visitors an
  -- hour from one address (a school, an office) is plenty, a script is not.
  if not exists (select 1 from public.visits where day = d and visitor_hash = v)
     and public.rate_ok('visitip:' || public.client_hash(p_client), 200, interval '1 hour')
     and public.rate_ok('visit:all', 20000, interval '1 hour') then
    insert into public.visits (day, visitor_hash) values (d, v) on conflict do nothing;
  end if;
  return query select * from public.visit_counts();
end $$;

-- ── stars: style, source, placement, history ─────────────────────────────
alter table public.stars add column if not exists shape text not null default 'star'
  check (shape in ('star', 'heart', 'moon', 'ribbon', 'sparkle', 'flower'));
alter table public.stars add column if not exists source text not null default 'admin'
  check (source in ('admin', 'support'));
alter table public.stars add column if not exists updated_at timestamptz;

-- No two stars closer than this (fraction of the sky's width/height).
create or replace function public.star_min_gap() returns real
language sql immutable as $$ select 0.03::real $$;

-- Random free places in the upper sky band, starting roomy (0.04) and
-- tightening towards the hard minimum. One issue at a time (advisory lock),
-- so two admins pressing at once cannot land on the same spot.
create or replace function public.star_place(out px real, out py real)
language plpgsql security definer set search_path = public as $$
declare
  gap real := 0.04;
  tries int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('eungarage.star_place'));
  loop
    px := 0.04 + random() * 0.92;
    py := 0.05 + random() * 0.55;
    exit when not exists (select 1 from public.stars s where (s.x - px) ^ 2 + (s.y - py) ^ 2 < gap ^ 2);
    tries := tries + 1;
    if tries % 200 = 0 then
      if gap <= public.star_min_gap() then raise exception 'the sky is full' using errcode = '53400'; end if;
      gap := greatest(gap * 0.9, public.star_min_gap());
    end if;
  end loop;
end $$;
revoke all on function public.star_place() from public, anon, authenticated;

-- A place the admin picked: inside the sky and not on another star.
create or replace function public.star_spot_ok(p_x real, p_y real, p_except bigint default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_x is null or p_y is null or p_x < 0.02 or p_x > 0.98 or p_y < 0.02 or p_y > 0.98 then
    raise exception 'place must be inside the sky (0.02-0.98)' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('eungarage.star_place'));
  if exists (select 1 from public.stars s where s.id is distinct from p_except
             and (s.x - p_x) ^ 2 + (s.y - p_y) ^ 2 < public.star_min_gap() ^ 2) then
    raise exception 'too close to another star' using errcode = '23505';
  end if;
end $$;
revoke all on function public.star_spot_ok(real, real, bigint) from public, anon, authenticated;

-- STUB. Support (후원) stars need a payment provider and policy that are NOT
-- approved. Until one is, nothing is verified: this always says no, so a
-- 'support' star cannot be issued. See docs/SUPABASE_SETUP.md.
create or replace function public.support_verify(p_ref text) returns boolean
language sql stable security definer set search_path = public as $$ select false $$;
revoke all on function public.support_verify(text) from public, anon, authenticated;

drop function if exists public.stars_list();
create function public.stars_list()
returns table (code text, kind text, name text, message text, color text, shape text, grade smallint, x real, y real, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.code, s.kind, s.name, s.message, s.color, s.shape, s.grade, s.x, s.y, s.created_at
  from public.stars s
  where s.status = 'approved' and s.is_public
  order by s.id
$$;

drop function if exists public.star_find(text);
create function public.star_find(p_query text)
returns table (code text, kind text, name text, message text, color text, shape text, grade smallint, x real, y real, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  with q as (select translate(public.clean_text(p_query), '%_\', '') as t)
  select s.code, s.kind, s.name, s.message, s.color, s.shape, s.grade, s.x, s.y, s.created_at
  from public.stars s, q
  where s.status = 'approved' and s.is_public
    and char_length(q.t) between 1 and 24
    and (upper(s.code) = upper(q.t) or s.name ilike q.t || '%')
  order by s.id
  limit 20
$$;

create or replace function public.star_report(p_code text, p_reason text, p_client text)
returns void language plpgsql security definer set search_path = public as $$
declare
  h text := public.client_hash(p_client);
  sid bigint;
begin
  select id into sid from public.stars where code = upper(p_code) and status = 'approved' and is_public;
  if sid is null then raise exception 'no such star' using errcode = 'P0002'; end if;
  if not public.rate_ok('srep:' || h, 10, interval '1 hour') then raise exception 'too many reports' using errcode = '53400'; end if;
  insert into public.star_reports (star_id, reason, reporter_hash)
  values (sid, left(coalesce(nullif(public.clean_text(p_reason), ''), '(no reason)'), 200), h)
  on conflict do nothing;
end $$;

drop function if exists public.admin_star_issue(text, text, text, int, text, boolean, text);
create function public.admin_star_issue(p_name text, p_message text, p_color text default 'gold',
  p_grade int default 1, p_kind text default 'supporter', p_public boolean default true, p_support_ref text default null,
  p_shape text default 'star', p_source text default 'admin', p_status text default 'approved',
  p_x real default null, p_y real default null)
returns table (code text, x real, y real)
language plpgsql security definer set search_path = public as $$
declare
  c text;
  px real;
  py real;
  n text := public.clean_text(p_name);
  m text := nullif(public.clean_text(p_message), '');
begin
  perform public.require_admin();
  if char_length(n) not between 1 and 24 then raise exception 'name must be 1-24 characters' using errcode = '22023'; end if;
  if m is not null and char_length(m) > 120 then raise exception 'message too long' using errcode = '22023'; end if;
  if p_status not in ('pending', 'approved') then raise exception 'a new star is pending or approved' using errcode = '22023'; end if;
  if p_source = 'support' and not public.support_verify(p_support_ref) then
    raise exception 'support verification is not active' using errcode = '0A000';
  end if;
  if p_support_ref is not null and exists (select 1 from public.stars where support_ref = p_support_ref) then
    raise exception 'this support reference already has a star' using errcode = '23505';
  end if;
  if p_x is not null or p_y is not null then
    perform public.star_spot_ok(p_x, p_y);
    px := p_x; py := p_y;
  else
    select sp.px, sp.py into px, py from public.star_place() sp;
  end if;
  c := public.star_code();
  insert into public.stars (code, kind, name, message, color, shape, grade, x, y, is_public, status, source, support_ref)
  values (c, p_kind, n, m, p_color, p_shape, p_grade, px, py, p_public, p_status, p_source, p_support_ref);
  perform public.audit('star.issue', c, jsonb_build_object('kind', p_kind, 'grade', p_grade, 'name', n,
    'color', p_color, 'shape', p_shape, 'status', p_status, 'source', p_source, 'x', px, 'y', py));
  return query select c, px, py;
end $$;

create or replace function public.admin_star_update(p_code text, p_name text, p_message text, p_status text, p_public boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  n text := public.clean_text(p_name);
  m text := nullif(public.clean_text(p_message), '');
begin
  perform public.require_admin();
  if p_status not in ('pending', 'approved', 'hidden') then raise exception 'bad status' using errcode = '22023'; end if;
  if char_length(n) not between 1 and 24 then raise exception 'name must be 1-24 characters' using errcode = '22023'; end if;
  if m is not null and char_length(m) > 120 then raise exception 'message too long' using errcode = '22023'; end if;
  update public.stars set name = n, message = m, status = p_status, is_public = coalesce(p_public, is_public), updated_at = now()
  where code = upper(p_code);
  if not found then raise exception 'no such star' using errcode = 'P0002'; end if;
  perform public.audit('star.update', upper(p_code), jsonb_build_object('status', p_status, 'public', p_public, 'name', n));
end $$;

create or replace function public.admin_star_style(p_code text, p_color text, p_shape text, p_grade int)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  update public.stars set color = p_color, shape = p_shape, grade = p_grade, updated_at = now() where code = upper(p_code);
  if not found then raise exception 'no such star' using errcode = 'P0002'; end if;
  perform public.audit('star.style', upper(p_code), jsonb_build_object('color', p_color, 'shape', p_shape, 'grade', p_grade));
end $$;

create or replace function public.admin_star_move(p_code text, p_x real, p_y real)
returns void language plpgsql security definer set search_path = public as $$
declare sid bigint;
begin
  perform public.require_admin();
  select id into sid from public.stars where code = upper(p_code);
  if sid is null then raise exception 'no such star' using errcode = 'P0002'; end if;
  perform public.star_spot_ok(p_x, p_y, sid);
  update public.stars set x = p_x, y = p_y, updated_at = now() where id = sid;
  perform public.audit('star.move', upper(p_code), jsonb_build_object('x', p_x, 'y', p_y));
end $$;

drop function if exists public.admin_stars();
create function public.admin_stars()
returns table (code text, kind text, name text, message text, color text, shape text, grade smallint, status text, is_public boolean,
               source text, x real, y real, reports bigint, open_reports bigint, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return query select s.code, s.kind, s.name, s.message, s.color, s.shape, s.grade, s.status, s.is_public, s.source, s.x, s.y,
    (select count(*) from public.star_reports r where r.star_id = s.id),
    (select count(*) from public.star_reports r where r.star_id = s.id and r.status = 'open'),
    s.created_at
  from public.stars s order by s.id desc;
end $$;

-- Issuance history: every star.* action, kept after a star is deleted.
create or replace function public.admin_star_history(p_code text default null, p_limit int default 100)
returns table (actor uuid, action text, target text, detail jsonb, at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return query select a.actor, a.action, a.target, a.detail, a.at from public.audit_log a
  where a.action like 'star.%' and (p_code is null or a.target = upper(p_code))
  order by a.id desc limit least(greatest(coalesce(p_limit, 100), 1), 500);
end $$;

-- ── guestbook admin ──────────────────────────────────────────────────────
-- p_status: pending | approved | hidden | delete_requested | null (all).
drop function if exists public.admin_guestbook(text, int);
create function public.admin_guestbook(p_status text default 'pending', p_limit int default 50)
returns table (id bigint, nickname text, message text, sticker text, status text, reply text, reports bigint, open_reports bigint,
               auto_hidden boolean, delete_requested boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return query
    select e.id, e.nickname, e.message, e.sticker, e.status, e.reply,
           (select count(*) from public.guestbook_reports r where r.entry_id = e.id),
           (select count(*) from public.guestbook_reports r where r.entry_id = e.id and r.status = 'open'),
           e.auto_hidden, e.delete_requested_at is not null, e.created_at
    from public.guestbook_entries e
    where p_status is null
       or (p_status = 'delete_requested' and e.delete_requested_at is not null)
       or (p_status <> 'delete_requested' and e.status = p_status)
    order by e.id desc limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;

create or replace function public.admin_guestbook_set(p_id bigint, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if p_status not in ('pending', 'approved', 'hidden') then raise exception 'bad status' using errcode = '22023'; end if;
  update public.guestbook_entries set status = p_status, auto_hidden = false where id = p_id;
  if not found then raise exception 'no such entry' using errcode = 'P0002'; end if;
  perform public.audit('guestbook.status', p_id::text, jsonb_build_object('status', p_status));
end $$;

-- Reports, both kinds, newest first. Reasons are shown only here.
create or replace function public.admin_reports(p_status text default 'open', p_limit int default 100)
returns table (kind text, report_id bigint, target text, target_text text, target_status text, reason text, status text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return query
    select * from (
      select 'guestbook'::text, r.id, e.id::text, e.nickname || ': ' || e.message, e.status, r.reason, r.status, r.created_at
      from public.guestbook_reports r join public.guestbook_entries e on e.id = r.entry_id
      where p_status is null or r.status = p_status
      union all
      select 'star'::text, r.id, s.code, s.name || coalesce(': ' || s.message, ''), s.status, r.reason, r.status, r.created_at
      from public.star_reports r join public.stars s on s.id = r.star_id
      where p_status is null or r.status = p_status
    ) x (kind, report_id, target, target_text, target_status, reason, status, created_at)
    order by x.created_at desc limit least(greatest(coalesce(p_limit, 100), 1), 500);
end $$;

-- Decide a report. The decision covers every open report on the same target:
--   dismiss — nothing wrong; a note that reports alone hid comes back;
--   hide    — the note or star is hidden;
--   delete  — the note or star is deleted (its reports with it).
create or replace function public.admin_report_resolve(p_kind text, p_report_id bigint, p_action text)
returns void language plpgsql security definer set search_path = public as $$
declare
  tid bigint;
  tcode text;
begin
  perform public.require_admin();
  if p_action not in ('dismiss', 'hide', 'delete') then raise exception 'dismiss, hide or delete' using errcode = '22023'; end if;
  if p_kind = 'guestbook' then
    select entry_id into tid from public.guestbook_reports where id = p_report_id;
    if tid is null then raise exception 'no such report' using errcode = 'P0002'; end if;
    update public.guestbook_reports set status = case when p_action = 'dismiss' then 'dismissed' else 'resolved' end,
      reviewed_at = now(), reviewed_by = auth.uid()
    where entry_id = tid and status = 'open';
    if p_action = 'dismiss' then
      update public.guestbook_entries set status = 'approved', auto_hidden = false where id = tid and auto_hidden;
    elsif p_action = 'hide' then
      update public.guestbook_entries set status = 'hidden', auto_hidden = false where id = tid;
    else
      delete from public.guestbook_entries where id = tid;
    end if;
    perform public.audit('report.' || p_action, 'guestbook:' || tid, jsonb_build_object('report', p_report_id));
  elsif p_kind = 'star' then
    select r.star_id, s.code into tid, tcode from public.star_reports r join public.stars s on s.id = r.star_id where r.id = p_report_id;
    if tid is null then raise exception 'no such report' using errcode = 'P0002'; end if;
    update public.star_reports set status = case when p_action = 'dismiss' then 'dismissed' else 'resolved' end,
      reviewed_at = now(), reviewed_by = auth.uid()
    where star_id = tid and status = 'open';
    if p_action = 'hide' then
      update public.stars set status = 'hidden', updated_at = now() where id = tid;
    elsif p_action = 'delete' then
      delete from public.stars where id = tid;
    end if;
    perform public.audit('report.' || p_action, 'star:' || tcode, jsonb_build_object('report', p_report_id));
    if p_action <> 'dismiss' then perform public.audit('star.' || p_action, tcode, jsonb_build_object('by', 'report')); end if;
  else
    raise exception 'guestbook or star' using errcode = '22023';
  end if;
end $$;

-- ── settings the admin may change ────────────────────────────────────────
create or replace function public.admin_setting(p_key text, p_value text)
returns void language plpgsql security definer set search_path = public as $$
declare v text := p_value;
begin
  perform public.require_admin();
  if p_key not in ('guestbook_moderation', 'spam_words') then raise exception 'not an editable setting' using errcode = '22023'; end if;
  if p_key = 'guestbook_moderation' and p_value not in ('on', 'off') then raise exception 'on or off' using errcode = '22023'; end if;
  if p_key = 'spam_words' then
    v := lower(public.clean_text(p_value));
    if char_length(v) > 2000 then raise exception 'too long' using errcode = '22023'; end if;
  end if;
  insert into public.site_settings (key, value, updated_at) values (p_key, v, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  perform public.audit('setting', p_key, jsonb_build_object('value', v));
end $$;

create or replace function public.admin_settings()
returns table (key text, value text, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return query select s.key, s.value, s.updated_at from public.site_settings s
  where s.key in ('guestbook_moderation', 'spam_words') order by s.key;
end $$;

create or replace function public.admin_visits(p_days int default 14)
returns table (day date, visitors bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return query select v.day, count(*) from public.visits v
  where v.day > (now() at time zone 'Asia/Seoul')::date - least(greatest(coalesce(p_days, 14), 1), 366)
  group by v.day order by v.day desc;
end $$;

-- ── posts: notices, updates, diary, photo album ──────────────────────────
create table if not exists public.posts (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('notice', 'update', 'diary', 'photo')),
  title text not null check (char_length(title) between 1 and 80),
  title_en text check (title_en is null or char_length(title_en) <= 120),
  body text not null default '' check (char_length(body) <= 4000),
  body_en text check (body_en is null or char_length(body_en) <= 6000),
  image text check (public.safe_url(image)),
  image_alt text check (image_alt is null or char_length(image_alt) <= 120),
  -- diary: a work id or EUNGARAGE · photo: the album · update: the work id
  tag text check (tag is null or tag ~ '^[A-Za-z0-9 ._-]{1,24}$'),
  link text check (public.safe_url(link)),
  pinned boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published', 'hidden')),
  post_date date not null default ((now() at time zone 'Asia/Seoul')::date),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);
create index if not exists posts_public_idx on public.posts (kind, status, pinned desc, post_date desc, id desc);
alter table public.posts enable row level security;

create or replace function public.posts_list(p_kind text, p_limit int default 20, p_offset int default 0)
returns table (id bigint, kind text, title text, title_en text, body text, body_en text, image text, image_alt text,
               tag text, link text, pinned boolean, post_date date, published_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.kind, p.title, p.title_en, p.body, p.body_en, p.image, p.image_alt, p.tag, p.link, p.pinned, p.post_date, p.published_at
  from public.posts p
  where p.kind = p_kind and p.status = 'published'
  order by p.pinned desc, p.post_date desc, p.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100) offset greatest(coalesce(p_offset, 0), 0)
$$;

create or replace function public.admin_posts(p_kind text default null, p_status text default null)
returns table (id bigint, kind text, title text, title_en text, body text, body_en text, image text, image_alt text,
               tag text, link text, pinned boolean, status text, post_date date, created_at timestamptz, updated_at timestamptz, published_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return query select p.id, p.kind, p.title, p.title_en, p.body, p.body_en, p.image, p.image_alt, p.tag, p.link, p.pinned, p.status,
    p.post_date, p.created_at, p.updated_at, p.published_at
  from public.posts p
  where (p_kind is null or p.kind = p_kind) and (p_status is null or p.status = p_status)
  order by p.pinned desc, p.post_date desc, p.id desc limit 500;
end $$;

-- Create (p_id null, as a draft) or edit. Returns the post's id.
create or replace function public.admin_post_save(p_id bigint, p_kind text, p_title text, p_body text,
  p_title_en text default null, p_body_en text default null, p_image text default null, p_image_alt text default null,
  p_tag text default null, p_link text default null, p_pinned boolean default false, p_post_date date default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  t text := public.clean_text(p_title);
  te text := nullif(public.clean_text(p_title_en), '');
  -- Bodies keep their line breaks; only control characters go.
  b text := btrim(regexp_replace(coalesce(p_body, ''), '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'));
  be text := nullif(btrim(regexp_replace(coalesce(p_body_en, ''), '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g')), '');
  img text := nullif(btrim(coalesce(p_image, '')), '');
  lnk text := nullif(btrim(coalesce(p_link, '')), '');
  tg text := nullif(btrim(coalesce(p_tag, '')), '');
  out_id bigint;
begin
  perform public.require_admin();
  if p_kind not in ('notice', 'update', 'diary', 'photo') then raise exception 'bad kind' using errcode = '22023'; end if;
  if char_length(t) not between 1 and 80 then raise exception 'title must be 1-80 characters' using errcode = '22023'; end if;
  if char_length(b) > 4000 then raise exception 'body too long' using errcode = '22023'; end if;
  if not public.safe_url(img) then raise exception 'picture must be a site path or an https address' using errcode = '22023'; end if;
  if not public.safe_url(lnk) then raise exception 'link must be a site path or an https address' using errcode = '22023'; end if;
  if tg is not null and tg !~ '^[A-Za-z0-9 ._-]{1,24}$' then raise exception 'tag: letters, digits, space . _ -' using errcode = '22023'; end if;
  if p_kind = 'photo' and img is null then raise exception 'a photo needs a picture' using errcode = '22023'; end if;
  if p_id is null then
    insert into public.posts (kind, title, title_en, body, body_en, image, image_alt, tag, link, pinned, post_date)
    values (p_kind, t, te, b, be, img, nullif(public.clean_text(p_image_alt), ''), tg, lnk, coalesce(p_pinned, false),
            coalesce(p_post_date, (now() at time zone 'Asia/Seoul')::date))
    returning id into out_id;
    perform public.audit('post.create', out_id::text, jsonb_build_object('kind', p_kind, 'title', t));
  else
    update public.posts set kind = p_kind, title = t, title_en = te, body = b, body_en = be, image = img,
      image_alt = nullif(public.clean_text(p_image_alt), ''), tag = tg, link = lnk, pinned = coalesce(p_pinned, false),
      post_date = coalesce(p_post_date, post_date), updated_at = now()
    where id = p_id returning id into out_id;
    if out_id is null then raise exception 'no such post' using errcode = 'P0002'; end if;
    perform public.audit('post.update', out_id::text, jsonb_build_object('kind', p_kind, 'title', t));
  end if;
  return out_id;
end $$;

create or replace function public.admin_post_status(p_id bigint, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if p_status not in ('draft', 'published', 'hidden') then raise exception 'bad status' using errcode = '22023'; end if;
  update public.posts set status = p_status, updated_at = now(),
    published_at = case when p_status = 'published' then coalesce(published_at, now()) else published_at end
  where id = p_id;
  if not found then raise exception 'no such post' using errcode = 'P0002'; end if;
  perform public.audit('post.status', p_id::text, jsonb_build_object('status', p_status));
end $$;

create or replace function public.admin_post_delete(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare k text;
begin
  perform public.require_admin();
  delete from public.posts where id = p_id returning kind into k;
  if k is null then raise exception 'no such post' using errcode = 'P0002'; end if;
  perform public.audit('post.delete', p_id::text, jsonb_build_object('kind', k));
end $$;

-- ── today's status (TODAY IS..) ──────────────────────────────────────────
create table if not exists public.studio_status (
  id bigint generated always as identity primary key,
  mood text not null check (mood in ('happy', 'busy', 'excited', 'sleepy', 'calm')),
  message text not null check (char_length(message) between 1 and 120),
  message_en text check (message_en is null or char_length(message_en) <= 160),
  status text not null default 'published' check (status in ('published', 'hidden')),
  created_by uuid,
  created_at timestamptz not null default now()
);
alter table public.studio_status enable row level security;

-- The newest published status (0 or 1 row), with its day in Korea.
create or replace function public.status_current()
returns table (mood text, message text, message_en text, day date, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.mood, s.message, s.message_en, (s.created_at at time zone 'Asia/Seoul')::date, s.created_at
  from public.studio_status s where s.status = 'published'
  order by s.id desc limit 1
$$;

create or replace function public.admin_status_set(p_mood text, p_message text, p_message_en text default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  m text := public.clean_text(p_message);
  me text := nullif(public.clean_text(p_message_en), '');
  out_id bigint;
begin
  perform public.require_admin();
  if p_mood not in ('happy', 'busy', 'excited', 'sleepy', 'calm') then raise exception 'bad mood' using errcode = '22023'; end if;
  if char_length(m) not between 1 and 120 then raise exception 'message must be 1-120 characters' using errcode = '22023'; end if;
  if me is not null and char_length(me) > 160 then raise exception 'english message too long' using errcode = '22023'; end if;
  insert into public.studio_status (mood, message, message_en, created_by) values (p_mood, m, me, auth.uid()) returning id into out_id;
  perform public.audit('status.set', out_id::text, jsonb_build_object('mood', p_mood, 'message', m));
  return out_id;
end $$;

create or replace function public.admin_status_history(p_limit int default 30)
returns table (id bigint, mood text, message text, message_en text, status text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return query select s.id, s.mood, s.message, s.message_en, s.status, s.created_at from public.studio_status s
  order by s.id desc limit least(greatest(coalesce(p_limit, 30), 1), 200);
end $$;

-- Hide a status (the one before it shows again) or bring it back.
create or replace function public.admin_status_visibility(p_id bigint, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if p_status not in ('published', 'hidden') then raise exception 'bad status' using errcode = '22023'; end if;
  update public.studio_status set status = p_status where id = p_id;
  if not found then raise exception 'no such status' using errcode = 'P0002'; end if;
  perform public.audit('status.' || p_status, p_id::text, null);
end $$;

-- ── game info overrides ──────────────────────────────────────────────────
-- A few lines of a work's record (src/data/projects.ts) the studio can change
-- without a deploy. Pages use a published override, else their own record.
create table if not exists public.game_overrides (
  project_id text primary key check (project_id ~ '^[a-z0-9-]{1,32}$'),
  tagline_ko text check (tagline_ko is null or char_length(tagline_ko) <= 120),
  tagline_en text check (tagline_en is null or char_length(tagline_en) <= 160),
  status_note_ko text check (status_note_ko is null or char_length(status_note_ko) <= 200),
  status_note_en text check (status_note_en is null or char_length(status_note_en) <= 240),
  release_state text check (release_state is null or release_state in ('concept', 'inDevelopment', 'comingSoon', 'testing', 'available', 'released')),
  link_label text check (link_label is null or char_length(link_label) <= 24),
  link_href text check (public.safe_url(link_href)),
  published boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.game_overrides enable row level security;

create or replace function public.game_overrides_list()
returns table (project_id text, tagline_ko text, tagline_en text, status_note_ko text, status_note_en text,
               release_state text, link_label text, link_href text, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select g.project_id, g.tagline_ko, g.tagline_en, g.status_note_ko, g.status_note_en, g.release_state, g.link_label, g.link_href, g.updated_at
  from public.game_overrides g where g.published order by g.project_id
$$;

create or replace function public.admin_game_overrides()
returns table (project_id text, tagline_ko text, tagline_en text, status_note_ko text, status_note_en text,
               release_state text, link_label text, link_href text, published boolean, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return query select g.project_id, g.tagline_ko, g.tagline_en, g.status_note_ko, g.status_note_en, g.release_state,
    g.link_label, g.link_href, g.published, g.updated_at from public.game_overrides g order by g.project_id;
end $$;

-- Save (unpublished until admin_game_override_publish). Empty = use the record.
create or replace function public.admin_game_override_save(p_project_id text, p_tagline_ko text default null, p_tagline_en text default null,
  p_status_note_ko text default null, p_status_note_en text default null, p_release_state text default null,
  p_link_label text default null, p_link_href text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  href text := nullif(btrim(coalesce(p_link_href, '')), '');
begin
  perform public.require_admin();
  if p_project_id is null or p_project_id !~ '^[a-z0-9-]{1,32}$' then raise exception 'bad work id' using errcode = '22023'; end if;
  if not public.safe_url(href) then raise exception 'link must be a site path or an https address' using errcode = '22023'; end if;
  insert into public.game_overrides (project_id, tagline_ko, tagline_en, status_note_ko, status_note_en, release_state, link_label, link_href, published, updated_at)
  values (p_project_id, nullif(public.clean_text(p_tagline_ko), ''), nullif(public.clean_text(p_tagline_en), ''),
          nullif(public.clean_text(p_status_note_ko), ''), nullif(public.clean_text(p_status_note_en), ''),
          nullif(p_release_state, ''), nullif(public.clean_text(p_link_label), ''), href, false, now())
  on conflict (project_id) do update set tagline_ko = excluded.tagline_ko, tagline_en = excluded.tagline_en,
    status_note_ko = excluded.status_note_ko, status_note_en = excluded.status_note_en, release_state = excluded.release_state,
    link_label = excluded.link_label, link_href = excluded.link_href, updated_at = now();
  perform public.audit('game.save', p_project_id, null);
end $$;

create or replace function public.admin_game_override_publish(p_project_id text, p_published boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  update public.game_overrides set published = coalesce(p_published, false), updated_at = now() where project_id = p_project_id;
  if not found then raise exception 'no such override' using errcode = 'P0002'; end if;
  perform public.audit(case when p_published then 'game.publish' else 'game.unpublish' end, p_project_id, null);
end $$;

create or replace function public.admin_game_override_delete(p_project_id text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  delete from public.game_overrides where project_id = p_project_id;
  if not found then raise exception 'no such override' using errcode = 'P0002'; end if;
  perform public.audit('game.delete', p_project_id, null);
end $$;

-- ── character lines (optional extra lines the garage may use) ────────────
create table if not exists public.character_lines (
  id bigint generated always as identity primary key,
  character_id text not null check (character_id ~ '^[a-z0-9-]{1,24}$'),
  line_ko text not null check (char_length(line_ko) between 1 and 120),
  line_en text check (line_en is null or char_length(line_en) <= 160),
  status text not null default 'draft' check (status in ('draft', 'published', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.character_lines enable row level security;

create or replace function public.character_lines_list()
returns table (id bigint, character_id text, line_ko text, line_en text)
language sql stable security definer set search_path = public as $$
  select c.id, c.character_id, c.line_ko, c.line_en from public.character_lines c where c.status = 'published' order by c.id
$$;

create or replace function public.admin_character_lines()
returns table (id bigint, character_id text, line_ko text, line_en text, status text, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return query select c.id, c.character_id, c.line_ko, c.line_en, c.status, c.updated_at from public.character_lines c order by c.id desc;
end $$;

create or replace function public.admin_character_line_save(p_id bigint, p_character_id text, p_line_ko text, p_line_en text default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  lk text := public.clean_text(p_line_ko);
  le text := nullif(public.clean_text(p_line_en), '');
  out_id bigint;
begin
  perform public.require_admin();
  if p_character_id is null or p_character_id !~ '^[a-z0-9-]{1,24}$' then raise exception 'bad character id' using errcode = '22023'; end if;
  if char_length(lk) not between 1 and 120 then raise exception 'line must be 1-120 characters' using errcode = '22023'; end if;
  if le is not null and char_length(le) > 160 then raise exception 'english line too long' using errcode = '22023'; end if;
  if p_id is null then
    insert into public.character_lines (character_id, line_ko, line_en) values (p_character_id, lk, le) returning id into out_id;
    perform public.audit('line.create', out_id::text, jsonb_build_object('character', p_character_id));
  else
    update public.character_lines set character_id = p_character_id, line_ko = lk, line_en = le, updated_at = now()
    where id = p_id returning id into out_id;
    if out_id is null then raise exception 'no such line' using errcode = 'P0002'; end if;
    perform public.audit('line.update', out_id::text, jsonb_build_object('character', p_character_id));
  end if;
  return out_id;
end $$;

create or replace function public.admin_character_line_status(p_id bigint, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if p_status not in ('draft', 'published', 'hidden') then raise exception 'bad status' using errcode = '22023'; end if;
  update public.character_lines set status = p_status, updated_at = now() where id = p_id;
  if not found then raise exception 'no such line' using errcode = 'P0002'; end if;
  perform public.audit('line.status', p_id::text, jsonb_build_object('status', p_status));
end $$;

create or replace function public.admin_character_line_delete(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  delete from public.character_lines where id = p_id;
  if not found then raise exception 'no such line' using errcode = 'P0002'; end if;
  perform public.audit('line.delete', p_id::text, null);
end $$;

-- ── grants: the site may call exactly these ──────────────────────────────
-- Supabase grants new tables and functions to anon/authenticated by default;
-- take all of it back, then give the site its list.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.guestbook_list(bigint, int), public.guestbook_submit(text, text, text, text), public.guestbook_report(bigint, text, text),
  public.guestbook_mine(text), public.guestbook_delete_request(bigint, text),
  public.visit_counts(), public.visit_hit(text),
  public.stars_list(), public.star_find(text), public.star_report(text, text, text),
  public.posts_list(text, int, int), public.status_current(), public.game_overrides_list(), public.character_lines_list(),
  public.clean_text(text)
to anon, authenticated;
grant execute on function
  public.is_admin(),
  public.admin_guestbook(text, int), public.admin_guestbook_set(bigint, text),
  public.admin_guestbook_reply(bigint, text), public.admin_guestbook_delete(bigint),
  public.admin_reports(text, int), public.admin_report_resolve(text, bigint, text),
  public.admin_setting(text, text), public.admin_settings(), public.admin_visits(int),
  public.admin_star_issue(text, text, text, int, text, boolean, text, text, text, text, real, real),
  public.admin_star_update(text, text, text, text, boolean), public.admin_star_style(text, text, text, int),
  public.admin_star_move(text, real, real), public.admin_star_delete(text), public.admin_stars(),
  public.admin_star_history(text, int), public.admin_audit(int),
  public.admin_posts(text, text),
  public.admin_post_save(bigint, text, text, text, text, text, text, text, text, text, boolean, date),
  public.admin_post_status(bigint, text), public.admin_post_delete(bigint),
  public.admin_status_set(text, text, text), public.admin_status_history(int), public.admin_status_visibility(bigint, text),
  public.admin_game_overrides(), public.admin_game_override_save(text, text, text, text, text, text, text, text),
  public.admin_game_override_publish(text, boolean), public.admin_game_override_delete(text),
  public.admin_character_lines(), public.admin_character_line_save(bigint, text, text, text),
  public.admin_character_line_status(bigint, text), public.admin_character_line_delete(bigint)
to authenticated;
