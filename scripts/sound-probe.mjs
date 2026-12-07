// EUNGARAGE 2.0 — does every sound actually play on the site? (11-26)
//
//   npm run dev:v2   (and npm run db:local for the guestbook)
//   node scripts/sound-probe.mjs [base] [--engine chromium|webkit] [--mobile]
//
// Generating a file is not the same as hearing it on the page. This drives a
// real browser through the places each clip belongs to — the garage, the
// crew, the minihompy, the guestbook, the album, the stars, every arcade
// game — with the sound switched on the way a visitor does it, and records
// every HTMLMediaElement.play() the page makes: which clip (data-clip), from
// which file, whether it followed a gesture, and whether the browser let it
// start. Then it checks:
//   - every clip in src/data/audioRoles.ts that the site plays was heard
//   - nothing played before the first gesture (autoplay rules)
//   - no clip started twice within 80 ms (double triggers)
//   - the two volume knobs: saved levels are what the mixer's buses are set to
// and writes a JSON report next to the screenshots (default scratch dir).
import { chromium, webkit, devices } from '@playwright/test'
import fs from 'node:fs'

const args = process.argv.slice(2)
const BASE = args.find((a) => a.startsWith('http')) ?? 'http://localhost:4321'
const engine = args.includes('--engine') ? args[args.indexOf('--engine') + 1] : 'chromium'
const mobile = args.includes('--mobile')
const OUT = process.env.OUT ?? 'e2e/shots/sound-probe.json'

const EXPECT = {
  garage: ['shutter_open', 'welcome_chime', 'notify', 'cat_meow', 'ui_menu', 'cat_purr', 'pet_happy', 'sticker_stick', 'ui_open'],
  settle: ['keyboard_typing', 'tools_clink', 'chair_scoot', 'cup_set', 'cat_cushion'],
  pages: ['guestbook_post', 'album_open', 'star_twinkle'],
  games: ['round_tick', 'ideas_catch', 'memory_flip', 'memory_match', 'treat_sniff', 'story_place', 'rhythm_hit', 'tools_clink', 'sticker_stick', 'starfall_catch', 'bugs_squash', 'game_clear'],
  loops: ['night_ambience'],
}

const launcher = engine === 'webkit' ? webkit : chromium
// Chrome's real default: sound may start once the visitor has interacted with the page (--strict asks a gesture for every play)
const browser = await launcher.launch({ args: engine === 'chromium' && args.includes('--strict') ? ['--autoplay-policy=user-gesture-required'] : [] })
const ctxOpts = mobile ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 } }
if (engine !== 'webkit' && mobile) delete ctxOpts.defaultBrowserType

const heard = []
async function page(path, levels) {
  const ctx = await browser.newContext(ctxOpts)
  const p = await ctx.newPage()
  await p.addInitScript((lv) => {
    try {
      localStorage.setItem('eungarage:garageHinted', 'true')
      if (lv) localStorage.setItem('eungarage:levels', JSON.stringify(lv))
    } catch { /* */ }
    const w = window
    w.__plays = []
    w.__gesture = false
    for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, () => { w.__gesture = true }, true)
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      const rec = { t: Math.round(performance.now()), clip: this.dataset?.clip ?? null, src: (this.currentSrc || this.src).replace(location.origin, ''), gesture: w.__gesture, ok: null }
      w.__plays.push(rec)
      const pr = play.call(this)
      pr?.then?.(() => { rec.ok = true }, (e) => { rec.ok = false; rec.err = e?.name + ': ' + String(e?.message ?? '').slice(0, 80) })
      return pr
    }
  }, levels ?? null)
  const [pathOnly, hash] = path.split('#')
  await p.goto(`${BASE}${pathOnly}${pathOnly.includes('?') ? '&' : '?'}audiodebug${hash ? `#${hash}` : ''}`, { waitUntil: 'load' })
  return { p, ctx }
}
const tap = async (p, loc) => (mobile ? loc.tap() : loc.click())
async function soundOn(p) {
  const b = p.locator('[data-sound-toggle]').first()
  await tap(p, b)
  await p.waitForTimeout(300)
  if ((await b.getAttribute('aria-pressed')) !== 'true') { await tap(p, b); await p.waitForTimeout(300) }
}
async function collect(p, label) {
  const plays = await p.evaluate(() => window.__plays)
  for (const x of plays) heard.push({ ...x, where: label })
  return plays
}

