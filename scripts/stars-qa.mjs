/**
 * STARS headless QA (EUNGARAGE 2.0): the starlight server page, end to end,
 * against a running dev server with the dev-only test stars (?stardemo=1).
 *
 *   npx vite --mode v2 --port 4334 --strictPort &
 *   node scripts/stars-qa.mjs [base=http://localhost:4334] [out=~/Developer/eungarage-qa/stars]
 *
 * Desktop 1440×900 (mouse, wheel, keys) and phone 390×844 (touch: drag and
 * two-finger pinch through CDP touch events). Proves: the opening (tilt and
 * telescope iris), pan, zoom, select, search, fly-to, deep link, share
 * (clipboard), save photo (the download event and the PNG), report, the
 * "not open yet" supporter dialog, off / error+retry / empty states,
 * reduced motion, English. Screenshots, the downloaded PNGs and two short
 * webm clips go to the output folder. Headless only: no window opens.
 */
import { chromium } from '@playwright/test'
import { mkdirSync, renameSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const BASE = process.argv[2] ?? 'http://localhost:4334'
const OUT = process.argv[3] ?? join(homedir(), 'Developer/eungarage-qa/stars')
mkdirSync(OUT, { recursive: true })
const VID = join(OUT, '_video')
mkdirSync(VID, { recursive: true })

const results = []
let failed = 0
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail: String(detail) })
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`)
}

const view = async (page) => {
  const v = await page.getAttribute('[data-sky-frame]', 'data-view')
  const [cx, cy, z] = (v ?? '0,0,0').split(',').map(Number)
  return { cx, cy, z }
}
const settled = (page) => page.waitForFunction(() => {
  const f = document.querySelector('[data-sky-frame]')
  return f && !f.dataset.flying && f.dataset.skyState && f.dataset.skyState !== 'loading'
}, null, { timeout: 8000 })
const idle = (page) => page.waitForFunction(() => !document.querySelector('[data-sky-frame]')?.dataset.flying, null, { timeout: 8000 })
/** The server stars in the window, with their page coordinates. */
const visibleStars = (page) => page.evaluate(() => {
  const f = document.querySelector('[data-sky-stage]').getBoundingClientRect()
  return [...document.querySelectorAll('[data-sky-stars] li')].map((li) => {
    const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(li.style.transform)
    return m ? { code: li.dataset.code, x: f.left + Number(m[1]), y: f.top + Number(m[2]), fx: Number(m[1]), fy: Number(m[2]), fw: f.width, fh: f.height } : null
  }).filter((s) => s && s.fx > 70 && s.fy > 70 && s.fx < s.fw - 70 && s.fy < s.fh - 70)
})
const starOnScreen = async (page, code) => {
  const all = await page.evaluate((c) => {
    const f = document.querySelector('[data-sky-stage]').getBoundingClientRect()
    const li = document.querySelector(`[data-sky-stars] li[data-code="${c}"]`)
    const m = li && /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(li.style.transform)
    return m ? { x: Number(m[1]), y: Number(m[2]), w: f.width, h: f.height } : null
  }, code)
  return all
}
const inFrame = (p, margin = 10) => p && p.x >= margin && p.y >= margin && p.x <= p.w - margin && p.y <= p.h - margin
const pngSize = (file) => {
  const b = readFileSync(file)
  return b.slice(1, 4).toString() === 'PNG' ? { w: b.readUInt32BE(16), h: b.readUInt32BE(20), bytes: b.length } : null
}
const shot = async (page, name, full = false) => page.screenshot({ path: join(OUT, `${name}.png`), fullPage: full })

const browser = await chromium.launch({ headless: true })
const errors = []
const watch = (page, tag) => {
  page.on('pageerror', (e) => errors.push(`${tag}: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag}: ${m.text()}`) })
}

// ── Desktop 1440×900 ────────────────────────────────────────────────────────
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: VID, size: { width: 1440, height: 900 } }, acceptDownloads: true })
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE })
  const page = await ctx.newPage()
  watch(page, 'desktop')
  await page.goto(`${BASE}/stars.html?stardemo=1`, { waitUntil: 'domcontentloaded' })
  // Never blank: a sky frame is on screen from the first paint.
  const first = await page.evaluate(() => {
    const f = document.querySelector('.sky-frame')
    const r = f?.getBoundingClientRect()
    return r ? { w: Math.round(r.width), h: Math.round(r.height), bg: getComputedStyle(f).backgroundImage.slice(0, 15) } : null
  })
  check('entering: a sky frame is painted at once (static sky before the script)', first && first.w > 400 && first.h > 300 && first.bg.startsWith('linear-gradient'), JSON.stringify(first))
  await page.waitForSelector('[data-sky-frame][data-sky-opening]')
  const opening = await page.getAttribute('[data-sky-frame]', 'data-sky-opening')
  const v0 = await view(page)
  await page.waitForTimeout(500)
  await page.locator('[data-sky-frame]').scrollIntoViewIfNeeded()
  await shot(page, 'desktop-01-entering-tilt')
  await settled(page)
  const v1 = await view(page)
  check('entering from the menu: the view tilts up from the roofs to the sky', opening === 'tilt' && v0.cy > v1.cy + 100, `${opening} cy ${v0.cy} → ${v1.cy}`)
  const n = await page.locator('.sky-star').count()
  check('the test stars load (16, labelled as test data)', n === 16 && await page.locator('[data-sky-demo]').isVisible(), `${n}`)
  await shot(page, 'desktop-02-ready')

  // Pan: drag left → the view moves right.
  const fb = await page.locator('[data-sky-stage]').boundingBox()
  await page.mouse.move(fb.x + fb.width * 0.6, fb.y + fb.height * 0.5)
  await page.mouse.down()
  for (let i = 1; i <= 10; i++) await page.mouse.move(fb.x + fb.width * 0.6 - i * 25, fb.y + fb.height * 0.5 + i * 4)
  await page.mouse.up()
  const v2 = await view(page)
  check('pan: dragging moves the sky with the pointer', v2.cx > v1.cx + 50, `cx ${v1.cx} → ${v2.cx}`)
  check('pan: a drag does not open a star', !(await page.getAttribute('[data-sky-frame]', 'data-selected')))

  // Zoom: wheel, buttons, keys.
  await page.mouse.move(fb.x + fb.width / 2, fb.y + fb.height / 2)
  await page.mouse.wheel(0, -400)
  await page.waitForTimeout(150)
  const v3 = await view(page)
  check('zoom: the wheel zooms in about the pointer', v3.z > v2.z * 1.5, `z ${v2.z} → ${v3.z}`)
  await page.click('[data-sky-zoom="out"]')
  await idle(page)
  const v4 = await view(page)
  check('zoom: the − button zooms out', v4.z < v3.z, `z ${v3.z} → ${v4.z}`)
  await page.click('[data-sky-zoom="in"]')
  await idle(page)
  check('zoom: the + button zooms in', (await view(page)).z > v4.z)
  await page.locator('[data-sky-frame]').focus()
  const k0 = await view(page)
  await page.keyboard.press('ArrowRight')
  await idle(page)
  const k1 = await view(page)
  await page.keyboard.press('+')
  await idle(page)
  const k2 = await view(page)
  await page.keyboard.press('0')
  await idle(page)
  const k3 = await view(page)
  check('keyboard: arrows pan, + zooms, 0 resets', k1.cx > k0.cx && k2.z > k1.z && Math.abs(k3.z - 1) < 1e-3, `${JSON.stringify([k0, k1, k2, k3])}`)
  await shot(page, 'desktop-03-zoomed-and-reset')

  // Select: click a star in the window.
  const vis = await visibleStars(page)
  const target = vis[0]
  await page.mouse.click(target.x, target.y)
  await page.waitForSelector('.sky-card.is-star')
  await idle(page)
  const name = (await page.textContent('#sky-card-name')).trim()
  const code = (await page.textContent('[data-sky-code]')).trim()
  check('select: tapping a star opens its card (name, code, date, message)', name.startsWith('테스트 별') && code === target.code && await page.locator('.sky-card time').count() === 1, `${name} ${code}`)
  check('select: the address carries the star', new URL(page.url()).searchParams.get('star') === code, page.url())
  check('select: the view comes close to the star', (await view(page)).z >= 2.99 && inFrame(await starOnScreen(page, code)))
  await shot(page, 'desktop-04-star-card')

  // Share: the link is on the clipboard.
  await page.click('[data-sky-share]')
  await page.waitForTimeout(200)
  const clip = await page.evaluate(() => navigator.clipboard.readText())
  check('share: the copy button puts stars.html?star=CODE on the clipboard', clip === `${BASE}/stars.html?star=${code}`, clip)

  // Save the star's photo.
  const [dl1] = await Promise.all([page.waitForEvent('download'), page.click('[data-sky-photo]')])
  const f1 = join(OUT, `photo-${dl1.suggestedFilename()}`)
  await dl1.saveAs(f1)
  const p1 = pngSize(f1)
  check('save photo (star): a PNG download named for the star', dl1.suggestedFilename() === `eungarage-${code.toLowerCase()}.png` && p1 && p1.w === 1600 && p1.bytes > 50_000, `${dl1.suggestedFilename()} ${JSON.stringify(p1)}`)

  // Report.
  await page.click('[data-sky-report] summary')
  await page.click('[data-sky-report-form] button[type="submit"]')
  await page.waitForSelector('[data-sky-report-msg][data-ok]')
  check('report: a friendly thank-you', /고마워요/.test(await page.textContent('[data-sky-report-msg]')))

  // Escape closes the card; the address drops the star.
  await page.locator('[data-sky-frame]').focus()
  await page.keyboard.press('Escape')
  check('Escape closes the card and the address', !(await page.locator('.sky-card.is-star').count()) && !new URL(page.url()).searchParams.get('star'))

  // Search by name → one result → it flies there.
  await page.fill('#sky-q', '테스트 별 07')
  await page.click('.sky-search button[type="submit"]')
  await page.waitForFunction(() => document.querySelector('#sky-card-name')?.textContent?.includes('테스트 별 07'))
  await page.waitForFunction(() => !!document.querySelector('[data-sky-frame]').dataset.flying || true)
  await idle(page)
  const s07 = await page.evaluate(() => document.querySelector('[data-sky-code]').textContent)
  check('search: by name finds and flies to the star', inFrame(await starOnScreen(page, s07)), s07)
  await shot(page, 'desktop-05-search-name')
  // Search by code, typed loosely.
  await page.fill('#sky-q', 'star testcd')
  await page.click('.sky-search button[type="submit"]')
  await page.waitForFunction(() => document.querySelector('[data-sky-code]')?.textContent === 'STAR-TESTCD')
  await idle(page)
  check('search: by code (any spelling) finds it', inFrame(await starOnScreen(page, 'STAR-TESTCD')))
  // A search with several results lists them; "go" flies.
  await page.fill('#sky-q', '테스트 별 1')
  await page.click('.sky-search button[type="submit"]')
  await page.waitForFunction(() => document.querySelectorAll('.sky-result').length === 7)
  check('search: several matches are listed', await page.locator('.sky-result').count() === 7)
  await page.click('.sky-result >> nth=3')
  await idle(page)
  const goCode = await page.textContent('[data-sky-code]')
  check('fly-to: a result flies the view to its star', inFrame(await starOnScreen(page, goCode)), goCode)
  await page.fill('#sky-q', '없는 별 이름')
  await page.click('.sky-search button[type="submit"]')
  await page.waitForSelector('.sky-results__none')
  check('search: nothing found says so', /없어요/.test(await page.textContent('.sky-results__none')))

  // Today's stars → fly-to, recorded in the clip.
  await page.click('[data-sky-zoom="home"]')
  await idle(page)
  await page.locator('.sky-today').scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await page.click('.sky-today .sky-sticker >> nth=1')
  await page.locator('[data-sky-frame]').scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
  await shot(page, 'desktop-06-flying')
  await idle(page)
  const tCode = await page.textContent('[data-sky-code]')
  check('fly-to: a sticker in “오늘 뜬 별” flies to its star', inFrame(await starOnScreen(page, tCode)), tCode)
  await page.waitForTimeout(600)

  // Save the whole view.
  await page.click('[data-sky-close]')
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('[data-sky-save]')])
  const f2 = join(OUT, `photo-${dl2.suggestedFilename()}`)
  await dl2.saveAs(f2)
  const p2 = pngSize(f2)
  check('save photo (view): a PNG download of the sky', /^eungarage-night-sky-\d{8}\.png$/.test(dl2.suggestedFilename()) && p2 && p2.w === 1600, `${dl2.suggestedFilename()} ${JSON.stringify(p2)}`)

  // The supporter star: preview, and "not open yet".
  await page.locator('.sky-adopt').scrollIntoViewIfNeeded()
  await page.click('.sky-opt:has(input[value="heart"])')
  await page.click('.sky-opt:has(input[value="mint"])')
  await page.click('.sky-opt:has(input[value="3"])')
  await page.fill('[data-adopt-input]', '미리 보는 별')
  check('supporter preview: shape, colour, size and name show', (await page.getAttribute('[data-sky-adopt]', 'data-pick')) === 'heart,mint,3' && /미리 보는 별/.test(await page.textContent('[data-adopt-name]')))
  const req = []
  page.on('request', (r) => { if (!/\.(ts|js|css|svg|png|webp|woff2?)(\?|$)/.test(r.url()) && !r.url().includes('/@')) req.push(r.url()) })
  await page.click('[data-adopt-go]')
  await page.waitForSelector('dialog[data-adopt-dialog][open]')
  check('“응원의 별 달기”: explains it is not open, sends nothing', /아직 열리지 않았어요/.test(await page.textContent('dialog[open]')) && req.length === 0, req.join(' '))
  await shot(page, 'desktop-07-adopt-not-open')
  await page.click('[data-adopt-close]')
  check('the dialog closes', !(await page.locator('dialog[open]').count()))
  await shot(page, 'desktop-08-full-page', true)
  const video = page.video()
  await ctx.close()
  renameSync(await video.path(), join(OUT, 'stars-enter-and-fly.webm'))
}

// ── Deep link, telescope iris (recorded) ───────────────────────────────────
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: VID, size: { width: 1440, height: 900 } } })
  const page = await ctx.newPage()
  watch(page, 'telescope')
  await page.goto(`${BASE}/stars.html?stardemo=1&from=telescope`, { waitUntil: 'domcontentloaded' })
  const early = await page.evaluate(() => document.documentElement.getAttribute('data-stars-from'))
  await page.waitForSelector('[data-sky-frame][data-sky-opening]')
  const opening = await page.getAttribute('[data-sky-frame]', 'data-sky-opening')
  const irisOn = await page.evaluate(() => document.querySelector('[data-sky-frame]').classList.contains('is-iris'))
  // Mid-opening: the ring part way out (the frame's top half is in the window).
  await page.waitForFunction(() => {
    const m = /circle\(([\d.]+)px/.exec(getComputedStyle(document.querySelector('.sky-stage')).clipPath)
    return m && Number(m[1]) > 150
  }, null, { timeout: 3000, polling: 16 })
  await shot(page, 'desktop-09-telescope-iris')
  check('from the telescope: the eyepiece is round before the script, then opens (iris)', early === 'telescope' && opening === 'iris' && irisOn, `${early} ${opening} ${irisOn}`)
  await settled(page)
  await page.waitForTimeout(400)
  check('from the telescope: the opening ends with the whole sky and the address forgets `from`', !(await page.evaluate(() => document.querySelector('[data-sky-frame]').classList.contains('is-iris'))) && !page.url().includes('from='))
  check('from the telescope: the way back goes to the garage', (await page.getAttribute('.sky-back', 'href')) === '/index.html#garage')
  await page.waitForTimeout(500)

  await page.goto(`${BASE}/stars.html?stardemo=1&star=star-testgh`)
  await page.waitForSelector('.sky-card.is-star')
  await idle(page)
  const v = await view(page)
  check('deep link: ?star=CODE opens straight onto the star (no tilt), card open', (await page.getAttribute('[data-sky-frame]', 'data-sky-opening')) === 'none' && (await page.textContent('[data-sky-code]')) === 'STAR-TESTGH' && v.z >= 2.99 && inFrame(await starOnScreen(page, 'STAR-TESTGH')), JSON.stringify(v))
  await shot(page, 'desktop-10-deep-link')
  await page.waitForTimeout(800)
  await page.goto(`${BASE}/stars.html?stardemo=1&star=STAR-ZZZZZZ`)
  await settled(page)
  await page.waitForTimeout(150)
  check('deep link: an unknown star says so, sky still there', /찾지 못했어요/.test(await page.textContent('[data-sky-toast]')))
  await page.goto(`${BASE}/stars.html?stardemo=1&from=archive`)
  await settled(page)
  check('from the archive: the way back is the archive', (await page.getAttribute('.sky-back', 'href')) === '/index.html#archive')
  const video = page.video()
  await ctx.close()
  renameSync(await video.path(), join(OUT, 'stars-telescope-iris-and-deep-link.webm'))
}

// ── States: off, error + retry, empty; reduced motion; English ────────────────
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  watch(page, 'states')
  // A drag in the middle of the opening takes over, and the controls come back.
  await page.goto(`${BASE}/stars.html?stardemo=1`)
  await page.waitForSelector('[data-sky-frame].is-opening')
  const ob = await page.locator('[data-sky-stage]').boundingBox()
  await page.mouse.move(ob.x + 400, ob.y + 200)
  await page.mouse.down()
  await page.mouse.move(ob.x + 300, ob.y + 260, { steps: 6 })
  await page.mouse.up()
  await page.waitForTimeout(700)
  check('a drag during the opening takes over; the controls come back', !(await page.evaluate(() => document.querySelector('[data-sky-frame]').classList.contains('is-opening'))) && Number(await page.locator('.sky-zoom').evaluate((e) => getComputedStyle(e).opacity)) === 1)
  await page.goto(`${BASE}/stars.html`)
  await settled(page)
  const st = await page.getAttribute('[data-sky-frame]', 'data-sky-state')
  const fb = await page.locator('[data-sky-stage]').boundingBox()
  const a = await view(page)
  await page.mouse.move(fb.x + 500, fb.y + 300)
  await page.mouse.down()
  await page.mouse.move(fb.x + 300, fb.y + 380, { steps: 8 })
  await page.mouse.up()
  const b = await view(page)
  check('no server: plain message, no stars, search off, the sky still explorable', st === 'off' && await page.locator('.sky-star').count() === 0 && await page.locator('#sky-q').isDisabled() && b.cx !== a.cx && /연결 전/.test(await page.textContent('[data-sky-status]')), `${st} ${a.cx}→${b.cx}`)
  await page.locator('[data-sky-frame]').scrollIntoViewIfNeeded()
  await shot(page, 'desktop-11-no-server')
  await page.goto(`${BASE}/stars.html?stardemo=error`)
  await settled(page)
  check('server error: says so, with a retry', (await page.getAttribute('[data-sky-frame]', 'data-sky-state')) === 'error' && await page.locator('[data-sky-retry]').isVisible())
  await page.locator('[data-sky-frame]').scrollIntoViewIfNeeded()
  await shot(page, 'desktop-12-error-retry')
  await page.click('[data-sky-retry]')
  await settled(page)
  check('server error: retry loads the stars', (await page.getAttribute('[data-sky-frame]', 'data-sky-state')) === 'ready' && await page.locator('.sky-star').count() === 16)
  await page.goto(`${BASE}/stars.html?stardemo=empty`)
  await settled(page)
  check('empty server: “no stars yet”', (await page.getAttribute('[data-sky-frame]', 'data-sky-state')) === 'empty' && /아직/.test(await page.textContent('[data-sky-status]')))
  await page.goto(`${BASE}/stars.html?stardemo=1&lang=en`)
  await settled(page)
  check('English: the page and the sky speak English', (await page.textContent('h1')).trim() === 'Starlight Server' && /keepsake stars are in the sky/.test(await page.textContent('[data-sky-status]')) && (await page.textContent('.sky-back')).includes('Back to the garage'))
  await page.locator('[data-sky-frame]').scrollIntoViewIfNeeded()
  await shot(page, 'desktop-13-english')
  await page.evaluate(() => { try { localStorage.removeItem('eungarage:lang') } catch { /* */ } })
  await ctx.close()

  const rctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  const rp = await rctx.newPage()
  watch(rp, 'reduced')
  await rp.goto(`${BASE}/stars.html?stardemo=1&from=telescope`)
  await settled(rp)
  const ro = await rp.getAttribute('[data-sky-frame]', 'data-sky-opening')
  const rv = await rp.getAttribute('[data-sky-frame]', 'data-view')
  await rp.click('.sky-today .sky-sticker >> nth=0')
  const flying = await rp.getAttribute('[data-sky-frame]', 'data-flying')
  check('reduced motion: no iris or tilt, and “go to star” jumps without a flight', ro === 'none' && !flying, `${ro} ${rv} flying=${flying}`)
  await rctx.close()
}

// ── Phone 390×844, touch ────────────────────────────────────────────────────
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true })
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE })
  const page = await ctx.newPage()
  watch(page, 'phone')
  const cdp = await ctx.newCDPSession(page)
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1, radiusX: 4, radiusY: 4, force: 1 })) })
  await page.goto(`${BASE}/stars.html?stardemo=1`)
  await settled(page)
  await page.locator('[data-sky-frame]').scrollIntoViewIfNeeded()
  await page.waitForTimeout(200)
  await shot(page, 'phone-01-ready')
  const fb = await page.locator('[data-sky-stage]').boundingBox()
  const cx = fb.x + fb.width / 2
  const cy = fb.y + fb.height / 2
  const scroll0 = await page.evaluate(() => scrollY)
  const a = await view(page)
  // One finger drags the sky (and not the page).
  await touch('touchStart', [[cx + 80, cy]])
  for (let i = 1; i <= 8; i++) await touch('touchMove', [[cx + 80 - i * 20, cy + i * 3]])
  await touch('touchEnd', [])
  const b = await view(page)
  check('touch: one finger pans the sky, the page does not scroll', b.cx > a.cx + 40 && (await page.evaluate(() => scrollY)) === scroll0, `cx ${a.cx}→${b.cx}`)
  // Two fingers pinch out → zoom in.
  await touch('touchStart', [[cx - 30, cy], [cx + 30, cy]])
  for (let i = 1; i <= 8; i++) await touch('touchMove', [[cx - 30 - i * 10, cy], [cx + 30 + i * 10, cy]])
  await touch('touchEnd', [])
  const c = await view(page)
  check('touch: a two-finger pinch zooms', c.z > b.z * 1.8, `z ${b.z}→${c.z}`)
  await shot(page, 'phone-02-pinched')
  await page.click('[data-sky-zoom="home"]')
  await idle(page)
  // Tap a star.
  const vis = await visibleStars(page)
  check('phone: test stars are in the window', vis.length > 0, `${vis.length}`)
  await page.touchscreen.tap(vis[0].x, vis[0].y)
  await page.waitForSelector('.sky-card.is-star')
  await idle(page)
  const code = (await page.textContent('[data-sky-code]')).trim()
  check('phone: a tap opens the star’s card', code === vis[0].code, code)
  await page.waitForTimeout(500)
  await shot(page, 'phone-03-card')
  await page.click('[data-sky-share]')
  await page.waitForTimeout(150)
  check('phone: share copies the link', (await page.evaluate(() => navigator.clipboard.readText())) === `${BASE}/stars.html?star=${code}`)
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-sky-photo]')])
  const f = join(OUT, `photo-phone-${dl.suggestedFilename()}`)
  await dl.saveAs(f)
  const p = pngSize(f)
  check('phone: save photo downloads a PNG the shape of the sky', p && p.h <= 2000 && p.h > p.w, JSON.stringify(p))
  await page.locator('[data-sky-frame]').scrollIntoViewIfNeeded()
  await page.fill('#sky-q', 'STAR-TEST89')
  await page.click('.sky-search button[type="submit"]')
  await page.waitForFunction(() => document.querySelector('[data-sky-code]')?.textContent === 'STAR-TEST89')
  await idle(page)
  check('phone: search by code flies to the star', inFrame(await starOnScreen(page, 'STAR-TEST89')))
  await page.goto(`${BASE}/stars.html?stardemo=1&star=STAR-TESTQR`)
  await page.waitForSelector('.sky-card.is-star')
  await idle(page)
  check('phone: deep link opens on the star', inFrame(await starOnScreen(page, 'STAR-TESTQR')))
  const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  check('phone: nothing wider than the screen', over <= 0, `${over}px`)
  await shot(page, 'phone-04-full-page', true)
  await ctx.close()
}

// ── The archive's eyepiece links here (2.0 preview only) ───────────────────
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  await page.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' })
  const link = page.locator('.archive__skyServer')
  check('garage hook: the telescope sky has a link to stars.html?from=archive', (await link.getAttribute('href')) === '/stars.html?from=archive')
  await ctx.close()
}

await browser.close()
check('no page errors or console errors', errors.length === 0, errors.slice(0, 5).join(' | '))
writeFileSync(join(OUT, 'results.json'), JSON.stringify({ base: BASE, at: new Date().toISOString(), failed, results }, null, 2))
console.log(`\n${results.length - failed}/${results.length} passed → ${OUT}`)
for (const f of ['stars-enter-and-fly.webm', 'stars-telescope-iris-and-deep-link.webm']) {
  try { console.log(`  ${f} ${Math.round(statSync(join(OUT, f)).size / 1024)} KB`) } catch { /* */ }
}
process.exitCode = failed ? 1 : 0
