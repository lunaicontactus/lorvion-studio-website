-- EUNGARAGE 2.0 — the admin's and the visitor's server functions, checked on the REAL server
-- (11-28), as the site calls them: as `anon`, as an ordinary signed-in user, and as the admin.
--
-- Everything happens inside ONE block that ends by raising its own result: Postgres then rolls
-- the whole block back, so no QA_TEST note, star, visit, report or audit row is left behind and
-- no real row is changed. The result comes back as the error text ("QA_RESULT {...}").
-- No e-mail, no id and no secret is put in the result.
do $$
declare
  r jsonb := '{}'::jsonb;
  admin_id uuid; other_id uuid;
  v0 bigint; v1 bigint; v2 bigint;
  gid bigint; st text; rid bigint; scode text; n int; ok boolean;
begin
  select user_id into admin_id from public.admins limit 1;
  select id into other_id from auth.users where id <> admin_id limit 1;
  r := r || jsonb_build_object('setup', jsonb_build_object('admin_present', admin_id is not null, 'other_user_present', other_id is not null));

  -- ── a visitor (anon) ──
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.jwt.claim.sub', '', true);
  select total into v0 from public.visit_counts();
  perform public.visit_hit('QA_TEST-visitor-0001');
  select total into v1 from public.visit_counts();
  perform public.visit_hit('QA_TEST-visitor-0001');
  select total into v2 from public.visit_counts();
  r := r || jsonb_build_object('visit_counts_once_per_day', v1 = v0 + 1 and v2 = v1);

  select g.id, g.status into gid, st from public.guestbook_submit('QA_TEST', 'QA_TEST 방명록 실서버 검증 메모', 'star', 'QA_TEST-client-0001') g;
  r := r || jsonb_build_object('guestbook_submit_pending', st = 'pending');
  r := r || jsonb_build_object('guestbook_hidden_before_approval', not exists (select 1 from public.guestbook_list(null, 50) l where l.id = gid));
  r := r || jsonb_build_object('guestbook_mine_shows_pending', exists (select 1 from public.guestbook_mine('QA_TEST-client-0001') m where m.id = gid and m.status = 'pending'));

  ok := false;
  begin perform public.admin_guestbook('pending', 5); exception when others then ok := sqlstate = '42501'; end;
  r := r || jsonb_build_object('anon_blocked_from_admin_guestbook', ok);
  ok := false;
  begin perform public.admin_star_issue('QA_TEST', 'x'); exception when others then ok := sqlstate = '42501'; end;
  r := r || jsonb_build_object('anon_blocked_from_star_issue', ok);
  ok := false;
  begin select count(*) into n from public.guestbook_entries; ok := n = 0; exception when others then ok := sqlstate = '42501'; end;
  r := r || jsonb_build_object('anon_cannot_read_guestbook_table', ok);
  ok := false;
  begin select count(*) into n from public.admins; ok := n = 0; exception when others then ok := sqlstate = '42501'; end;
  r := r || jsonb_build_object('anon_cannot_read_admins_table', ok);
  ok := false;
  begin select count(*) into n from public.audit_log; ok := n = 0; exception when others then ok := sqlstate = '42501'; end;
  r := r || jsonb_build_object('anon_cannot_read_audit_log', ok);
  execute 'reset role';

  -- ── an ordinary signed-in user who is not the admin ──
  if other_id is not null then
    execute 'set local role authenticated';
    perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', other_id)::text, true);
    perform set_config('request.jwt.claim.sub', other_id::text, true);
    ok := false;
    begin perform public.admin_guestbook('pending', 5); exception when others then ok := sqlstate = '42501'; end;
    r := r || jsonb_build_object('signed_in_non_admin_blocked', ok, 'non_admin_is_admin_false', not public.is_admin());
    execute 'reset role';
  end if;

  -- ── the admin ──
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', admin_id)::text, true);
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  r := r || jsonb_build_object('admin_is_admin', public.is_admin());
  r := r || jsonb_build_object('admin_sees_pending', exists (select 1 from public.admin_guestbook('pending', 50) g where g.id = gid));
  perform public.admin_guestbook_set(gid, 'approved');
  perform public.admin_guestbook_reply(gid, 'QA_TEST 관리자 답글');
  execute 'reset role';

  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.jwt.claim.sub', '', true);
  r := r || jsonb_build_object('approved_note_is_public_with_reply', exists (select 1 from public.guestbook_list(null, 50) l where l.id = gid and l.reply = 'QA_TEST 관리자 답글'));
  perform public.guestbook_report(gid, 'QA_TEST 신고 검증', 'QA_TEST-client-0002');
  execute 'reset role';

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', admin_id)::text, true);
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  select a.report_id into rid from public.admin_reports('open', 50) a where a.kind = 'guestbook' and a.target = gid::text limit 1;
  r := r || jsonb_build_object('report_reaches_admin', rid is not null);
  perform public.admin_report_resolve('guestbook', rid, 'hide');
  r := r || jsonb_build_object('report_hide_sets_hidden', exists (select 1 from public.admin_guestbook(null, 100) g where g.id = gid and g.status = 'hidden'));
  execute 'reset role';
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  r := r || jsonb_build_object('hidden_note_not_public', not exists (select 1 from public.guestbook_list(null, 50) l where l.id = gid));
  execute 'reset role';

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', admin_id)::text, true);
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  perform public.admin_guestbook_delete(gid);
  r := r || jsonb_build_object('guestbook_delete', not exists (select 1 from public.admin_guestbook(null, 200) g where g.id = gid));

  select s.code into scode from public.admin_star_issue('QATEST별', 'QA_TEST 후원별 실서버 검증') s;
  r := r || jsonb_build_object('star_issue', scode is not null);
  execute 'reset role';
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  r := r || jsonb_build_object('star_on_public_sky', exists (select 1 from public.stars_list() s where s.code = scode));
  r := r || jsonb_build_object('star_search_by_name', exists (select 1 from public.star_find('qatest') s where s.code = scode));
  -- star_find drops % _ \ from what is typed (they would be LIKE wildcards), so a name
  -- with one of them is found by its code, not its name: the test star's name has none.
  r := r || jsonb_build_object('star_search_by_code', exists (select 1 from public.star_find(scode) s where s.code = scode));
  execute 'reset role';
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', admin_id)::text, true);
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  perform public.admin_star_delete(scode);
  r := r || jsonb_build_object('star_delete', not exists (select 1 from public.admin_stars() s where s.code = scode));
  r := r || jsonb_build_object('admin_visits_readable', (select count(*) from public.admin_visits(14)) >= 0);
  r := r || jsonb_build_object('audit_log_records', (select jsonb_agg(distinct a.action) from public.admin_audit(50) a where a.actor = admin_id and a.at > now() - interval '5 minutes'));
  execute 'reset role';

  raise exception 'QA_RESULT %', r::text;
end $$;