// ── the garage ─────────────────────────────────────────────────────────────
{
  const { p, ctx } = await page('/')
  await p.waitForTimeout(1500)
  const early = await p.evaluate(() => window.__plays.length)
  await soundOn(p)
  await tap(p, p.locator('[data-alley-enter]').first())
  await p.waitForFunction(() => document.querySelectorAll('.thing').length > 0, null, { timeout: 30000 })
  await p.waitForTimeout(9000)
  const crew = async (id) => {
    // the wrapper is 0x0 with pointer-events off; the drawn body takes the touch
    const box = await p.locator(`[data-npc="${id}"] img`).first().boundingBox().catch(() => null)
    if (box) {
      if (mobile) await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 0.55)
      else await p.mouse.click(box.x + box.width / 2, box.y + box.height * 0.55)
    }
    await p.waitForTimeout(600)
    const pet = p.locator('[data-crew-menu] [data-act="pet"]').first()
    if (await pet.count()) { await tap(p, pet).catch(() => {}); await p.waitForTimeout(1600) }
    await p.keyboard.press('Escape').catch(() => {})
    await p.waitForTimeout(400)
  }
  await crew('reven')
  await crew('momo')
  // the crew go about their day: settle sounds, one per 6 s at most
  await p.waitForTimeout(Number(process.env.SETTLE_MS ?? 150000))
  const book = p.locator('[data-mh-stickers]').first()
  if (await book.count()) { await tap(p, book).catch(() => {}); await p.waitForTimeout(800); await p.keyboard.press('Escape').catch(() => {}) }
  const door = p.locator('[data-object="outside-door"]').first()
  await door.focus().catch(() => {})
  await p.keyboard.press('Enter').catch(() => {})
  await p.waitForTimeout(3000)
  await collect(p, 'garage')
  heard.push({ where: 'garage', clip: '__early', n: early })
  await ctx.close()
}

// ── guestbook (local server) ───────────────────────────────────────────────
{
  const { p, ctx } = await page('/guestbook.html')
  await p.waitForTimeout(1200)
  await soundOn(p)
  await tap(p, p.locator('[data-gb-open]').first()).catch(() => {})
  await p.waitForTimeout(800)
  const f = p.locator('[data-gb-form]').first()
  await f.locator('input[name="nickname"], input[name="name"]').first().fill('소리시험').catch(() => {})
  await f.locator('textarea').first().fill('[QA] 소리 확인용 편지 — 지워도 됩니다').catch(() => {})
  await f.locator('button[type="submit"]').first().click().catch(() => {})
  await p.waitForTimeout(2500)
  await collect(p, 'guestbook')
  await ctx.close()
}

// ── album ──────────────────────────────────────────────────────────────────
{
  const { p, ctx } = await page('/photo.html')
  await p.waitForTimeout(1200)
  await soundOn(p)
  await tap(p, p.locator('[data-photo-open]').first()).catch(() => {})
  await p.waitForTimeout(1200)
  await collect(p, 'album')
  await ctx.close()
}

// ── stars ──────────────────────────────────────────────────────────────────
{
  const { p, ctx } = await page('/stars.html')
  await p.waitForTimeout(2500)
  await soundOn(p)
  await tap(p, p.locator('[data-sky-frame]').first()).catch(() => {})
  await p.waitForTimeout(1500)
  const star = p.locator('[data-star]').first()
  if (await star.count()) { await tap(p, star).catch(() => {}); await p.waitForTimeout(1200) }
  const radio = p.locator('[data-sky-adopt] input[type="radio"]').nth(1)
  if (await radio.count()) { await radio.scrollIntoViewIfNeeded(); await tap(p, radio.locator('xpath=..')).catch(() => {}); await p.waitForTimeout(800) }
  await collect(p, 'stars')
  await ctx.close()
}

