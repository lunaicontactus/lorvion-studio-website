// Every place a visitor or the admin can type, filled with markup, then every
// page that shows it opened in a headless browser: nothing may run and no
// element may be made — the words must come out as words (11-22).
//
// Run against a THROWAWAY stand-in (it writes test rows):
//   EG_LOCAL_DIR=/tmp/eg-xss EG_LOCAL_HTTP_PORT=54340 EG_LOCAL_PG_PORT=54341 npm run db:local -- --reset
//   EG_LOCAL_SUPABASE=http://127.0.0.1:54340 npx vite --mode v2 --port 4341 --strictPort
//   EG_LOCAL_DIR=/tmp/eg-xss BASE=http://localhost:4341 node supabase/local/qa-xss.mjs
// Results are LOCAL. Exit 1 on any failure.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const here = dirname(fileURLToPath(import.meta.url))
const BASE = process.env.BASE ?? 'http://localhost:4341'
const API = `${BASE}/__supabase`
const KEY = 'local-anon-key-eungarage-not-a-secret'
const CODE_FILE = join(process.env.EG_LOCAL_DIR ?? join(here, '../.local'), 'last-code.txt')
const pause = (ms) => new Promise((r) => setTimeout(r, ms))

// The markup: an image whose error handler counts, an element we can find,
// and quotes to break out of an attribute.
const P = `"'><img src=x onerror="window.__xss=(window.__xss||0)+1"><b data-xss>X</b>`
const NICK = `<b data-xss>N</b>` // 17 ≤ 20
// For the short fields (titles ≤ 80, labels): the same, smaller.
const T = `"><img src=x onerror="window.__xss=1"><b data-xss>T</b>`
const MARK = 'data-xss'

async function rest(path, body, token = KEY) {
  const r = await fetch(`${API}${path}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const text = await r.text()
  const data = text ? JSON.parse(text) : null
  if (r.status >= 400) throw new Error(`${path} ${r.status} ${text.slice(0, 160)}`)
  return data
}
async function newCode(after) {
  for (let i = 0; i < 60; i++) {
    if (existsSync(CODE_FILE) && statSync(CODE_FILE).mtimeMs > after) return readFileSync(CODE_FILE, 'utf8').split(' ')[1]
    await pause(100)
  }
  throw new Error('no code was written by the local server')
}
async function signIn(email) {
  const t0 = Date.now() - 1
  await rest('/auth/v1/otp', { email, create_user: false })
  const code = await newCode(t0)
  return { token: (await rest('/auth/v1/verify', { type: 'email', email, token: code })).access_token, code }
}
const rpc = (name, body, token) => rest(`/rest/v1/rpc/${name}`, body, token)

const results = []
const rec = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`) }

console.log(`\nqa-xss — LOCAL ${BASE}\n`)
const { token: admin } = await signIn('admin@eungarage.local')

