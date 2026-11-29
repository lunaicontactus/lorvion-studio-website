-- EUNGARAGE 2.0 — make one existing login an admin (docs/SUPABASE_SETUP.md step 5).
--
-- 1. Authentication → Users → Add user → the admin's e-mail, "Auto Confirm".
-- 2. Replace the address below with that e-mail (only here, nowhere else).
-- 3. Run this whole file in the SQL Editor. It prints the admin list.
--
-- Safe to run twice. It never creates a login and never touches another
-- table. To remove an admin later:
--   delete from public.admins where user_id = (select id from auth.users where email = '...');
do $$
declare
  v_email text := 'REPLACE_WITH_ADMIN_EMAIL';
  v_id uuid;
begin
  if v_email = 'REPLACE_WITH_ADMIN_EMAIL' or position('@' in v_email) = 0 then
    raise exception 'Put the admin''s e-mail in v_email first.';
  end if;
  select id into v_id from auth.users where lower(email) = lower(v_email);
  if v_id is null then
    raise exception 'No login with that e-mail yet: add it under Authentication → Users first.';
  end if;
  insert into public.admins (user_id, note) values (v_id, 'site admin') on conflict (user_id) do nothing;
end $$;

select a.user_id, u.email, a.note, a.created_at
from public.admins a left join auth.users u on u.id = a.user_id
order by a.created_at;