// ── every arcade game, played to the end with eager (random) input ─────────
const GAMES = ['ideas', 'memory', 'treat', 'story', 'tidy', 'starfall', 'bugs']
for (const id of (process.env.GAMES ? process.env.GAMES.split(',') : GAMES)) {
  const { p, ctx } = await page(`/?play=${id}#garage`)
  await p.waitForSelector('[data-game-start]', { timeout: 30000 }).catch(() => {})
  // the game covers the nav: its own switch (data-game-sound)
  await tap(p, p.locator('[data-game-sound]').first()).catch(() => {})
  await p.waitForTimeout(300)
  await tap(p, p.locator('[data-game-start]').first()).catch(() => {})
  await p.waitForTimeout(3600)
  const t0 = Date.now()
  const field = await p.locator('[data-game-box]').first().boundingBox().catch(() => null) ?? { x: 200, y: 150, width: 900, height: 550 }
  // keyboard-led games get keys, the rest get presses on whatever is pressable
  while (Date.now() - t0 < Number(process.env.GAME_MS ?? 95000)) {
    const done = await p.locator('[data-game-result], .game__result').count().catch(() => 0)
    if (done) break
    if (id === 'starfall') {
      await p.keyboard.press(['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp'][Math.floor(Math.random() * 4)]).catch(() => {})
      await p.waitForTimeout(90)
      continue
    }
    // only the play field: the header's ✕ / sound and the result card's buttons would end the run
    const targets = p.locator('[data-game-box] button:not([disabled]):visible')
    const n = await targets.count().catch(() => 0)
    if (n) await targets.nth(Math.floor(Math.random() * n)).click({ timeout: 500, force: true }).catch(() => {})
    else await p.mouse.click(field.x + Math.random() * field.width, field.y + 60 + Math.random() * (field.height - 80)).catch(() => {})
    await p.waitForTimeout(120)
  }
  await p.waitForTimeout(1500)
  const got = await collect(p, `game:${id}`)
  console.error(id, got.filter((x) => x.clip).map((x) => x.clip).join(' ').slice(0, 300))
  await ctx.close()
}

// ── the two knobs: saved levels reach the mixer ────────────────────────────
const knobs = {}
for (const lv of [{ music: 0.3, sfx: 0 }, { music: 0, sfx: 0.65 }]) {
  const { p, ctx } = await page('/', lv)
  await p.waitForTimeout(1200)
  await soundOn(p)
  await tap(p, p.locator('[data-alley-enter]').first())
  await p.waitForTimeout(3000)
  const snap = await p.evaluate(() => window.__audio?.mixer.snapshot() ?? null)
  knobs[JSON.stringify(lv)] = snap?.buses ?? null
  await ctx.close()
}
await browser.close()

// ── verdict ────────────────────────────────────────────────────────────────
const clips = new Set(heard.filter((x) => x.clip && x.clip !== '__early').map((x) => x.clip))
const loopsHeard = new Set(heard.filter((x) => !x.clip).map((x) => x.src.split('/').pop().replace('.m4a', '')))
const missing = Object.entries(EXPECT).flatMap(([k, list]) => list.filter((c) => !(k === 'loops' ? loopsHeard.has(c) : clips.has(c))).map((c) => `${k}:${c}`))
const early = heard.find((x) => x.clip === '__early')?.n ?? 0
const noGesture = heard.filter((x) => x.clip && x.clip !== '__early' && !x.gesture)
const blocked = heard.filter((x) => x.ok === false)
const doubles = []
const byClip = {}
for (const x of heard.filter((h) => h.clip && h.clip !== '__early')) (byClip[`${x.where}|${x.clip}`] ??= []).push(x.t)
for (const [k, ts] of Object.entries(byClip)) for (let i = 1; i < ts.length; i++) if (ts[i] - ts[i - 1] < 80) doubles.push(k)
const counts = {}
for (const x of heard) if (x.clip && x.clip !== '__early') counts[x.clip] = (counts[x.clip] ?? 0) + 1
const report = { engine, mobile, base: BASE, missing, earlyPlays: early, playsWithoutGesture: noGesture.length, blocked: blocked.map((x) => `${x.clip ?? x.src} — ${x.err}`), doubles, knobs, counts, loops: [...loopsHeard] }
fs.mkdirSync('e2e/shots', { recursive: true })
fs.writeFileSync(OUT, JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 1))
