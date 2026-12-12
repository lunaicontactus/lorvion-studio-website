// End-to-end check of the guestbook and the admin page against the LOCAL
// stand-in, in a headless browser (no window opens). Needs both running:
//
//   npm run db:local -- --reset                      (fresh database)
//   npx vite --mode v2 --port 4333 --strictPort      (the v2 dev server)
//   node supabase/local/qa-browser.mjs [http://localhost:4333] [out-dir]
//
// Writes screenshots and two short webm recordings to out-dir
// (default ~/Developer/eungarage-qa/backend). Exits 1 on the first failure.
import { chromium } from '../../node_modules/@playwright/test/index.mjs'
import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const BASE = process.argv[2] ?? 'http://localhost:4333'
const OUT = process.argv[3] ?? join(homedir(), 'Developer/eungarage-qa/backend')
const CODE_FILE = join(process.env.EG_LOCAL_DIR ?? join(here, '../.local'), 'last-code.txt')
const API = `${BASE}/__supabase`
const KEY = 'local-anon-key-eungarage-not-a-secret'
const ADMIN = 'admin@eungarage.local'
const VISITOR = 'visitor@eungarage.local'
mkdirSync(OUT, { recursive: true })

const steps = []
const ok = (name) => { steps.push(name); console.log(`PASS  ${name}`) }
const assert = (cond, msg) => { if (!cond) throw new Error(msg) }
const pause = (ms) => new Promise((r) => setTimeout(r, ms))

