-- EUNGARAGE 2.0 — the admin CMS (12-11): photos uploaded to Supabase Storage,
-- pictures inside diary entries, important notices, a trash with restore, and a
-- dashboard in one call.
--
-- Additive only. Nothing that exists is dropped except functions whose result
-- shape grows (posts_list, admin_posts, admin_post_save, admin_post_delete):
-- those are re-created in this same transaction with the same names and the
-- same argument names the public site calls with.
--
-- Pictures
--   public.media        one row per stored picture (sha256 unique → no
--                       duplicates). Its file lives in the PRIVATE bucket
--                       eg-uploads from the moment it is uploaded, and also in
--                       the PUBLIC bucket eg-photos while (and only while) a
--                       published post shows it.
--   public.post_media   which post shows which picture, in what order, with
--                       what caption. A picture still shown somewhere cannot be
--                       deleted (admin_media_forget refuses).
--   storage policies    only an admin reaches either bucket through the API;
--                       an upload must match a media row the admin registered
--                       first, and a file only enters eg-photos when a
--                       published post wants it there. Visitors read eg-photos
--                       by URL and nothing else: no listing, no eg-uploads.
-- The browser copies files between the buckets (Storage has no SQL for bytes):
-- admin_media_sync lists what is out of step, the page fixes it and reports
-- back with admin_media_mark. A visitor's list only carries pictures marked
-- public, so a half-done copy shows nothing rather than a broken picture.

-- ── posts: room for pictures, important notices, a diary category, a trash ──
alter table public.posts add column if not exists important boolean not null default false;
alter table public.posts add column if not exists category text;
alter table public.posts add column if not exists deleted_at timestamptz;
-- +1 on every save of the writing: an editor opened on revision n cannot overwrite n+1
alter table public.posts add column if not exists revision int not null default 0;
alter table public.posts drop constraint if exists posts_category_check;
alter table public.posts add constraint posts_category_check
  check (category is null or category in ('개발 진행', '캐릭터 제작', '게임 세계관', '업데이트', '버그 수정', '제작 비하인드', '공지사항'));
-- Bodies carry a little markup now (**bold**, [link](…), ![caption](media:…)): more room.
alter table public.posts drop constraint if exists posts_body_check;
alter table public.posts add constraint posts_body_check check (char_length(body) <= 20000);
alter table public.posts drop constraint if exists posts_body_en_check;
alter table public.posts add constraint posts_body_en_check check (body_en is null or char_length(body_en) <= 24000);
create index if not exists posts_trash_idx on public.posts (deleted_at) where deleted_at is not null;

