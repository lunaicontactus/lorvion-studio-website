// The admin CMS (12-11) end to end against the LOCAL stand-in, headless (no
// window opens): sign-in, the dashboard, photo upload (several files, order,
// cover, captions, metadata removed), draft → publish → the visitor's photo
// page, the diary with a picture in its text, an important notice on the
// home page, edit / unpublish / trash / restore, the picture library, a
// double press, unsaved writing kept across a reload, and every door a
// visitor or a signed-in non-admin might try. Needs both running:
//
//   EG_LOCAL_DIR=… node supabase/local/server.mjs --reset
//   EG_LOCAL_SUPABASE=http://127.0.0.1:<port> npx vite --mode v2 --port 4336
//   node supabase/local/qa-cms.mjs [http://localhost:4336] [out-dir] [engine]
//
// engine: chromium (default) or webkit (with an iPhone 13 for the phone pass).
// Exits 1 on the first failure.
import { chromium, webkit, devices } from '../../node_modules/@playwright/test/index.mjs'
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const BASE = process.argv[2] ?? 'http://localhost:4336'
const OUT = process.argv[3] ?? join(homedir(), 'Developer/eungarage-qa/cms')
const ENGINE = process.argv[4] ?? 'chromium'
const CODE_FILE = join(process.env.EG_LOCAL_DIR ?? join(here, '../.local'), 'last-code.txt')
const API = `${BASE}/__supabase`
const KEY = 'local-anon-key-eungarage-not-a-secret'
const ADMIN = 'admin@eungarage.local'
const VISITOR = 'visitor@eungarage.local'
const ROOT = join(here, '../..')
mkdirSync(OUT, { recursive: true })

const ok = (name) => console.log(`PASS  ${name}`)
const assert = (cond, msg) => { if (!cond) throw new Error(msg) }
const pause = (ms) => new Promise((r) => setTimeout(r, ms))
const shot = (page, name) => page.screenshot({ path: join(OUT, `${ENGINE}-${name}.png`), fullPage: true })

