// Local tests for supabase/migrations on an embedded Postgres 17.
//
// Supabase's own pieces the schema relies on are shimmed the way Supabase
// defines them: the `anon` / `authenticated` roles PostgREST switches to, and
// auth.uid() reading the JWT `sub` claim from `request.jwt.claim.sub`.
// Every call below is made AS those roles, so a missing grant or an RLS hole
// fails here exactly as it would through the REST API.
//
//   cd supabase && npm test
import EmbeddedPostgres from 'embedded-postgres'
import pg from 'pg'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { asRole, migrate } from '../local/pg.mjs'

const dir = mkdtempSync(join(tmpdir(), 'eg-pg-'))
const port = 54329
const db = new EmbeddedPostgres({ databaseDir: dir, user: 'postgres', password: 'postgres', port, persistent: false, onLog: () => {} })

let passed = 0
const failures = []
async function check(name, fn) {
  try {
    await fn()
    passed++
    console.log(`PASS  ${name}`)
  } catch (e) {
    failures.push(name)
    console.log(`FAIL  ${name}\n      ${e.message}`)
  }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg) }

const ADMIN = '00000000-0000-4000-8000-00000000a001'
const USER = '00000000-0000-4000-8000-00000000b002'

await db.initialise()
await db.start()
const client = new pg.Client({ host: 'localhost', port, user: 'postgres', password: 'postgres', database: 'postgres' })
await client.connect()