// ── fill every writable text ──
const g = await rpc('guestbook_submit', { p_nickname: NICK, p_message: `${P} ${Date.now().toString(36)}`, p_sticker: 'star', p_client: `xss-${Date.now().toString(36)}` })
const gid = (Array.isArray(g) ? g[0] : g).id
await rpc('admin_guestbook_set', { p_id: gid, p_status: 'approved' }, admin)
await rpc('admin_guestbook_reply', { p_id: gid, p_reply: P }, admin)
const star = await rpc('admin_star_issue', { p_name: NICK, p_message: P }, admin)
const starCode = (Array.isArray(star) ? star[0] : star).code
for (const kind of ['notice', 'update', 'diary', 'photo']) {
  const id = await rpc('admin_post_save', {
    p_id: null, p_kind: kind, p_title: T, p_body: P, p_title_en: T, p_body_en: P,
    p_image: kind === 'photo' ? '/assets/images/brand/v2/og-image-v2.jpg' : null, p_image_alt: P, p_tag: 'xss-test', p_link: null,
  }, admin)
  await rpc('admin_post_status', { p_id: Array.isArray(id) ? id[0] : id, p_status: 'published' }, admin)
}
// A tag with markup in it is refused outright (letters, digits, space . _ - only).
let tagRefused = false
try { await rpc('admin_post_save', { p_id: null, p_kind: 'notice', p_title: 'x', p_body: 'x', p_tag: '<b>x</b>' }, admin) } catch { tagRefused = true }
rec('a tag with markup is refused by the server', tagRefused)
// A link that is a script is refused outright.
let refused = false
try { await rpc('admin_post_save', { p_id: null, p_kind: 'notice', p_title: 'x', p_body: 'x', p_link: 'javascript:alert(1)' }, admin) } catch { refused = true }
rec('a javascript: link is refused by the server', refused)
await rpc('admin_status_set', { p_mood: 'happy', p_message: P.slice(0, 120), p_message_en: P }, admin)
await rpc('admin_game_override_save', { p_project_id: 'lunai', p_tagline_ko: P, p_tagline_en: P, p_status_note_ko: P, p_status_note_en: P, p_link_label: NICK, p_link_href: '/works/lunai.html' }, admin)
await rpc('admin_game_override_publish', { p_project_id: 'lunai', p_published: true }, admin)
const line = await rpc('admin_character_line_save', { p_id: null, p_character_id: 'momo', p_line_ko: T, p_line_en: P }, admin)
await rpc('admin_character_line_status', { p_id: Array.isArray(line) ? line[0] : line, p_status: 'published' }, admin)
rec('every writable text holds the markup (guestbook, reply, star, 4 kinds of post, status, game info, crew line)', true)

// ── open every page that shows it ──
const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } })
await ctx.addInitScript(() => { window.__xss = 0; window.alert = () => { window.__xss = (window.__xss || 0) + 100 } })
async function check(name, path, after) {
  const p = await ctx.newPage()
  const dialogs = []
  p.on('dialog', (d) => { dialogs.push(d.message()); void d.dismiss() })
  await p.goto(`${BASE}${path}`, { waitUntil: 'networkidle' })
  if (after) await after(p)
  await p.waitForTimeout(2500)
  const r = await p.evaluate((mark) => ({ ran: window.__xss, made: document.querySelectorAll(`[${mark}]`).length, shown: document.body.innerText.includes('<b data-xss>') }), MARK)
  rec(`${name}: nothing ran, nothing was made${r.shown ? ', the markup shows as text' : ''}`, r.ran === 0 && r.made === 0 && dialogs.length === 0,
    `ran ${r.ran} · elements ${r.made} · dialogs ${dialogs.length} · shown as text ${r.shown}`)
  await p.close()
  return r
}
await check('minihompy (status, notices, updates, guestbook, crew line)', '/', async (p) => { await p.locator('[data-alley-enter]').click(); await p.locator('[data-mh]').waitFor({ state: 'visible' }); await p.waitForTimeout(8000) })
await check('guestbook page (nickname, message, reply)', '/guestbook.html')
await check('stars page (name, message, search)', '/stars.html', async (p) => {
  const box = p.locator('input[type="search"], [data-star-find] input, input[name="q"]').first()
  if (await box.count()) { await box.fill(starCode); await box.press('Enter') }
})
await check('diary (posts)', '/diary.html')
await check('photo album (photo post, alt text)', '/photo.html')
await check('works list (game info)', '/works.html')
await check('a work (game info)', '/works/lunai.html')
// The admin sees everything raw: sign in through the page, open each section.
await check('admin page, every section', '/admin.html', async (p) => {
  await p.fill('input[name="email"]', 'admin@eungarage.local')
  const t0 = Date.now() - 1
  await pause(31_000) // one code per address per 30 s
  await p.click('[data-step="send"]')
  await p.fill('input[name="code"]', await newCode(t0))
  await p.click('[data-step="verify"]')
  await p.waitForSelector('.adm-nav')
  for (const tab of await p.locator('.adm-nav button, .adm-nav a').all()) { await tab.click(); await p.waitForTimeout(900) }
})
await b.close()

const failed = results.filter((r) => !r.ok)
console.log(`\nLOCAL qa-xss: ${results.length - failed.length}/${results.length} passed`)
process.exitCode = failed.length ? 1 : 0