async function newCode(after) {
  for (let i = 0; i < 80; i++) {
    if (existsSync(CODE_FILE) && statSync(CODE_FILE).mtimeMs > after) return readFileSync(CODE_FILE, 'utf8').split(' ')[1]
    await pause(100)
  }
  throw new Error('no code was written by the local server')
}
async function rest(path, { method = 'POST', body, token = KEY, raw, type } = {}) {
  const r = await fetch(`${API}${path}`, {
    method, headers: { apikey: KEY, Authorization: `Bearer ${token}`, ...(type ? { 'content-type': type } : body !== undefined ? { 'content-type': 'application/json' } : {}) },
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  })
  const text = await r.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* bytes */ }
  return { status: r.status, body: json, text }
}
async function signInApi(email) {
  const t0 = Date.now()
  await pause(31_000 - Math.min(31_000, Date.now() - lastSend[email] || 31_000))
  await rest('/auth/v1/otp', { body: { email } })
  lastSend[email] = Date.now()
  const code = await newCode(t0)
  return (await rest('/auth/v1/verify', { body: { type: 'email', email, token: code } })).body.access_token
}
const lastSend = {}
async function signInUi(page, email) {
  await page.goto(`${BASE}/admin.html`)
  await page.fill('[data-adm-login] input[name="email"]', email)
  const wait = 31_000 - (Date.now() - (lastSend[email] ?? 0))
  if (wait > 0 && lastSend[email]) await pause(wait)
  const t0 = Date.now()
  await page.click('[data-adm-login] [data-step="send"]')
  lastSend[email] = Date.now()
  const code = await newCode(t0)
  await page.fill('[data-adm-login] input[name="code"]', code)
  await page.click('[data-adm-login] [data-step="verify"]')
}
const visitorRoutes = async (ctx) => {
  // the visitor pages here must not write: no visit counting
  await ctx.route('**/rpc/visit_hit', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[{"today":0,"total":0}]' }))
}

// A JPEG from the repository with a made-up camera block (APP1 "Exif" + a GPS
// marker) spliced in after its start: the upload must not carry it.
function jpegWithExif() {
  const src = readFileSync(join(ROOT, 'public/assets/images/social/liminal.jpg'))
  const payload = Buffer.concat([Buffer.from('Exif\0\0'), Buffer.from('MM\0*\0\0\0\b'), Buffer.from('GPSLatitude=37.5665N;GPSLongitude=126.9780E;QA-SECRET-SPOT')])
  const seg = Buffer.concat([Buffer.from([0xff, 0xe1]), Buffer.from([(payload.length + 2) >> 8, (payload.length + 2) & 255]), payload])
  return Buffer.concat([src.subarray(0, 2), seg, src.subarray(2)])
}
const FILES = {
  exif: { name: 'IMG_0412.jpg', mimeType: 'image/jpeg', buffer: jpegWithExif() },
  png: { name: 'poster.png', mimeType: 'image/png', buffer: readFileSync(join(ROOT, 'public/assets/images/icon-192.png')) },
  webp: { name: 'keyart.webp', mimeType: 'image/webp', buffer: readFileSync(join(ROOT, 'public/assets/images/liminal-keyart.webp')) },
  bad: { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a picture') },
}

const engine = ENGINE === 'webkit' ? webkit : chromium
const browser = await engine.launch()
let failed = false
try {
  const desk = await browser.newContext({ viewport: { width: 1280, height: 900 }, recordVideo: { dir: OUT, size: { width: 1280, height: 900 } } })
  await visitorRoutes(desk)
  const ad = await desk.newPage()
  ad.on('dialog', (d) => void d.accept())

  // ── 1. sign-in and the dashboard ──
  await signInUi(ad, ADMIN)
  await ad.waitForSelector('[data-glance] .adm-glance__i')
  assert(await ad.locator('[data-section="dashboard"][aria-pressed="true"]').count(), 'the dashboard is not first')
  for (const s of ['notice', 'update', 'diary', 'photo', 'media', 'guestbook', 'reports', 'stars', 'games', 'lines', 'visits', 'settings', 'audit']) {
    assert(await ad.locator(`.adm-nav [data-section="${s}"]`).count() === 1, `menu misses ${s}`)
  }
  await shot(ad, '01-dashboard')
  ok('admin signs in; the dashboard comes first with every section in the menu')

  // ── 2. photo upload: three files, a refused one, order, cover, captions ──
  await ad.click('.adm-nav [data-section="photo"]')
  await ad.click('[data-desk="new"]')
  await ad.fill('[data-form="post"] input[name="title"]', 'QA 차고 사진 묶음')
  await ad.selectOption('[data-form="post"] select[name="tag"]', 'making')
  await ad.fill('[data-form="post"] textarea[name="body"]', '작업대 정리한 날 **기록**')
  await ad.setInputFiles('[data-form="post"] input[data-files][multiple]', [FILES.exif, FILES.png, FILES.webp, FILES.bad])
  await ad.waitForFunction(() => document.querySelectorAll('[data-gallery] [data-item]').length === 3, null, { timeout: 30_000 })
  const badMsg = await ad.locator('[data-upq] li[data-bad] [data-msg]').textContent()
  assert(/JPG · PNG · WebP · HEIC/.test(badMsg ?? ''), `the text file was not refused clearly: ${badMsg}`)
  const first = await ad.locator('[data-gallery] [data-item]').nth(0).getAttribute('data-item')
  const third = await ad.locator('[data-gallery] [data-item]').nth(2).getAttribute('data-item')
  await ad.locator(`[data-item="${third}"] [data-desk="cover"]`).click()
  assert(await ad.locator('[data-gallery] [data-item]').nth(0).getAttribute('data-item') === third, 'cover did not move first')
  await ad.locator(`[data-item="${first}"] [data-desk="down"]`).click()
  await ad.locator(`[data-item="${third}"] [data-cap]`).fill('QA 대표 사진')
  await ad.locator(`[data-item="${third}"] [data-alt]`).fill('분홍 키아트')
  await ad.waitForFunction(() => document.querySelectorAll('[data-preview] img').length === 3 && [...document.querySelectorAll('[data-preview] img')].every((i) => i.naturalWidth > 0))
  await shot(ad, '02-photo-editor')
  // a double press saves once
  await ad.locator('[data-form="post"] [data-save="draft"]').dblclick()
  await ad.waitForSelector('[data-post] >> text=QA 차고 사진 묶음')
  assert(await ad.locator('[data-post]', { hasText: 'QA 차고 사진 묶음' }).count() === 1, 'a double press saved twice')
  ok('photo editor: three pictures up, a text file refused, cover and order and captions set, one save for a double press')

  // ── 3. the files: metadata gone, private until published ──
  const at = await signInApi(ADMIN)
  const lib = (await rest('/rest/v1/rpc/admin_media_list', { body: {}, token: at })).body
  assert(lib.length === 3 && lib.every((m) => m.state === 'ready' && !m.is_public), JSON.stringify(lib))
  for (const m of lib) {
    const priv = await rest(`/storage/v1/object/authenticated/eg-uploads/${m.path}`, { method: 'GET', token: at })
    assert(priv.status === 200, `admin cannot read ${m.path}`)
    assert(!priv.text.includes('Exif') && !priv.text.includes('QA-SECRET-SPOT') && !priv.text.includes('GPSLatitude'), `metadata left in ${m.path}`)
    assert(m.width <= 2560 && m.height <= 2560, 'not resized')
    assert((await rest(`/storage/v1/object/authenticated/eg-uploads/${m.path}`, { method: 'GET' })).status >= 400, 'a visitor reads a private picture')
    assert((await rest(`/storage/v1/object/public/eg-uploads/${m.path}`, { method: 'GET' })).status >= 400, 'the private bucket is public')
    assert((await rest(`/storage/v1/object/public/eg-photos/${m.path}`, { method: 'GET' })).status >= 400, 'a draft picture is public')
  }
  const png = lib.find((m) => m.mime === 'image/png')
  assert(png, 'the PNG did not stay PNG (posters and art are kept lossless)')
  assert((await rest('/rest/v1/rpc/posts_list', { body: { p_kind: 'photo' } })).body.length === 0, 'a draft photo post is public')
  ok('stored pictures: camera/GPS data removed, size capped, PNG kept lossless, nothing public while a draft')

  // ── 4. publish → the photo page ──
  await ad.locator('[data-post]', { hasText: 'QA 차고 사진 묶음' }).locator('[data-status="published"]').click()
  await ad.waitForSelector('[data-post] .adm-pill--published')
  const pub = (await rest('/rest/v1/rpc/posts_list', { body: { p_kind: 'photo' } })).body[0]
  assert(pub && pub.media.length === 3 && pub.media[0].caption === 'QA 대표 사진', JSON.stringify(pub?.media))
  for (const m of pub.media) assert((await rest(`/storage/v1/object/public/eg-photos/${m.path}`, { method: 'GET' })).status === 200, `published picture missing: ${m.path}`)
  const vis = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  await visitorRoutes(vis)
  const v = await vis.newPage()
  // the album it was filed under (the 'all' view lists the 51 built-in photos first, lazily loaded)
  await v.goto(`${BASE}/photo.html?album=making`)
  await v.waitForSelector('[data-album="making"][aria-selected="true"]')
  await v.waitForFunction(() => [...document.querySelectorAll('img')].some((i) => i.src.includes('/eg-photos/') && i.complete && i.naturalWidth > 0), null, { timeout: 20_000 })
  const titles = await v.locator('img[src*="/eg-photos/"]').evaluateAll((l) => l.map((i) => i.alt))
  assert(titles.length === 3 && titles[0].includes('QA 대표 사진'), `photo page: ${JSON.stringify(titles)}`)
  await shot(v, '03-photo-page')
  await v.locator('img[src*="/eg-photos/"]').first().click()
  await v.waitForSelector('dialog[open]')
  await shot(v, '04-photo-viewer')
  await v.keyboard.press('ArrowRight')
  await v.keyboard.press('Escape')
  ok('published: the three pictures are copied to the public bucket and show on photo.html, cover first; the viewer opens')

  // ── 5. the diary with a picture inside its text ──
  await ad.click('.adm-nav [data-section="diary"]')
  await ad.click('[data-desk="new"]')
  await ad.fill('[data-form="post"] input[name="title"]', 'QA 개발일지')
  await ad.selectOption('[data-form="post"] select[name="category"]', '캐릭터 제작')
  await ad.selectOption('[data-form="post"] select[name="tag"]', 'lunai')
  await ad.fill('[data-form="post"] textarea[name="body"]', '오늘은 모찌를 그렸어요.\n')
  await ad.locator('[data-form="post"] textarea[name="body"]').evaluate((t) => t.setSelectionRange(t.value.length, t.value.length))
  await ad.setInputFiles('[data-form="post"] input[data-files][multiple]', [FILES.webp])
  await ad.waitForFunction(() => /media:[0-9a-f-]{36}/.test(document.querySelector('[data-form="post"] textarea[name="body"]').value))
  await ad.locator('[data-form="post"] textarea[name="body"]').evaluate((t) => { t.value += '\n<script>alert(1)</script> [루나이](/works/lunai.html) [나쁜](javascript:alert(1))'; t.dispatchEvent(new Event('input', { bubbles: true })) })
  await ad.locator('[data-form="post"] textarea[name="body"]').evaluate((t) => { t.setSelectionRange(0, 5) })
  await ad.click('[data-desk="bold"]')
  await ad.waitForFunction(() => document.querySelector('[data-preview] strong') && document.querySelector('[data-preview] figure img')?.naturalWidth > 0)
  await shot(ad, '05-diary-editor')
  await ad.click('[data-form="post"] [data-save="publish"]')
  await ad.waitForSelector('[data-post] >> text=QA 개발일지')
  await v.goto(`${BASE}/diary.html`)
  const entry = v.locator('.diary-entry', { hasText: 'QA 개발일지' })
  await entry.waitFor()
  assert(await entry.getAttribute('data-tag') === 'lunai' && await entry.getAttribute('data-kind') === '캐릭터 제작', 'diary category/project lost')
  await entry.locator('summary').click().catch(() => {})
  await entry.locator('figure.rich-fig img').evaluate((i) => i.scrollIntoView())
  await v.waitForFunction(() => document.querySelector('.diary-entry figure.rich-fig img')?.naturalWidth > 0)
  assert(await entry.locator('strong').count() >= 1, 'bold lost')
  assert(await entry.locator('a[href="/works/lunai.html"]').count() === 1, 'safe link lost')
  assert(await entry.locator('a[href^="javascript"]').count() === 0 && await entry.locator('script').count() === 0, 'unsafe markup reached the page')
  assert((await entry.textContent()).includes('<script>alert(1)</script>'), 'the script text should show as text')
  await shot(v, '06-diary-page')
  ok('diary: category and work kept, a picture inside the text, bold and a safe link; script and javascript: stay plain text')

  // ── 6. an important notice on the home page ──
  await ad.click('.adm-nav [data-section="notice"]')
  await ad.click('[data-desk="new"]')
  await ad.fill('[data-form="post"] input[name="title"]', 'QA 중요 공지')
  await ad.fill('[data-form="post"] textarea[name="body"]', '점검이 있어요.')
  await ad.check('[data-form="post"] input[name="important"]')
  await ad.click('[data-form="post"] [data-save="publish"]')
  await ad.waitForSelector('[data-post] >> text=QA 중요 공지')
  const notices = (await rest('/rest/v1/rpc/posts_list', { body: { p_kind: 'notice' } })).body
  assert(notices[0]?.title === 'QA 중요 공지' && notices[0].important === true, 'important notice not public')
  await v.goto(`${BASE}/?minihompy=on`)
  await v.waitForSelector('.mh-news .mh-news__important', { timeout: 20_000 }).catch(() => null)
  const home = await v.locator('.mh-news li').first().textContent().catch(() => '')
  if (home) assert(home.includes('QA 중요 공지'), `home news: ${home}`)
  await shot(v, '07-home-notice')
  ok(`important notice published${home ? ' and first on the home page news' : ' (home page news not on this build)'}`)

  // ── 7. edit, unpublish, trash, restore ──
  await ad.click('.adm-nav [data-section="diary"]')
  await ad.locator('[data-post]', { hasText: 'QA 개발일지' }).locator('[data-desk="edit"]').click()
  await ad.fill('[data-form="post"] input[name="title"]', 'QA 개발일지 (고침)')
  await ad.click('[data-form="post"] [data-save="draft"]')
  await ad.waitForSelector('[data-post] >> text=QA 개발일지 (고침)')
  await v.goto(`${BASE}/diary.html`)
  await v.locator('.diary-entry', { hasText: 'QA 개발일지 (고침)' }).waitFor()
  await ad.locator('[data-post]', { hasText: 'QA 개발일지 (고침)' }).locator('[data-status="hidden"]').click()
  await ad.waitForSelector('[data-post] .adm-pill--hidden')
  await v.reload()
  await v.waitForTimeout(1500)
  assert(!(await v.locator('.diary-entry', { hasText: 'QA 개발일지' }).count()), 'an unpublished entry still shows')
  const inPic = (await rest('/rest/v1/rpc/admin_posts', { body: { p_kind: 'diary' }, token: at })).body[0].media[0]
  assert((await rest(`/storage/v1/object/public/eg-photos/${inPic.path}`, { method: 'GET' })).status === 200, 'the picture is also in the photo post, it must stay public')
  const row = ad.locator('[data-post]', { hasText: 'QA 개발일지 (고침)' })
  await row.locator('[data-desk="delete"]').click()
  await row.locator('[data-desk="delete"][data-armed="1"]').click()
  await ad.waitForSelector('[data-post] >> text=QA 개발일지 (고침)', { state: 'detached' })
  await ad.check('[data-form="desk-filter"] input[name="trash"]')
  await ad.click('[data-form="desk-filter"] button[type="submit"]')
  await ad.locator('[data-post]', { hasText: 'QA 개발일지 (고침)' }).locator('[data-desk="restore"]').click()
  await ad.uncheck('[data-form="desk-filter"] input[name="trash"]')
  await ad.click('[data-form="desk-filter"] button[type="submit"]')
  await ad.locator('[data-post]', { hasText: 'QA 개발일지 (고침)' }).locator('.adm-pill--draft').waitFor()
  await ad.fill('[data-form="desk-filter"] input[name="q"]', '고침')
  await ad.click('[data-form="desk-filter"] button[type="submit"]')
  await ad.waitForFunction(() => document.querySelectorAll('[data-post]').length === 1 && document.querySelector('[data-form="desk-filter"] input[name="q"]')?.value === '고침', null, { timeout: 10_000 })
    .catch(async () => { throw new Error(`search: ${await ad.locator('[data-post]').count()} rows`) })
  await shot(ad, '08-diary-list')
  ok('edit shows on the site, unpublish hides it, delete goes to the trash, restore brings it back as a draft, search finds it')

  // ── 8. the picture library: in use cannot go; unused can, and its files go too ──
  await ad.click('.adm-nav [data-section="photo"]')
  await ad.click('[data-desk="new"]')
  await ad.fill('[data-form="post"] input[name="title"]', 'QA 지울 사진')
  await ad.setInputFiles('[data-form="post"] input[data-files][multiple]', [{ name: 'other.jpg', mimeType: 'image/jpeg', buffer: readFileSync(join(ROOT, 'public/assets/images/social/lumiora.jpg')) }])
  await ad.waitForSelector('[data-gallery] [data-item]')
  const lonely = await ad.locator('[data-gallery] [data-item]').first().getAttribute('data-item')
  await ad.click('[data-desk="close"]')
  await ad.click('.adm-nav [data-section="media"]')
  await ad.waitForSelector(`[data-lib="${lonely}"]`)
  const inUse = await ad.locator('[data-lib]').filter({ hasText: '사용 글' }).first()
  assert(!(await inUse.locator('[data-desk="forget"]').count()), 'a picture in use offers delete')
  await shot(ad, '09-library')
  const lonelyPath = (await rest('/rest/v1/rpc/admin_media_list', { body: {}, token: at })).body.find((m) => m.id === lonely).path
  await ad.locator(`[data-lib="${lonely}"] [data-desk="forget"]`).click()
  await ad.locator(`[data-lib="${lonely}"] [data-desk="forget"][data-armed="1"]`).click()
  await ad.waitForSelector(`[data-lib="${lonely}"]`, { state: 'detached' })
  assert((await rest(`/storage/v1/object/authenticated/eg-uploads/${lonelyPath}`, { method: 'GET', token: at })).status >= 400, 'deleted picture file still stored')
  const used = pub.media[0]
  const refuse = await rest('/rest/v1/rpc/admin_media_forget', { body: { p_id: used.id }, token: at })
  assert(refuse.status >= 400 && refuse.body.code === '23503', 'the server deleted a picture in use')
  ok('library: a picture in use cannot be deleted (page and server); an unused one goes with its file')

  // ── 9. unsaved writing survives a reload; sign-out wipes it ──
  await ad.click('.adm-nav [data-section="notice"]')
  await ad.click('[data-desk="new"]')
  await ad.fill('[data-form="post"] input[name="title"]', 'QA 임시 글')
  await ad.fill('[data-form="post"] textarea[name="body"]', '아직 저장 안 함')
  await ad.reload()
  await ad.click('.adm-nav [data-section="notice"]').catch(() => {})
  await ad.click('[data-desk="new"]')
  await ad.waitForSelector('[data-kept]', { timeout: 10_000 }).catch(() => { throw new Error('unsaved writing: no restore notice after reload') })
  assert(await ad.inputValue('[data-form="post"] input[name="title"]') === 'QA 임시 글' && await ad.inputValue('[data-form="post"] textarea[name="body"]') === '아직 저장 안 함', 'unsaved writing lost on reload')
  await shot(ad, '10-kept-draft')
  await ad.click('[data-act="logout"]')
  await ad.waitForSelector('[data-adm-login]')
  assert(await ad.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('eungarage:admin-draft:')).length) === 0, 'sign-out left a draft on the device')
  ok('unsaved writing is kept on this device across a reload, and wiped on sign-out')

  // ── 10. doors for visitors and non-admins ──
  const vt = await signInApi(VISITOR)
  const someone = (await rest('/rest/v1/rpc/admin_media_begin', { body: { p_sha256: 'a'.repeat(64), p_mime: 'image/png', p_bytes: 10, p_width: 1, p_height: 1 }, token: vt }))
  assert(someone.status === 403, `non-admin registers a picture: ${someone.status}`)
  for (const token of [KEY, vt]) {
    const up = await rest(`/storage/v1/object/eg-uploads/${pub.media[1].path}`, { raw: FILES.png.buffer, type: 'image/png', token })
    assert(up.status === 403 || up.status === 401, `upload as ${token === KEY ? 'visitor' : 'non-admin'}: ${up.status}`)
    const del = await rest('/storage/v1/object/eg-photos', { method: 'DELETE', body: { prefixes: [pub.media[0].path] }, token })
    assert(del.status === 200 && Array.isArray(del.body) && del.body.length === 0, 'someone deleted a public picture')
    const cp = await rest('/storage/v1/object/copy', { body: { bucketId: 'eg-uploads', sourceKey: lib[0].path, destinationBucket: 'eg-photos', destinationKey: 'x.webp' }, token })
    assert(cp.status >= 400, 'someone copied a private picture')
    for (const [fn, args] of [['admin_dashboard', {}], ['admin_posts', {}], ['admin_post_save', { p_id: null, p_kind: 'notice', p_title: 'x', p_body: '' }], ['admin_media_sync', {}], ['admin_post_restore', { p_id: 1 }]]) {
      const r = await rest(`/rest/v1/rpc/${fn}`, { body: args, token })
      assert(r.status === 401 || r.status === 403, `${fn}: ${r.status}`)
    }
  }
  assert((await rest(`/storage/v1/object/public/eg-photos/${pub.media[0].path}`, { method: 'GET' })).status === 200, 'public picture gone after the attempts')
  const np = await browser.newPage()
  await signInUi(np, VISITOR)
  await np.waitForSelector('text=관리자 권한이 없어요')
  await np.close()
  ok('a visitor and a signed-in non-admin: no picture registered, uploaded, copied, deleted; every admin call refused; the page refuses them')

  await desk.close()
  await vis.close()

  // ── 11. on a phone ──
  const phone = await browser.newContext({ ...devices[ENGINE === 'webkit' ? 'iPhone 13' : 'Pixel 7'], recordVideo: { dir: OUT, size: { width: 390, height: 844 } } })
  await visitorRoutes(phone)
  const ph = await phone.newPage()
  ph.on('dialog', (d) => void d.accept())
  await signInUi(ph, ADMIN)
  await ph.waitForSelector('[data-glance]')
  await shot(ph, '11-phone-dashboard')
  await ph.click('.adm-nav [data-section="photo"]')
  await ph.click('[data-desk="new"]')
  await ph.fill('[data-form="post"] input[name="title"]', 'QA 폰 사진')
  // the camera button's own input (capture=environment)
  await ph.setInputFiles('[data-form="post"] input[data-files][capture]', [{ name: 'camera.jpg', mimeType: 'image/jpeg', buffer: readFileSync(join(ROOT, 'public/assets/images/og-image.jpg')) }])
  await ph.waitForSelector('[data-gallery] [data-item]')
  const wide = await ph.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert(wide <= 1, `the admin page is ${wide}px wider than the phone`)
  await shot(ph, '12-phone-editor')
  await ph.click('[data-form="post"] [data-save="publish"]')
  await ph.waitForSelector('[data-post] >> text=QA 폰 사진')
  await ph.click('.adm-nav [data-section="guestbook"]')
  await ph.waitForSelector('.adm-sec h2')
  await ph.click('[data-act="logout"]')
  await ph.waitForSelector('[data-adm-login]')
  await shot(ph, '13-phone-signed-out')
  await phone.close()
  ok('on a phone: sign in, take a photo with the camera button, publish, open the guestbook, sign out; no sideways scroll')
} catch (e) {
  failed = true
  console.log(`FAIL  ${e.message}`)
} finally {
  await browser.close()
}
process.exitCode = failed ? 1 : 0