-- ── media ─────────────────────────────────────────────────────────────────
create table if not exists public.media (
  id uuid primary key default gen_random_uuid(),
  -- yyyy/mm/<uuid>.<ext>: chosen by the server, never by the uploaded file's name
  path text not null unique check (path ~ '^[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  sha256 text not null unique check (sha256 ~ '^[0-9a-f]{64}$'),
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  bytes int not null check (bytes between 1 and 10485760),
  width int not null check (width between 1 and 12000),
  height int not null check (height between 1 and 12000),
  -- pending: registered, file not confirmed yet · ready: in eg-uploads
  state text not null default 'pending' check (state in ('pending', 'ready')),
  -- true while a copy sits in the public bucket (set by admin_media_mark)
  is_public boolean not null default false,
  original_name text check (original_name is null or char_length(original_name) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.media enable row level security;
revoke all on public.media from anon, authenticated;

create table if not exists public.post_media (
  post_id bigint not null references public.posts (id) on delete cascade,
  media_id uuid not null references public.media (id) on delete restrict,
  -- gallery: a photo post's pictures (position 0 = the cover) · body: shown inside the text
  role text not null default 'gallery' check (role in ('gallery', 'body')),
  position int not null default 0 check (position between 0 and 999),
  caption text check (caption is null or char_length(caption) <= 200),
  alt text check (alt is null or char_length(alt) <= 200),
  primary key (post_id, media_id)
);
create index if not exists post_media_media_idx on public.post_media (media_id);
alter table public.post_media enable row level security;
revoke all on public.post_media from anon, authenticated;

-- A picture belongs in the public bucket while a published, not-deleted post shows it.
create or replace function public.media_wanted_public(p_media uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.post_media pm join public.posts p on p.id = pm.post_id
    where pm.media_id = p_media and p.status = 'published' and p.deleted_at is null)
$$;
revoke all on function public.media_wanted_public(uuid) from public, anon, authenticated;

-- ── buckets and their policies ───────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('eg-uploads', 'eg-uploads', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
       ('eg-photos', 'eg-photos', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- What the Storage API may do for the caller (it runs as `authenticated` with the admin's JWT).
create or replace function public.media_object_ok(p_bucket text, p_name text, p_op text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() and case
    when p_bucket not in ('eg-uploads', 'eg-photos') then false
    when p_op <> 'insert' then true
    when p_bucket = 'eg-uploads' then exists (select 1 from public.media m where m.path = p_name)
    else exists (select 1 from public.media m where m.path = p_name and m.state = 'ready' and public.media_wanted_public(m.id))
  end
$$;
revoke all on function public.media_object_ok(text, text, text) from public, anon;
grant execute on function public.media_object_ok(text, text, text) to authenticated;

drop policy if exists "eg admin read" on storage.objects;
drop policy if exists "eg admin insert" on storage.objects;
drop policy if exists "eg admin update" on storage.objects;
drop policy if exists "eg admin delete" on storage.objects;
create policy "eg admin read" on storage.objects for select to authenticated
  using (bucket_id in ('eg-uploads', 'eg-photos') and public.media_object_ok(bucket_id, name, 'select'));
create policy "eg admin insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('eg-uploads', 'eg-photos') and public.media_object_ok(bucket_id, name, 'insert'));
create policy "eg admin update" on storage.objects for update to authenticated
  using (bucket_id in ('eg-uploads', 'eg-photos') and public.media_object_ok(bucket_id, name, 'update'))
  with check (bucket_id in ('eg-uploads', 'eg-photos') and public.media_object_ok(bucket_id, name, 'insert'));
create policy "eg admin delete" on storage.objects for delete to authenticated
  using (bucket_id in ('eg-uploads', 'eg-photos') and public.media_object_ok(bucket_id, name, 'delete'));

-- ── media RPCs (admin) ───────────────────────────────────────────────────
-- Register a picture before its upload. The same bytes again (sha256) return
-- the picture already stored: `existing` true, nothing to upload when ready.
create or replace function public.admin_media_begin(p_sha256 text, p_mime text, p_bytes int, p_width int, p_height int, p_name text default null)
returns table (id uuid, path text, state text, existing boolean)
language plpgsql security definer set search_path = public as $$
declare
  ext text := case p_mime when 'image/jpeg' then 'jpg' when 'image/png' then 'png' when 'image/webp' then 'webp' end;
  m public.media;
begin
  perform public.require_admin();
  if ext is null then raise exception 'pictures must be JPG, PNG or WebP' using errcode = '22023'; end if;
  if p_bytes is null or p_bytes not between 1 and 10485760 then raise exception 'a picture must be under 10 MB' using errcode = '22023'; end if;
  if p_sha256 !~ '^[0-9a-f]{64}$' then raise exception 'bad checksum' using errcode = '22023'; end if;
  if p_width not between 1 and 12000 or p_height not between 1 and 12000 then raise exception 'bad picture size' using errcode = '22023'; end if;
  select * into m from public.media where sha256 = p_sha256;
  if found then
    return query select m.id, m.path, m.state, true;
    return;
  end if;
  insert into public.media (path, sha256, mime, bytes, width, height, original_name)
  values (to_char(now() at time zone 'Asia/Seoul', 'YYYY/MM') || '/' || gen_random_uuid()::text || '.' || ext,
          p_sha256, p_mime, p_bytes, p_width, p_height, nullif(left(public.clean_text(p_name), 200), ''))
  returning * into m;
  perform public.audit('media.begin', m.id::text, jsonb_build_object('bytes', p_bytes, 'mime', p_mime));
  return query select m.id, m.path, m.state, false;
end $$;

-- The file is in eg-uploads (the page checked the upload answer).
create or replace function public.admin_media_ready(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  update public.media set state = 'ready', updated_at = now() where id = p_id;
  if not found then raise exception 'no such picture' using errcode = 'P0002'; end if;
end $$;

create or replace function public.admin_media_list(p_limit int default 200)
returns table (id uuid, path text, mime text, bytes int, width int, height int, state text, is_public boolean,
               original_name text, created_at timestamptz, used_by bigint[])
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return query select m.id, m.path, m.mime, m.bytes, m.width, m.height, m.state, m.is_public, m.original_name, m.created_at,
    coalesce((select array_agg(pm.post_id order by pm.post_id) from public.post_media pm where pm.media_id = m.id), '{}')
  from public.media m order by m.created_at desc limit least(greatest(coalesce(p_limit, 200), 1), 1000);
end $$;

-- What is out of step between the buckets and the posts. want_public true: copy
-- eg-uploads → eg-photos, then mark; false: remove from eg-photos, then mark.
-- stale: registered over an hour ago and never confirmed, or not used by any post
-- for a day — offered for clean-up, never removed by itself.
create or replace function public.admin_media_sync()
returns table (id uuid, path text, want_public boolean, is_public boolean, state text, stale boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return query select m.id, m.path, w.want, m.is_public, m.state,
    (m.state = 'pending' and m.created_at < now() - interval '1 hour')
      or (m.state = 'ready' and not exists (select 1 from public.post_media pm where pm.media_id = m.id) and m.created_at < now() - interval '1 day')
  from public.media m cross join lateral (select public.media_wanted_public(m.id) as want) w
  where (m.state = 'ready' and w.want <> m.is_public)
     or (m.state = 'pending' and m.created_at < now() - interval '1 hour')
     or (m.state = 'ready' and not exists (select 1 from public.post_media pm where pm.media_id = m.id) and m.created_at < now() - interval '1 day');
end $$;

create or replace function public.admin_media_mark(p_id uuid, p_public boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  update public.media set is_public = coalesce(p_public, false), updated_at = now() where id = p_id;
  if not found then raise exception 'no such picture' using errcode = 'P0002'; end if;
  perform public.audit('media.public', p_id::text, jsonb_build_object('public', p_public));
end $$;

-- Remove a picture's row once its files are gone. Refused while any post (also one
-- in the trash) still shows it: the page deletes files only after this says yes.
create or replace function public.admin_media_forget(p_id uuid, p_dry_run boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare m public.media;
begin
  perform public.require_admin();
  select * into m from public.media where id = p_id;
  if not found then raise exception 'no such picture' using errcode = 'P0002'; end if;
  if exists (select 1 from public.post_media pm where pm.media_id = p_id) then
    raise exception 'this picture is still used by a post' using errcode = '23503';
  end if;
  if not coalesce(p_dry_run, false) then
    delete from public.media where id = p_id;
    perform public.audit('media.delete', p_id::text, jsonb_build_object('path', m.path));
  end if;
  return m.path;
end $$;

-- ── posts, again ─────────────────────────────────────────────────────────
-- The pictures a post shows, for the visitor (public ones only) or the admin (all).
create or replace function public.post_media_json(p_post bigint, p_all boolean)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'path', m.path, 'w', m.width, 'h', m.height, 'role', pm.role,
    'position', pm.position, 'caption', pm.caption, 'alt', pm.alt, 'public', m.is_public) order by pm.role, pm.position), '[]'::jsonb)
  from public.post_media pm join public.media m on m.id = pm.media_id
  where pm.post_id = p_post and m.state = 'ready' and (p_all or m.is_public)
$$;
revoke all on function public.post_media_json(bigint, boolean) from public, anon, authenticated;

drop function if exists public.posts_list(text, int, int);
create function public.posts_list(p_kind text, p_limit int default 20, p_offset int default 0)
returns table (id bigint, kind text, title text, title_en text, body text, body_en text, image text, image_alt text,
               tag text, link text, pinned boolean, post_date date, published_at timestamptz,
               important boolean, category text, media jsonb, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.kind, p.title, p.title_en, p.body, p.body_en, p.image, p.image_alt, p.tag, p.link, p.pinned, p.post_date, p.published_at,
         p.important, p.category, public.post_media_json(p.id, false), p.updated_at
  from public.posts p
  where p.kind = p_kind and p.status = 'published' and p.deleted_at is null
  order by p.pinned desc, p.post_date desc, p.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100) offset greatest(coalesce(p_offset, 0), 0)
$$;
grant execute on function public.posts_list(text, int, int) to anon, authenticated;

drop function if exists public.admin_posts(text, text);
create function public.admin_posts(p_kind text default null, p_status text default null, p_query text default null, p_trash boolean default false)
returns table (id bigint, kind text, title text, title_en text, body text, body_en text, image text, image_alt text,
               tag text, link text, pinned boolean, status text, post_date date, created_at timestamptz, updated_at timestamptz,
               published_at timestamptz, important boolean, category text, deleted_at timestamptz, media jsonb, revision int)
language plpgsql stable security definer set search_path = public as $$
declare q text := nullif(btrim(coalesce(p_query, '')), '');
begin
  perform public.require_admin();
  return query select p.id, p.kind, p.title, p.title_en, p.body, p.body_en, p.image, p.image_alt, p.tag, p.link, p.pinned, p.status,
    p.post_date, p.created_at, p.updated_at, p.published_at, p.important, p.category, p.deleted_at, public.post_media_json(p.id, true), p.revision
  from public.posts p
  where (p_kind is null or p.kind = p_kind) and (p_status is null or p.status = p_status)
    and (case when coalesce(p_trash, false) then p.deleted_at is not null else p.deleted_at is null end)
    and (q is null or strpos(lower(p.title || ' ' || p.body || ' ' || coalesce(p.title_en, '') || ' ' || coalesce(p.tag, '')), lower(q)) > 0)
  order by p.pinned desc, p.post_date desc, p.id desc limit 500;
end $$;

-- Create (p_id null, a draft) or edit. p_media: [{id, role, position, caption, alt}] —
-- every picture the post shows, the ones inside the body included. Returns the id.
-- p_expect_revision: the revision the editor loaded; another one means the post was
-- saved elsewhere since (another tab), and the save is refused instead of overwriting.
drop function if exists public.admin_post_save(bigint, text, text, text, text, text, text, text, text, text, boolean, date);
create function public.admin_post_save(p_id bigint, p_kind text, p_title text, p_body text,
  p_title_en text default null, p_body_en text default null, p_image text default null, p_image_alt text default null,
  p_tag text default null, p_link text default null, p_pinned boolean default false, p_post_date date default null,
  p_important boolean default false, p_category text default null, p_media jsonb default '[]'::jsonb,
  p_expect_revision int default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  t text := public.clean_text(p_title);
  te text := nullif(public.clean_text(p_title_en), '');
  b text := btrim(regexp_replace(coalesce(p_body, ''), '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'));
  be text := nullif(btrim(regexp_replace(coalesce(p_body_en, ''), '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g')), '');
  img text := nullif(btrim(coalesce(p_image, '')), '');
  lnk text := nullif(btrim(coalesce(p_link, '')), '');
  tg text := nullif(btrim(coalesce(p_tag, '')), '');
  cat text := nullif(btrim(coalesce(p_category, '')), '');
  items jsonb := coalesce(p_media, '[]'::jsonb);
  it jsonb;
  ref text;
  out_id bigint;
  cur int;
begin
  perform public.require_admin();
  if p_kind not in ('notice', 'update', 'diary', 'photo') then raise exception 'bad kind' using errcode = '22023'; end if;
  if char_length(t) not between 1 and 80 then raise exception 'title must be 1-80 characters' using errcode = '22023'; end if;
  if char_length(b) > 20000 then raise exception 'body too long' using errcode = '22023'; end if;
  if be is not null and char_length(be) > 24000 then raise exception 'English body too long' using errcode = '22023'; end if;
  if not public.safe_url(img) then raise exception 'picture must be a site path or an https address' using errcode = '22023'; end if;
  if not public.safe_url(lnk) then raise exception 'link must be a site path or an https address' using errcode = '22023'; end if;
  if tg is not null and tg !~ '^[A-Za-z0-9 ._-]{1,24}$' then raise exception 'tag: letters, digits, space . _ -' using errcode = '22023'; end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 60 then raise exception 'at most 60 pictures' using errcode = '22023'; end if;
  for it in select * from jsonb_array_elements(items) loop
    if not exists (select 1 from public.media m where m.id = (it ->> 'id')::uuid and m.state = 'ready') then
      raise exception 'a picture is not uploaded yet' using errcode = '22023';
    end if;
  end loop;
  -- every ![…](media:<id>) in a body must be one of the post's pictures
  for ref in select (regexp_matches(b || ' ' || coalesce(be, ''), 'media:([0-9a-f-]{36})', 'g'))[1] loop
    if not exists (select 1 from jsonb_array_elements(items) e where e ->> 'id' = ref) then
      raise exception 'a picture in the text is missing from the post' using errcode = '22023';
    end if;
  end loop;
  if p_kind = 'photo' and img is null and not exists (select 1 from jsonb_array_elements(items) e where coalesce(e ->> 'role', 'gallery') = 'gallery') then
    raise exception 'a photo needs a picture' using errcode = '22023';
  end if;
  if p_id is null then
    insert into public.posts (kind, title, title_en, body, body_en, image, image_alt, tag, link, pinned, post_date, important, category)
    values (p_kind, t, te, b, be, img, nullif(public.clean_text(p_image_alt), ''), tg, lnk, coalesce(p_pinned, false),
            coalesce(p_post_date, (now() at time zone 'Asia/Seoul')::date), coalesce(p_important, false), cat)
    returning id into out_id;
    perform public.audit('post.create', out_id::text, jsonb_build_object('kind', p_kind, 'title', t));
  else
    select revision into cur from public.posts where id = p_id and deleted_at is null for update;
    if not found then raise exception 'no such post' using errcode = 'P0002'; end if;
    if p_expect_revision is not null and cur <> p_expect_revision then
      raise exception 'this post was changed elsewhere; reload it first' using errcode = '40001';
    end if;
    update public.posts set kind = p_kind, title = t, title_en = te, body = b, body_en = be, image = img,
      image_alt = nullif(public.clean_text(p_image_alt), ''), tag = tg, link = lnk, pinned = coalesce(p_pinned, false),
      post_date = coalesce(p_post_date, post_date), important = coalesce(p_important, false), category = cat, updated_at = now(),
      revision = revision + 1
    where id = p_id returning id into out_id;
    perform public.audit('post.update', out_id::text, jsonb_build_object('kind', p_kind, 'title', t));
  end if;
  delete from public.post_media where post_id = out_id;
  insert into public.post_media (post_id, media_id, role, position, caption, alt)
  select out_id, (e ->> 'id')::uuid, case when e ->> 'role' = 'body' then 'body' else 'gallery' end,
         least(greatest(coalesce((e ->> 'position')::int, 0), 0), 999),
         nullif(left(public.clean_text(e ->> 'caption'), 200), ''), nullif(left(public.clean_text(e ->> 'alt'), 200), '')
  from jsonb_array_elements(items) e
  on conflict (post_id, media_id) do nothing;
  return out_id;
end $$;

-- Delete = to the trash (restorable). p_purge true on a post already in the
-- trash removes it for good; its pictures stay in the library until deleted there.
drop function if exists public.admin_post_delete(bigint);
create function public.admin_post_delete(p_id bigint, p_purge boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare k text; gone timestamptz;
begin
  perform public.require_admin();
  select kind, deleted_at into k, gone from public.posts where id = p_id;
  if k is null then raise exception 'no such post' using errcode = 'P0002'; end if;
  if coalesce(p_purge, false) then
    if gone is null then raise exception 'move it to the trash first' using errcode = '22023'; end if;
    delete from public.posts where id = p_id;
    perform public.audit('post.purge', p_id::text, jsonb_build_object('kind', k));
  else
    -- already in the trash: as before (11-20), a second delete finds no such post
    if gone is not null then raise exception 'no such post' using errcode = 'P0002'; end if;
    update public.posts set deleted_at = now(), updated_at = now() where id = p_id;
    perform public.audit('post.delete', p_id::text, jsonb_build_object('kind', k));
  end if;
end $$;

create or replace function public.admin_post_restore(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  update public.posts set deleted_at = null, status = 'draft', updated_at = now() where id = p_id and deleted_at is not null;
  if not found then raise exception 'no such post in the trash' using errcode = 'P0002'; end if;
  perform public.audit('post.restore', p_id::text, null);
end $$;

-- ── the dashboard, in one call ───────────────────────────────────────────
create or replace function public.admin_dashboard()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  perform public.require_admin();
  select jsonb_build_object(
    'visits', (select to_jsonb(v) from public.visit_counts() v limit 1),
    'guestbook_pending', (select count(*) from public.guestbook_entries g where g.status = 'pending'),
    'reports_open', (select count(*) from public.guestbook_reports where status = 'open') + (select count(*) from public.star_reports where status = 'open'),
    'stars', (select count(*) from public.stars),
    'posts', (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (select p.kind || ':' || p.status as k, count(*) as n from public.posts p where p.deleted_at is null group by 1) x),
    'trash', (select count(*) from public.posts where deleted_at is not null),
    'recent', (select coalesce(jsonb_agg(x order by x.updated_at desc), '[]'::jsonb) from (
       select p.id, p.kind, p.title, p.status, p.post_date, p.updated_at from public.posts p where p.deleted_at is null order by p.updated_at desc limit 8) x),
    'media', jsonb_build_object('total', (select count(*) from public.media), 'public', (select count(*) from public.media where is_public),
       'pending', (select count(*) from public.media where state = 'pending')),
    'audit', (select coalesce(jsonb_agg(a order by a.at desc), '[]'::jsonb) from (select action, target, at from public.audit_log order by at desc limit 8) a)
  ) into r;
  return r;
end $$;

-- Everything above that an admin calls goes through require_admin(); visitors
-- keep execute on what they need (posts_list) and nothing else new.
revoke all on function public.admin_media_begin(text, text, int, int, int, text) from public, anon;
revoke all on function public.admin_media_ready(uuid) from public, anon;
revoke all on function public.admin_media_list(int) from public, anon;
revoke all on function public.admin_media_sync() from public, anon;
revoke all on function public.admin_media_mark(uuid, boolean) from public, anon;
revoke all on function public.admin_media_forget(uuid, boolean) from public, anon;
revoke all on function public.admin_posts(text, text, text, boolean) from public, anon;
revoke all on function public.admin_post_save(bigint, text, text, text, text, text, text, text, text, text, boolean, date, boolean, text, jsonb, int) from public, anon;
revoke all on function public.admin_post_delete(bigint, boolean) from public, anon;
revoke all on function public.admin_post_restore(bigint) from public, anon;
revoke all on function public.admin_dashboard() from public, anon;
grant execute on function public.admin_media_begin(text, text, int, int, int, text) to authenticated;
grant execute on function public.admin_media_ready(uuid) to authenticated;
grant execute on function public.admin_media_list(int) to authenticated;
grant execute on function public.admin_media_sync() to authenticated;
grant execute on function public.admin_media_mark(uuid, boolean) to authenticated;
grant execute on function public.admin_media_forget(uuid, boolean) to authenticated;
grant execute on function public.admin_posts(text, text, text, boolean) to authenticated;
grant execute on function public.admin_post_save(bigint, text, text, text, text, text, text, text, text, text, boolean, date, boolean, text, jsonb, int) to authenticated;
grant execute on function public.admin_post_delete(bigint, boolean) to authenticated;
grant execute on function public.admin_post_restore(bigint) to authenticated;
grant execute on function public.admin_dashboard() to authenticated;