async function newCode(after) {
  for (let i = 0; i < 50; i++) {
    if (existsSync(CODE_FILE) && statSync(CODE_FILE).mtimeMs > after) return readFileSync(CODE_FILE, 'utf8').split(' ')[1]
    await pause(100)
  }
  throw new Error('no code was written by the local server')
}
async function rest(path, body, token = KEY) {
  const r = await fetch(`${API}${path}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const text = await r.text()
  return { status: r.status, body: text ? JSON.parse(text) : null }
}
async function signIn(email) {
  const t0 = Date.now() - 1
  // The stand-in, like Supabase, sends one code per address per 30 s.
  for (let i = 0; i < 40 && (await rest('/auth/v1/otp', { email, create_user: false })).status === 429; i++) await pause(1000)
  const code = await newCode(t0)
  return (await rest('/auth/v1/verify', { type: 'email', email, token: code })).body.access_token
}
async function adminLogin(page) {
  await page.goto(`${BASE}/admin.html`)
  await page.fill('input[name="email"]', ADMIN)
  const t0 = Date.now() - 1
  await page.click('[data-step="send"]')
  const code = await newCode(t0)
  await page.fill('input[name="code"]', code)
  await page.click('[data-step="verify"]')
  await page.waitForSelector('.adm-nav')
}

const browser = await chromium.launch({ headless: true })
let failed = false
try {
  const vid = (name) => ({ recordVideo: { dir: join(OUT, `.video-${name}`), size: { width: 1100, height: 860 } }, viewport: { width: 1100, height: 860 } })
  const visitorA = await browser.newContext(vid('guestbook'))
  const admin = await browser.newContext(vid('admin'))
  const visitorB = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  const a = await visitorA.newPage()
  const errors = []
  a.on('pageerror', (e) => errors.push(e.message))

  // ── 1. write a letter: mailbox → letter unfolds → stamp → pending ──
  await a.goto(`${BASE}/guestbook.html`)
  await a.waitForSelector('[data-gb-open]')
  assert(!(await a.locator('.gb-offline').count()), 'page says the server is not connected')
  await a.screenshot({ path: join(OUT, '01-guestbook-mailbox.png'), fullPage: false })
  await a.click('[data-gb-open]')
  await pause(250)
  await a.screenshot({ path: join(OUT, '02-letter-unfolding.png') })
  await a.waitForSelector('#gb-letter:not([hidden])')
  await a.fill('input[name="nickname"]', '별별이')
  await a.fill('textarea[name="message"]', '은가라지 크루 안녕! 모모 너무 귀여워요 ♡')
  await a.click('.gb-sticker:has(input[value="ribbon"])')
  await pause(300)
  await a.screenshot({ path: join(OUT, '03-letter-written.png') })
  await a.click('.gb-submit')
  await a.waitForSelector('#gb-letter.is-stamped')
  await pause(380)
  await a.screenshot({ path: join(OUT, '04-stamp.png') })
  await a.waitForFunction(() => document.querySelector('[data-gb-status]')?.textContent?.includes('관리자 확인 후 공개됩니다'))
  await a.waitForSelector('[data-gb-mine]:not([hidden]) .gb-badge--wait')
  await pause(1700)
  await a.screenshot({ path: join(OUT, '05-pending.png'), fullPage: true })
  assert((await a.locator('[data-gb-list] .gb-note').count()) === 0, 'a pending letter is on the public board')
  ok('visitor writes: mailbox opens the letter, stamp, "관리자 확인 후 공개됩니다", own pending letter listed, board still empty')

  // ── 2. a refused letter says why ──
  await a.click('[data-gb-open]')
  await a.fill('input[name="nickname"]', '광고')
  await a.fill('textarea[name="message"]', '여기 들어오세요 https://spam.example')
  await a.click('.gb-submit')
  await a.waitForFunction(() => document.querySelector('[data-gb-status]')?.getAttribute('data-kind') === 'error')
  const err = await a.textContent('[data-gb-status]')
  assert(err.includes('링크'), `error text: ${err}`)
  await a.screenshot({ path: join(OUT, '06-refused.png') })
  await a.click('[data-gb-close]')
  ok(`a refused letter says why: "${err.trim()}"`)

  // ── 3. a non-admin account and anon are refused by the server ──
  const np = await admin.newPage()
  await np.goto(`${BASE}/admin.html`)
  await np.fill('input[name="email"]', VISITOR)
  const tv = Date.now() - 1
  await np.click('[data-step="send"]')
  await np.fill('input[name="code"]', await newCode(tv))
  await np.click('[data-step="verify"]')
  await np.waitForFunction(() => document.querySelector('[data-adm-status]')?.textContent?.includes('관리자 권한이 없어요'))
  await np.screenshot({ path: join(OUT, '07-admin-denied-non-admin.png') })
  await np.close()
  assert((await rest('/rest/v1/rpc/admin_guestbook', { p_status: 'pending' })).status === 401, 'anon got admin data')
  ok('the admin page refuses a signed-in non-admin; anon gets 401 from the server')

  // ── 4. admin: code login → approve → reply as Momo ──
  const ad = await admin.newPage()
  ad.on('pageerror', (e) => errors.push(e.message))
  await adminLogin(ad)
  // 12-11: the admin page opens on the dashboard; the guestbook is one press away
  await ad.click('.adm-nav [data-section="guestbook"]')
  await ad.waitForSelector('[data-gb] >> text=별별이')
  await ad.screenshot({ path: join(OUT, '08-admin-pending.png'), fullPage: true })
  const row = ad.locator('[data-gb]', { hasText: '별별이' })
  await row.locator('[data-act="gb-status"][data-status="approved"]').click()
  await ad.click('[data-gb-filter="approved"]')
  const row2 = ad.locator('[data-gb]', { hasText: '별별이' })
  await row2.locator('input[name="reply"]').fill('고마워요! 모모도 반가워요. 또 놀러 와요 ♡')
  await row2.locator('[data-form="gb-reply"] button').click()
  await ad.waitForSelector('.adm-reply')
  await ad.screenshot({ path: join(OUT, '09-admin-approved-replied.png'), fullPage: true })
  ok('admin signs in with the emailed (local) code, approves, replies')

  // ── 5. visible publicly with Momo's bubble ──
  await a.reload()
  await a.waitForSelector('[data-gb-list] .gb-note .gb-reply__bubble')
  const note = await a.textContent('[data-gb-list] .gb-note')
  assert(note.includes('별별이') && note.includes('모모도 반가워요'), `public note: ${note}`)
  await a.locator('[data-gb-list]').scrollIntoViewIfNeeded()
  await a.screenshot({ path: join(OUT, '10-public-with-momo-reply.png'), fullPage: true })
  ok('approved letter is public, with the reply in Momo\'s speech bubble')

  // ── 6. another visitor (phone) writes, admin approves, the first visitor reports it ──
  const b = await visitorB.newPage()
  await b.goto(`${BASE}/guestbook.html`)
  await b.click('[data-gb-open]')
  await b.fill('input[name="nickname"]', '루루')
  await b.fill('textarea[name="message"]', '폰에서도 잘 써져요!')
  await b.click('.gb-submit')
  await b.waitForSelector('[data-gb-mine]:not([hidden])')
  await pause(1700)
  await b.screenshot({ path: join(OUT, '11-phone-pending.png'), fullPage: true })
  await ad.click('[data-gb-filter="pending"]')
  await ad.locator('[data-gb]', { hasText: '루루' }).locator('[data-status="approved"]').click()
  await ad.waitForSelector('[data-gb] >> text=루루', { state: 'detached' })
  await a.reload()
  const theirs = a.locator('.gb-note', { hasText: '루루' })
  await theirs.locator('[data-report]').click()
  await theirs.locator('input[name="reason"]').nth(1).check()
  await a.screenshot({ path: join(OUT, '12-report-form.png') })
  await theirs.locator('[data-report-form] button[type="submit"]').click()
  await theirs.locator('text=신고했어요').waitFor()
  ok('a visitor reports another visitor\'s letter')

  // ── 7. admin reviews the report ──
  await ad.click('[data-section="reports"]')
  await ad.waitForSelector('[data-report] >> text=욕설')
  await ad.screenshot({ path: join(OUT, '13-admin-reports.png'), fullPage: true })
  await ad.locator('[data-report]').first().locator('[data-do="dismiss"]').click()
  await ad.waitForSelector('text=신고가 없어요.')
  ok('admin sees the report with its reason and dismisses it')

  // ── 8. "delete my letter": visitor asks, letter leaves the board, admin deletes ──
  await a.reload()
  const mine = a.locator('.gb-note.is-mine')
  await mine.locator('[data-delete-req]').click()
  await mine.locator('[data-delete-req][data-armed="1"]').click()
  await a.waitForSelector('.gb-badge--gone')
  assert(!(await a.locator('.gb-note', { hasText: '별별이' }).count()), 'still on the board after the request')
  await a.screenshot({ path: join(OUT, '14-delete-requested.png'), fullPage: true })
  await ad.click('[data-section="guestbook"]')
  await ad.click('[data-gb-filter="delete_requested"]')
  const dr = ad.locator('[data-gb]', { hasText: '별별이' })
  await dr.locator('[data-act="gb-delete"]').click()
  await dr.locator('[data-act="gb-delete"][data-armed="1"]').click()
  await ad.waitForSelector('[data-gb] >> text=별별이', { state: 'detached' })
  await a.reload()
  await a.waitForSelector('[data-gb-list] .gb-note')
  assert(!(await a.locator('[data-gb-mine]:not([hidden])').count()), 'deleted letter still in "mine"')
  ok('delete request hides the letter at once; admin deletes it for good')

  // ── 9. the rest of the admin: star, notice, status, visits, audit ──
  await ad.click('[data-section="stars"]')
  await ad.fill('[data-form="star-issue"] input[name="name"]', '첫 응원별')
  await ad.fill('[data-form="star-issue"] input[name="message"]', '은가라지 화이팅')
  await ad.selectOption('[data-form="star-issue"] select[name="shape"]', 'heart')
  await ad.selectOption('[data-form="star-issue"] select[name="color"]', 'pink')
  await ad.click('[data-form="star-issue"] button[type="submit"]')
  await ad.waitForSelector('[data-star] >> text=첫 응원별')
  await ad.screenshot({ path: join(OUT, '15-admin-stars.png'), fullPage: true })
  const s1 = (await rest('/rest/v1/rpc/stars_list', {})).body
  const s2 = (await rest('/rest/v1/rpc/stars_list', {})).body
  assert(s1.length === 1 && s1[0].shape === 'heart' && s1[0].x === s2[0].x && s1[0].y === s2[0].y, 'star not public / not fixed')
  // 12-11: notices have their own section; a new one opens the editor; the first save keeps it a draft
  await ad.click('[data-section="notice"]')
  await ad.click('[data-desk="new"]')
  await ad.fill('[data-form="post"] input[name="title"]', '방명록이 열렸어요')
  await ad.fill('[data-form="post"] textarea[name="body"]', '우편함을 눌러 편지를 남겨 주세요.\n확인한 뒤에 보여요.')
  await ad.click('[data-form="post"] [data-save="draft"]')
  await ad.waitForSelector('[data-post] >> text=방명록이 열렸어요')
  assert((await rest('/rest/v1/rpc/posts_list', { p_kind: 'notice' })).body.length === 0, 'draft notice is public')
  await ad.locator('[data-post]').first().locator('[data-status="published"]').click()
  await ad.waitForSelector('[data-post] .adm-pill--published')
  await ad.screenshot({ path: join(OUT, '16-admin-posts.png'), fullPage: true })
  assert((await rest('/rest/v1/rpc/posts_list', { p_kind: 'notice' })).body[0]?.title === '방명록이 열렸어요', 'published notice not public')
  await ad.click('[data-section="status"]')
  await ad.selectOption('[data-form="status"] select[name="mood"]', 'excited')
  await ad.fill('[data-form="status"] input[name="message"]', '방명록 서버를 연결했어요!')
  await ad.click('[data-form="status"] button[type="submit"]')
  await ad.waitForSelector('[data-status-id]')
  assert((await rest('/rest/v1/rpc/status_current', {})).body[0]?.mood === 'excited', 'status not public')
  await ad.click('[data-section="visits"]')
  await ad.waitForSelector('[data-visits-today]')
  await ad.screenshot({ path: join(OUT, '17-admin-visits.png'), fullPage: true })
  await ad.click('[data-section="audit"]')
  await ad.waitForSelector('.adm-audit li >> text=guestbook.delete')
  await ad.screenshot({ path: join(OUT, '18-admin-audit.png'), fullPage: true })
  ok('admin issues a star (same place for every reader), publishes a notice, sets today\'s status; all audited')

  // ── 10. the same non-admin account straight at the API (403, not just a hidden page) ──
  const vt = await signIn(VISITOR)
  for (const [fn, args] of [['admin_guestbook', { p_status: 'pending' }], ['admin_star_issue', { p_name: 'x', p_message: null }], ['admin_post_save', { p_id: null, p_kind: 'notice', p_title: 'x', p_body: '' }], ['admin_audit', {}]]) {
    const r = await rest(`/rest/v1/rpc/${fn}`, args, vt)
    assert(r.status === 403 && r.body.code === '42501', `${fn} for a non-admin: ${r.status}`)
  }
  ok('a signed-in non-admin calling admin RPCs directly gets 403 (42501)')

  assert(errors.length === 0, `page errors: ${errors.join(' | ')}`)
  ok('no page errors')
  const recordings = [[a.video(), 'guestbook-write-stamp.webm'], [ad.video(), 'admin.webm']]
  await visitorA.close()
  await admin.close()
  await visitorB.close()
  for (const [video, name] of recordings) if (video) await video.saveAs(join(OUT, name))
  for (const d of ['.video-guestbook', '.video-admin']) rmSync(join(OUT, d), { recursive: true, force: true })
} catch (e) {
  failed = true
  console.log(`FAIL  ${e.message}`)
} finally {
  await browser.close()
}
console.log(`\n${steps.length} steps passed${failed ? ', then a failure' : ''} · output ${OUT}`)
process.exit(failed ? 1 : 0)