try {
  // ── Supabase shims (roles, auth.uid(), default grants) and migrations ──
  await migrate(client, (m) => console.log(m))
  await client.query(`insert into public.admins (user_id, note) values ('${ADMIN}', 'test admin')`)

  // Run `sql` as a role, optionally signed in as `uid`, with request headers.
  const as = (role, sql, params = [], o = {}) => asRole(client, role, sql, params, o)
  const fails = async (p, code) => {
    try { await p } catch (e) { if (!code || e.code === code) return e; throw new Error(`expected ${code}, got ${e.code}: ${e.message}`) }
    throw new Error(`expected an error${code ? ' ' + code : ''}`)
  }
  const anon = (sql, params, o) => as('anon', sql, params, o)
  const admin = (sql, params) => as('authenticated', sql, params, { uid: ADMIN })
  const user = (sql, params) => as('authenticated', sql, params, { uid: USER })

  await check('the browser cannot read or write any table directly', async () => {
    for (const t of ['guestbook_entries', 'guestbook_reports', 'visits', 'stars', 'admins', 'audit_log', 'site_settings', 'rate_limits']) {
      await fails(anon(`select * from public.${t}`), '42501')
      await fails(user(`select * from public.${t}`), '42501')
    }
    await fails(anon(`insert into public.stars (code, name, x, y) values ('X', 'x', 0.5, 0.5)`), '42501')
  })

  await check('internal helpers are not callable from the site', async () => {
    for (const f of ['setting(\'hash_salt\')', 'client_hash(\'x\')', 'rate_ok(\'x\', 1, interval \'1 minute\')', 'star_code()', 'star_place()', 'audit(\'a\', \'b\', null)']) {
      await fails(anon(`select public.${f}`), '42501')
    }
  })

  let firstId
  await check('a note is held for review and is not public until approved', async () => {
    const r = await anon(`select * from public.guestbook_submit($1, $2, $3, $4)`, ['별별', '은가라지 분위기 너무 좋아요', 'star', 'client-aaaaaaaa'])
    assert(r.rows[0].status === 'pending', `status ${r.rows[0].status}`)
    firstId = Number(r.rows[0].id)
    const list = await anon(`select * from public.guestbook_list()`)
    assert(list.rows.length === 0, 'pending note is listed')
    await admin(`select public.admin_guestbook_set($1, 'approved')`, [firstId])
    const after = await anon(`select * from public.guestbook_list()`)
    assert(after.rows.length === 1 && after.rows[0].nickname === '별별', 'approved note not listed')
    assert(!('author_hash' in after.rows[0]), 'author hash leaks')
  })

  await check('input is validated: lengths, stickers, links, control characters', async () => {
    await fails(anon(`select * from public.guestbook_submit('', 'hi', 'star', 'client-bbbbbbbb')`), '22023')
    await fails(anon(`select * from public.guestbook_submit('a', $1, 'star', 'client-bbbbbbbb')`, ['x'.repeat(201)]), '22023')
    await fails(anon(`select * from public.guestbook_submit('a', 'hi', 'bomb', 'client-bbbbbbbb')`), '22023')
    await fails(anon(`select * from public.guestbook_submit('a', 'see https://spam.example', 'star', 'client-bbbbbbbb')`), '22023')
    const r = await anon(`select * from public.guestbook_submit($1, $2, 'heart', 'client-bbbbbbbb')`, ['  루나\u0007링  ', '<script>alert(1)</script>'])
    const row = (await admin(`select * from public.admin_guestbook('pending')`)).rows.find((x) => Number(x.id) === Number(r.rows[0].id))
    assert(row.nickname === '루나링', `nickname not cleaned: ${JSON.stringify(row.nickname)}`)
    // Stored as text; the page escapes on output (test/guestbook.test.ts).
    assert(row.message === '<script>alert(1)</script>', 'message changed')
  })

  await check('a double click is not two notes', async () => {
    await anon(`select * from public.guestbook_submit('c', '두 번 누름', 'moon', 'client-cccccccc')`)
    await fails(anon(`select * from public.guestbook_submit('c', '두 번 누름', 'moon', 'client-cccccccc')`), '23505')
  })

  await check('three notes per browser per ten minutes, then a polite refusal', async () => {
    for (let i = 0; i < 3; i++) await anon(`select * from public.guestbook_submit('d', $1, 'paw', 'client-dddddddd')`, [`메시지 ${i}`])
    await fails(anon(`select * from public.guestbook_submit('d', '네 번째', 'paw', 'client-dddddddd')`), '53400')
    // The forwarded address wins over the browser id, so a new id is no way round it.
    for (let i = 0; i < 3; i++) await anon(`select * from public.guestbook_submit('e', $1, 'paw', $2)`, [`m${i}`, `client-e${i}eeeeeee`], { headers: { 'x-forwarded-for': '203.0.113.9' } })
    await fails(anon(`select * from public.guestbook_submit('e', 'm3', 'paw', 'client-e3eeeeeee')`, [], { headers: { 'x-forwarded-for': '203.0.113.9' } }), '53400')
  })

  await check('three different reports hide a note until an admin looks', async () => {
    await anon(`select public.guestbook_report($1, '스팸', 'client-r1rrrrrr')`, [firstId])
    await anon(`select public.guestbook_report($1, '스팸', 'client-r1rrrrrr')`, [firstId]) // same reporter twice = once
    await anon(`select public.guestbook_report($1, '스팸', 'client-r2rrrrrr')`, [firstId])
    assert((await anon(`select * from public.guestbook_list()`)).rows.length === 1, 'hidden after two reporters')
    await anon(`select public.guestbook_report($1, '스팸', 'client-r3rrrrrr')`, [firstId])
    assert((await anon(`select * from public.guestbook_list()`)).rows.length === 0, 'still listed after three reporters')
    await admin(`select public.admin_guestbook_set($1, 'approved')`, [firstId])
  })

  await check('only admins moderate; signed-in visitors and anon cannot', async () => {
    await fails(user(`select * from public.admin_guestbook('pending')`), '42501')
    await fails(user(`select public.admin_guestbook_set($1, 'hidden')`, [firstId]), '42501')
    await fails(anon(`select * from public.admin_guestbook('pending')`), '42501')
    await fails(anon(`select public.admin_star_issue('x', null)`), '42501')
    assert((await user(`select public.is_admin() as a`)).rows[0].a === false, 'user is admin')
    assert((await admin(`select public.is_admin() as a`)).rows[0].a === true, 'admin is not admin')
  })

  await check('an admin reply shows under the note and is kept apart from it', async () => {
    await admin(`select public.admin_guestbook_reply($1, '고마워요! 또 놀러 와요 ♡')`, [firstId])
    const row = (await anon(`select * from public.guestbook_list()`)).rows[0]
    assert(row.reply === '고마워요! 또 놀러 와요 ♡' && row.reply_at, 'reply missing')
    assert(row.message === '은가라지 분위기 너무 좋아요', 'reply overwrote the note')
  })

  await check('the list pages newest first and caps its page size', async () => {
    const ids = (await admin(`select id from public.admin_guestbook('pending', 200)`)).rows.map((r) => Number(r.id))
    for (const id of ids) await admin(`select public.admin_guestbook_set($1, 'approved')`, [id])
    const all = (await anon(`select * from public.guestbook_list(null, 1000)`)).rows
    assert(all.length <= 50, 'page size not capped')
    const p1 = (await anon(`select * from public.guestbook_list(null, 3)`)).rows
    const p2 = (await anon(`select * from public.guestbook_list($1, 3)`, [p1[2].id])).rows
    assert(Number(p1[0].id) > Number(p1[1].id) && Number(p2[0].id) < Number(p1[2].id), 'not newest first / not paged')
  })

  await check('with moderation off a note is public at once (admin switch, audited)', async () => {
    await fails(user(`select public.admin_setting('guestbook_moderation', 'off')`), '42501')
    await admin(`select public.admin_setting('guestbook_moderation', 'off')`)
    const r = await anon(`select * from public.guestbook_submit('f', '바로 보여요', 'flower', 'client-ffffffff')`)
    assert(r.rows[0].status === 'approved', 'not approved directly')
    await admin(`select public.admin_setting('guestbook_moderation', 'on')`)
    await fails(admin(`select public.admin_setting('hash_salt', 'x')`), '22023')
  })

  await check('visits: one per browser per day, nothing personal stored', async () => {
    const a = (await anon(`select * from public.visit_hit('visitor-1111aaaa')`)).rows[0]
    const b = (await anon(`select * from public.visit_hit('visitor-1111aaaa')`)).rows[0]
    const c = (await anon(`select * from public.visit_hit('visitor-2222bbbb')`)).rows[0]
    assert(Number(a.today) === 1 && Number(b.today) === 1 && Number(c.today) === 2, `today ${a.today}/${b.today}/${c.today}`)
    assert(Number(c.total) === 2, `total ${c.total}`)
    await fails(anon(`select * from public.visit_hit('short')`), '22023')
    const stored = (await client.query(`select visitor_hash from public.visits`)).rows
    assert(stored.every((r) => /^[0-9a-f]{64}$/.test(r.visitor_hash) && !r.visitor_hash.includes('visitor')), 'raw id stored')
  })

  const codes = []
  await check('stars: issued by an admin, unique codes, fixed places that do not overlap', async () => {
    for (let i = 0; i < 40; i++) {
      const r = (await admin(`select * from public.admin_star_issue($1, $2, 'pink', 2)`, [`테스트별 ${i}`, i % 2 ? '응원해요' : null])).rows[0]
      codes.push(r.code)
      assert(/^STAR-[A-HJ-NP-Z2-9]{6}$/.test(r.code), `code ${r.code}`)
    }
    assert(new Set(codes).size === 40, 'duplicate codes')
    const list = (await anon(`select * from public.stars_list()`)).rows
    assert(list.length === 40, `listed ${list.length}`)
    assert(list.every((s) => s.x >= 0 && s.x <= 1 && s.y >= 0 && s.y <= 1), 'off the sky')
    let min = 1
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) min = Math.min(min, Math.hypot(list[i].x - list[j].x, list[i].y - list[j].y))
    assert(min >= 0.028 - 1e-6, `stars overlap: ${min.toFixed(3)}`)
    assert(!('support_ref' in list[0]) && !('status' in list[0]), 'private columns leak')
    const again = (await anon(`select * from public.stars_list()`)).rows
    assert(again.every((s, k) => s.x === list[k].x && s.y === list[k].y), 'places changed between reads')
  })

  await check('stars: find by code or name; wildcards do nothing', async () => {
    const byCode = (await anon(`select * from public.star_find($1)`, [codes[3].toLowerCase()])).rows
    assert(byCode.length === 1 && byCode[0].code === codes[3], 'code search')
    const byName = (await anon(`select * from public.star_find('테스트별 1')`)).rows
    assert(byName.length >= 1 && byName.every((s) => s.name.startsWith('테스트별 1')), 'name search')
    assert((await anon(`select * from public.star_find('%')`)).rows.length === 0, '% matched everything')
    assert((await anon(`select * from public.star_find('_')`)).rows.length === 0, '_ matched everything')
    assert((await anon(`select * from public.star_find('')`)).rows.length === 0, 'empty matched')
  })

  await check('stars: hidden or private stars are not shown; edits and deletes are audited', async () => {
    await admin(`select public.admin_star_update($1, '숨긴 별', null, 'hidden', true)`, [codes[0]])
    await admin(`select public.admin_star_update($1, '비공개 별', null, 'approved', false)`, [codes[1]])
    await admin(`select public.admin_star_delete($1)`, [codes[2]])
    const list = (await anon(`select code from public.stars_list()`)).rows.map((r) => r.code)
    assert(!list.includes(codes[0]) && !list.includes(codes[1]) && !list.includes(codes[2]) && list.length === 37, 'not filtered')
    assert((await anon(`select * from public.star_find($1)`, [codes[1]])).rows.length === 0, 'private star findable')
    const audit = (await admin(`select * from public.admin_audit(500)`)).rows.map((r) => r.action)
    for (const a of ['star.issue', 'star.update', 'star.delete', 'guestbook.status', 'guestbook.reply', 'setting']) assert(audit.includes(a), `no audit for ${a}`)
    await fails(anon(`select * from public.admin_audit()`), '42501')
    await fails(user(`select * from public.admin_audit()`), '42501')
  })

  await check('stars: one support reference, one star (no double issue)', async () => {
    await admin(`select * from public.admin_star_issue('후원 별', null, 'gold', 1, 'supporter', true, 'test-ref-001')`)
    await fails(admin(`select * from public.admin_star_issue('후원 별 2', null, 'gold', 1, 'supporter', true, 'test-ref-001')`), '23505')
    await fails(admin(`select * from public.admin_star_issue('너무 큰 별', null, 'gold', 9)`), '23514')
  })

  await check('stars: reports are recorded once per browser, unknown codes refused', async () => {
    await anon(`select public.star_report($1, '부적절', 'client-sr11111')`, [codes[5]])
    await anon(`select public.star_report($1, '부적절', 'client-sr11111')`, [codes[5]])
    const n = (await admin(`select * from public.admin_stars()`)).rows.find((s) => s.code === codes[5]).reports
    assert(Number(n) === 1, `reports ${n}`)
    await fails(anon(`select public.star_report('STAR-NOPE00', 'x', 'client-sr11111')`), 'P0002')
  })
  // ── 20261120000001: admin content, review, delete requests, star styles ──

  await check('new tables are closed to the browser too', async () => {
    for (const t of ['posts', 'studio_status', 'game_overrides', 'character_lines']) {
      await fails(anon(`select * from public.${t}`), '42501')
      await fails(user(`select * from public.${t}`), '42501')
    }
    await fails(anon(`insert into public.posts (kind, title, status) values ('notice', 'x', 'published')`), '42501')
    for (const f of ['owner_hash(\'client-xxxxxxxx\')', 'spam_reason(\'x\')', 'safe_url(\'/x\')', 'star_spot_ok(0.5, 0.5, null)', 'support_verify(\'x\')', 'star_min_gap()', 'require_admin()']) {
      await fails(anon(`select public.${f}`), '42501')
    }
  })

  // The whole surface, from the catalogue: what anon may execute is exactly
  // the public list, and every admin_* function refuses anon AND a signed-in
  // visitor who is not in `admins` — called for real, with null arguments.
  await check('anon and a signed-in non-admin cannot call ANY admin function', async () => {
    const fns = (await client.query(`
      select p.oid, p.proname, pg_get_function_identity_arguments(p.oid) as args,
             coalesce((select array_agg(format_type(t, null) order by i) from unnest(p.proargtypes) with ordinality as a(t, i)), '{}') as types,
             has_function_privilege('anon', p.oid, 'execute') as anon_x
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`)).rows
    const PUBLIC_OK = new Set(['guestbook_list', 'guestbook_submit', 'guestbook_report', 'guestbook_mine', 'guestbook_delete_request',
      'visit_counts', 'visit_hit', 'stars_list', 'star_find', 'star_report', 'posts_list', 'status_current', 'game_overrides_list',
      'character_lines_list', 'clean_text'])
    const anonCan = fns.filter((f) => f.anon_x).map((f) => f.proname).sort()
    assert(anonCan.every((n) => PUBLIC_OK.has(n)) && anonCan.length === PUBLIC_OK.size, `anon can execute: ${anonCan.join(', ')}`)
    const admins = fns.filter((f) => f.proname.startsWith('admin_'))
    assert(admins.length >= 30, `only ${admins.length} admin functions found`)
    for (const f of admins) {
      const call = `select * from public.${f.proname}(${f.types.map((t) => `null::${t}`).join(', ')})`
      await fails(anon(call), '42501')
      await fails(user(call), '42501')
    }
    await fails(user(`select public.require_admin()`), '42501')
  })

  // supabase/checks/security_audit.sql is what the owner runs in the real
  // project's SQL Editor: it must pass here first, on the same migrations.
  await check('the production security audit (supabase/checks/security_audit.sql): every row ok', async () => {
    await client.query(`create table if not exists auth.users (id uuid primary key, email text)`)
    await client.query(`insert into auth.users (id, email) values ('${ADMIN}', 'admin@eungarage.local') on conflict do nothing`)
    const sql = readFileSync(new URL('../checks/security_audit.sql', import.meta.url), 'utf8')
    const rows = (await client.query(sql)).rows
    assert(rows.length === 12, `${rows.length} audit rows`)
    const bad = rows.filter((r) => r.ok !== true)
    assert(bad.length === 0, bad.map((r) => `#${r.n} ${r.check_name}: ${r.detail}`).join(' | '))
    // and it really catches things: open a table to anon, the audit says so
    await client.query('begin')
    await client.query('grant select on public.stars to anon')
    const caught = (await client.query(sql)).rows.find((r) => r.n === 3)
    await client.query('rollback')
    assert(caught.ok === false && caught.detail.includes('stars'), JSON.stringify(caught))
  })

  let mine
  await check('guestbook: a visitor sees their own pending note; others cannot see or touch it', async () => {
    const r = (await anon(`select * from public.guestbook_submit('모모팬', '내 편지는 어디에?', 'ribbon', 'client-owner001')`)).rows[0]
    mine = Number(r.id)
    const own = (await anon(`select * from public.guestbook_mine('client-owner001')`)).rows
    assert(own.length === 1 && Number(own[0].id) === mine && own[0].status === 'pending' && own[0].delete_requested === false, JSON.stringify(own))
    assert(!('owner_hash' in own[0]) && !('author_hash' in own[0]), 'hash leaks')
    assert((await anon(`select * from public.guestbook_mine('client-other001')`)).rows.length === 0, 'another browser sees it')
    await fails(anon(`select * from public.guestbook_mine('short')`), '22023')
    assert((await anon(`select public.guestbook_delete_request($1, 'client-other001') as ok`, [mine])).rows[0].ok === false, 'another browser asked for deletion')
  })

  await check('guestbook: "delete my note" hides it at once, the admin sees the request and deletes', async () => {
    await admin(`select public.admin_guestbook_set($1, 'approved')`, [mine])
    assert((await anon(`select id from public.guestbook_list(null, 50)`)).rows.some((x) => Number(x.id) === mine), 'not public after approval')
    assert((await anon(`select public.guestbook_delete_request($1, 'client-owner001') as ok`, [mine])).rows[0].ok === true, 'owner request refused')
    assert(!(await anon(`select id from public.guestbook_list(null, 50)`)).rows.some((x) => Number(x.id) === mine), 'still public after the request')
    assert((await anon(`select * from public.guestbook_mine('client-owner001')`)).rows[0].delete_requested === true, 'request not shown to owner')
    await fails(anon(`select public.guestbook_report($1, 'x', 'client-rrrr0001')`, [mine]), 'P0002')
    const req = (await admin(`select * from public.admin_guestbook('delete_requested')`)).rows
    assert(req.length === 1 && Number(req[0].id) === mine && req[0].delete_requested, 'admin does not see the request')
    await admin(`select public.admin_guestbook_delete($1)`, [mine])
    assert((await anon(`select * from public.guestbook_mine('client-owner001')`)).rows.length === 0, 'not deleted')
  })

  await check('guestbook: one browser id is limited even from many addresses', async () => {
    for (let i = 0; i < 3; i++) await anon(`select * from public.guestbook_submit('g', $1, 'star', 'client-gggggggg')`, [`주소 ${i}`], { headers: { 'x-forwarded-for': `198.51.100.${i + 1}` } })
    await fails(anon(`select * from public.guestbook_submit('g', '주소 3', 'star', 'client-gggggggg')`, [], { headers: { 'x-forwarded-for': '198.51.100.9' } }), '53400')
  })

  await check('guestbook: delete requests are rate limited', async () => {
    for (let i = 0; i < 10; i++) assert((await anon(`select public.guestbook_delete_request(999999, 'client-delspam1') as ok`)).rows[0].ok === false, 'found a missing note')
    await fails(anon(`select public.guestbook_delete_request(999999, 'client-delspam1')`), '53400')
  })

  await check('guestbook: spam checks — e-mail, phone, bare domains, repeats, admin word list, copy-paste across browsers', async () => {
    const no = (msg, client) => fails(anon(`select * from public.guestbook_submit('s', $1, 'star', $2)`, [msg, client]), '22023')
    await no('메일 주세요 someone@example.com', 'client-spam0001')
    await no('연락 010-1234-5678', 'client-spam0002')
    await no('여기로 오세요 spam-site.xyz 최고', 'client-spam0003')
    await no('a'.repeat(25), 'client-spam0004')
    await fails(anon(`select * from public.guestbook_submit('lunai.app', '닉네임에 링크', 'star', 'client-spam0005')`), '22023')
    // ordinary Korean laughter and numbers are fine
    await anon(`select * from public.guestbook_submit('웃음', 'ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ 1.5배 귀여워요', 'star', 'client-spam0006')`)
    await fails(user(`select public.admin_setting('spam_words', '광고')`), '42501')
    await admin(`select public.admin_setting('spam_words', '광고, 대출')`)
    await no('싼 대출 해드려요', 'client-spam0007')
    await admin(`select public.admin_setting('spam_words', '')`)
    await anon(`select * from public.guestbook_submit('a', '똑같은 말 복사', 'star', 'client-copy0001')`)
    await anon(`select * from public.guestbook_submit('b', '똑같은 말 복사', 'star', 'client-copy0002')`)
    await fails(anon(`select * from public.guestbook_submit('c', '똑같은 말 복사', 'star', 'client-copy0003')`), '23505')
    const s = (await admin(`select * from public.admin_settings()`)).rows.map((r) => r.key)
    assert(s.includes('spam_words') && !s.includes('hash_salt'), `settings: ${s}`)
  })

  await check('reports: reviewed in one list; dismiss brings back a note that reports hid', async () => {
    const id = Number((await anon(`select * from public.guestbook_submit('신고될', '리뷰 테스트', 'moon', 'client-review01')`)).rows[0].id)
    await admin(`select public.admin_guestbook_set($1, 'approved')`, [id])
    for (const c of ['client-rv000001', 'client-rv000002', 'client-rv000003']) await anon(`select public.guestbook_report($1, '이상해요', $2)`, [id, c])
    let row = (await admin(`select * from public.admin_guestbook(null, 200)`)).rows.find((r) => Number(r.id) === id)
    assert(row.status === 'hidden' && row.auto_hidden && Number(row.open_reports) === 3, JSON.stringify(row))
    const open = (await admin(`select * from public.admin_reports('open')`)).rows.filter((r) => r.kind === 'guestbook' && r.target === String(id))
    assert(open.length === 3 && open[0].reason === '이상해요', `open ${open.length}`)
    await fails(user(`select public.admin_report_resolve('guestbook', $1, 'dismiss')`, [open[0].report_id]), '42501')
    await admin(`select public.admin_report_resolve('guestbook', $1, 'dismiss')`, [open[0].report_id])
    row = (await admin(`select * from public.admin_guestbook(null, 200)`)).rows.find((r) => Number(r.id) === id)
    assert(row.status === 'approved' && !row.auto_hidden && Number(row.open_reports) === 0, `after dismiss ${JSON.stringify(row)}`)
    assert((await admin(`select * from public.admin_reports('dismissed')`)).rows.filter((r) => r.target === String(id)).length === 3, 'not all dismissed')
    // dismissed reports do not count again; a fresh report can still be hidden on review
    await anon(`select public.guestbook_report($1, '다시', 'client-rv000004')`, [id])
    assert((await anon(`select id from public.guestbook_list(null, 50)`)).rows.some((x) => Number(x.id) === id), 'old reports counted again')
    const rid = (await admin(`select * from public.admin_reports('open')`)).rows.find((r) => r.target === String(id)).report_id
    await admin(`select public.admin_report_resolve('guestbook', $1, 'hide')`, [rid])
    assert(!(await anon(`select id from public.guestbook_list(null, 50)`)).rows.some((x) => Number(x.id) === id), 'hide did not hide')
    await fails(admin(`select public.admin_report_resolve('guestbook', $1, 'nuke')`, [rid]), '22023')
    const audit = (await admin(`select * from public.admin_audit(500)`)).rows.map((r) => r.action)
    assert(audit.includes('report.dismiss') && audit.includes('report.hide'), 'report decisions not audited')
  })

  const sky = []
  await check('stars: pending until approved; styles (shape, colour) shown publicly; support source refused', async () => {
    const p = (await admin(`select * from public.admin_star_issue('대기 별', '곧 떠요', 'mint', 1, 'event', true, null, 'heart', 'admin', 'pending')`)).rows[0]
    sky.push(p.code)
    assert(!(await anon(`select code from public.stars_list()`)).rows.some((s) => s.code === p.code), 'pending star listed')
    await admin(`select public.admin_star_update($1, '뜬 별', '떴어요', 'approved', true)`, [p.code])
    const shown = (await anon(`select * from public.stars_list()`)).rows.find((s) => s.code === p.code)
    assert(shown && shown.name === '뜬 별' && shown.shape === 'heart' && shown.color === 'mint', JSON.stringify(shown))
    await admin(`select public.admin_star_style($1, 'lavender', 'ribbon', 3)`, [p.code])
    const styled = (await anon(`select * from public.stars_list()`)).rows.find((s) => s.code === p.code)
    assert(styled.shape === 'ribbon' && styled.color === 'lavender' && styled.grade === 3, 'style not saved')
    await fails(admin(`select public.admin_star_style($1, 'lavender', 'skull', 3)`, [p.code]), '23514')
    await fails(admin(`select * from public.admin_star_issue('후원 별', null, 'gold', 1, 'supporter', true, 'pay-123', 'star', 'support')`), '0A000')
    await fails(admin(`select public.admin_star_update($1, '', null, 'approved', true)`, [p.code]), '22023')
    const a = (await admin(`select * from public.admin_stars()`)).rows.find((s) => s.code === p.code)
    assert(a.source === 'admin' && a.shape === 'ribbon' && typeof a.x === 'number', 'admin list missing fields')
  })

  await check('stars: a chosen place must keep the minimum distance; moves are checked the same way', async () => {
    const a = (await admin(`select * from public.admin_star_issue('자리 별', null, 'sky', 1, 'event', true, null, 'star', 'admin', 'approved', 0.5, 0.9)`)).rows[0]
    sky.push(a.code)
    assert(Math.abs(a.x - 0.5) < 1e-6 && Math.abs(a.y - 0.9) < 1e-6, 'place not kept')
    await fails(admin(`select * from public.admin_star_issue('겹친 별', null, 'sky', 1, 'event', true, null, 'star', 'admin', 'approved', 0.51, 0.9)`), '23505')
    await fails(admin(`select * from public.admin_star_issue('밖 별', null, 'sky', 1, 'event', true, null, 'star', 'admin', 'approved', 1.5, 0.9)`), '22023')
    const b = (await admin(`select * from public.admin_star_issue('옆 별', null, 'sky', 1, 'event', true, null, 'star', 'admin', 'approved', 0.6, 0.9)`)).rows[0]
    sky.push(b.code)
    await fails(admin(`select public.admin_star_move($1, 0.505, 0.9)`, [b.code]), '23505')
    await admin(`select public.admin_star_move($1, 0.6, 0.95)`, [b.code])
    await admin(`select public.admin_star_move($1, 0.6, 0.95)`, [b.code]) // its own place is not "another star"
  })

  await check('stars: two independent sessions see the same star at the same place; concurrent issues never overlap', async () => {
    const c2 = new pg.Client({ host: 'localhost', port, user: 'postgres', password: 'postgres', database: 'postgres' })
    const c3 = new pg.Client({ host: 'localhost', port, user: 'postgres', password: 'postgres', database: 'postgres' })
    await c2.connect()
    await c3.connect()
    try {
      // two admins issuing at the same moment, on two connections
      const issue = (c, i) => asRole(c, 'authenticated', `select * from public.admin_star_issue($1, null, 'white', 1, 'event')`, [`동시 별 ${i}`], { uid: ADMIN })
      // one transaction at a time per connection, the two connections side by side
      const chain = async (c, from) => { for (let i = from; i < from + 12; i++) await issue(c, i) }
      await Promise.all([chain(c2, 0), chain(c3, 100)])
      const v1 = (await asRole(c2, 'anon', `select code, x, y from public.stars_list()`)).rows
      const v2 = (await asRole(c3, 'anon', `select code, x, y from public.stars_list()`)).rows
      assert(v1.length === v2.length && v1.length > 50, `sessions disagree: ${v1.length} vs ${v2.length}`)
      const m2 = new Map(v2.map((s) => [s.code, s]))
      assert(v1.every((s) => m2.get(s.code)?.x === s.x && m2.get(s.code)?.y === s.y), 'a star is somewhere else for the other session')
      for (const code of sky) assert(m2.has(code), `${code} missing`)
      const all = (await client.query(`select x, y from public.stars`)).rows
      let min = 1
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) min = Math.min(min, Math.hypot(all[i].x - all[j].x, all[i].y - all[j].y))
      assert(min >= 0.03 - 1e-6, `two stars ${min.toFixed(4)} apart`)
    } finally {
      await c2.end()
      await c3.end()
    }
  })

  await check('stars: issuance history keeps every step, even after a delete; star reports are reviewed', async () => {
    const code = sky[0]
    await anon(`select public.star_report($1, '이름이 이상해요', 'client-sr22222')`, [code])
    const rep = (await admin(`select * from public.admin_reports('open')`)).rows.find((r) => r.kind === 'star' && r.target === code)
    assert(rep && rep.reason === '이름이 이상해요', 'star report not listed')
    await admin(`select public.admin_report_resolve('star', $1, 'hide')`, [rep.report_id])
    assert(!(await anon(`select code from public.stars_list()`)).rows.some((s) => s.code === code), 'reported star not hidden')
    await admin(`select public.admin_star_delete($1)`, [code])
    const h = (await admin(`select * from public.admin_star_history($1)`, [code])).rows.map((r) => r.action)
    for (const a of ['star.issue', 'star.update', 'star.style', 'star.hide', 'star.delete']) assert(h.includes(a), `history lacks ${a}: ${h}`)
    const all = (await admin(`select * from public.admin_star_history(null, 500)`)).rows
    assert(all.every((r) => r.action.startsWith('star.')) && all.length > 40, 'history mixes other actions')
  })

  await check('posts (notice / update / diary / photo): only published rows are public; edits audited', async () => {
    const id = Number((await admin(`select public.admin_post_save(null, 'notice', $1, $2) as id`, ['점검 안내', '토요일 밤에 잠깐 쉬어요.\n금방 돌아와요.'])).rows[0].id)
    assert((await anon(`select * from public.posts_list('notice')`)).rows.length === 0, 'draft is public')
    await admin(`select public.admin_post_status($1, 'published')`, [id])
    let pub = (await anon(`select * from public.posts_list('notice')`)).rows
    assert(pub.length === 1 && pub[0].title === '점검 안내' && pub[0].body.includes('\n') && pub[0].published_at, JSON.stringify(pub))
    assert(!('status' in pub[0]) && !('created_at' in pub[0]), 'admin columns leak')
    assert((await anon(`select * from public.posts_list('diary')`)).rows.length === 0, 'kinds mixed')
    await admin(`select public.admin_post_save($1, 'notice', '점검 안내 (수정)', '내용', 'Maintenance', 'Body', null, null, null, '/news.html', true, '2026-11-21')`, [id])
    pub = (await anon(`select * from public.posts_list('notice')`)).rows
    assert(pub[0].title === '점검 안내 (수정)' && pub[0].title_en === 'Maintenance' && pub[0].pinned && pub[0].link === '/news.html', 'edit not public')
    await admin(`select public.admin_post_status($1, 'hidden')`, [id])
    assert((await anon(`select * from public.posts_list('notice')`)).rows.length === 0, 'hidden is public')
    await fails(admin(`select public.admin_post_save(null, 'photo', '사진', '')`), '22023') // a photo needs a picture
    await fails(admin(`select public.admin_post_save(null, 'photo', '사진', '', null, null, 'javascript:alert(1)')`), '22023')
    await fails(admin(`select public.admin_post_save(null, 'photo', '사진', '', null, null, 'https://x.example/a.png" onerror="x')`), '22023')
    await fails(admin(`select public.admin_post_save(null, 'blog', '글', '')`), '22023')
    const ph = Number((await admin(`select public.admin_post_save(null, 'photo', '차고 문', '', null, null, '/assets/images/minihompy/profile_shutter.webp', '셔터 앞', 'garage') as id`)).rows[0].id)
    await admin(`select public.admin_post_status($1, 'published')`, [ph])
    const photos = (await anon(`select * from public.posts_list('photo')`)).rows
    assert(photos.length === 1 && photos[0].image.endsWith('profile_shutter.webp') && photos[0].image_alt === '셔터 앞', 'photo not public')
    const d = Number((await admin(`select public.admin_post_save(null, 'diary', '<b>일기</b>', '<script>x</script>') as id`)).rows[0].id)
    await admin(`select public.admin_post_status($1, 'published')`, [d])
    assert((await anon(`select * from public.posts_list('diary')`)).rows[0].body === '<script>x</script>', 'stored as plain text (escaped by the page)')
    await admin(`select public.admin_post_delete($1)`, [d])
    await fails(admin(`select public.admin_post_delete($1)`, [d]), 'P0002')
    const audit = (await admin(`select * from public.admin_audit(500)`)).rows.map((r) => r.action)
    for (const a of ['post.create', 'post.update', 'post.status', 'post.delete']) assert(audit.includes(a), `no audit for ${a}`)
  })

  await check('today\'s status: the newest published one is shown; hiding it brings back the one before', async () => {
    assert((await anon(`select * from public.status_current()`)).rows.length === 0, 'status out of nowhere')
    await admin(`select public.admin_status_set('busy', '새 차고 그림 준비 중')`)
    const s2 = Number((await admin(`select public.admin_status_set('sleepy', '오늘은 졸려요', 'Sleepy today') as id`)).rows[0].id)
    let cur = (await anon(`select * from public.status_current()`)).rows
    assert(cur.length === 1 && cur[0].mood === 'sleepy' && cur[0].message_en === 'Sleepy today' && cur[0].day, JSON.stringify(cur))
    await admin(`select public.admin_status_visibility($1, 'hidden')`, [s2])
    cur = (await anon(`select * from public.status_current()`)).rows
    assert(cur[0].mood === 'busy', 'previous status not back')
    await fails(admin(`select public.admin_status_set('angry', 'x')`), '22023')
    await fails(admin(`select public.admin_status_set('happy', '')`), '22023')
    assert((await admin(`select * from public.admin_status_history()`)).rows.length === 2, 'history')
  })

  await check('game info overrides: saved quietly, public only once published', async () => {
    await admin(`select public.admin_game_override_save('lunai', '새 한 줄', 'New line', '심사 중이에요', null, 'testing', null, null)`)
    assert((await anon(`select * from public.game_overrides_list()`)).rows.length === 0, 'unpublished override is public')
    await admin(`select public.admin_game_override_publish('lunai', true)`)
    const g = (await anon(`select * from public.game_overrides_list()`)).rows
    assert(g.length === 1 && g[0].tagline_ko === '새 한 줄' && g[0].release_state === 'testing' && g[0].status_note_en === null, JSON.stringify(g))
    await fails(admin(`select public.admin_game_override_save('lunai', null, null, null, null, 'sold', null, null)`), '23514')
    await fails(admin(`select public.admin_game_override_save('Bad Id', null)`), '22023')
    await fails(admin(`select public.admin_game_override_save('lunai', null, null, null, null, null, '링크', 'javascript:x')`), '22023')
    await admin(`select public.admin_game_override_publish('lunai', false)`)
    assert((await anon(`select * from public.game_overrides_list()`)).rows.length === 0, 'unpublish')
    await admin(`select public.admin_game_override_delete('lunai')`)
    assert((await admin(`select * from public.admin_game_overrides()`)).rows.length === 0, 'delete')
  })

  await check('character lines: drafts stay private, published lines are listed', async () => {
    const id = Number((await admin(`select public.admin_character_line_save(null, 'momo', '오늘도 반짝반짝!', 'Sparkly today!') as id`)).rows[0].id)
    assert((await anon(`select * from public.character_lines_list()`)).rows.length === 0, 'draft listed')
    await admin(`select public.admin_character_line_status($1, 'published')`, [id])
    const l = (await anon(`select * from public.character_lines_list()`)).rows
    assert(l.length === 1 && l[0].character_id === 'momo' && l[0].line_en === 'Sparkly today!', JSON.stringify(l))
    await fails(admin(`select public.admin_character_line_save(null, 'MOMO!', 'x')`), '22023')
    await admin(`select public.admin_character_line_delete($1)`, [id])
    assert((await anon(`select * from public.character_lines_list()`)).rows.length === 0, 'delete')
  })

  await check('visits: the admin sees days; one address cannot inflate the count', async () => {
    const days = (await admin(`select * from public.admin_visits(14)`)).rows
    assert(days.length === 1 && Number(days[0].visitors) >= 2, JSON.stringify(days))
    await fails(user(`select * from public.admin_visits(14)`), '42501')
    const before = Number((await anon(`select * from public.visit_counts()`)).rows[0].today)
    const ip = { headers: { 'x-forwarded-for': '192.0.2.77' } }
    for (let i = 0; i < 205; i++) await anon(`select * from public.visit_hit($1)`, [`bot-visitor-${String(i).padStart(4, '0')}`], ip)
    const after = Number((await anon(`select * from public.visit_counts()`)).rows[0].today)
    assert(after - before === 200, `one address added ${after - before}`)
    // a returning visitor from that address still reads the counts, no error
    await anon(`select * from public.visit_hit('bot-visitor-0001')`, [], ip)
  })
} finally {
  await client.end()
  await db.stop()
  rmSync(dir, { recursive: true, force: true })
}

if (process.env.FORCE_FAIL) failures.push("forced failure (exit-code self-check)")
console.log(`\n${passed}/${passed + failures.length} passed`)
// exitCode, not exit(): a hard exit here can deadlock node's shutdown.
process.exitCode = failures.length ? 1 : 0
