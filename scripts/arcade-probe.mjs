// npm run dev:v2, then: SHOTS=<dir> node scripts/arcade-probe.mjs [ids] [desktop,phone]
// Headless walk of every arcade game through the shell: start screen, play,
// score, pause (button, blur, hidden tab), restart, finish, best saved, retry,
// quit back to the garage. Desktop 1440x900 and phone 390x844 touch.
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const BASE = process.env.BASE ?? 'http://localhost:4321'
const SHOTS = process.env.SHOTS ?? 'e2e/shots/arcade'
mkdirSync(SHOTS, { recursive: true })
const only = process.argv[2] ? process.argv[2].split(',') : null
const views = process.argv[3] ? process.argv[3].split(',') : ['desktop', 'phone']

const GAMES = ['starfall', 'bugs', 'ideas', 'memory', 'treat', 'story', 'tidy'].filter((g) => !only || only.includes(g))
const VIEW = {
  desktop: { viewport: { width: 1440, height: 900 } },
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function press(page, sel, touch) {
  const loc = page.locator(sel).first()
  await loc.waitFor({ state: 'visible', timeout: 15000 })
  if (touch) await loc.tap({ timeout: 5000 })
  else await loc.click({ timeout: 5000 })
}

/** A bot per game, run inside the page; returns a stop function name. */
const BOTS = {
  starfall: () => {
    // Follow the nearest star: there is no DOM for stars, so sweep.
    let dir = 'ArrowRight'
    let t = 0
    window.__bot = setInterval(() => {
      t++
      if (t % 25 === 0) {
        document.dispatchEvent(new KeyboardEvent('keyup', { key: dir, bubbles: true }))
        dir = dir === 'ArrowRight' ? 'ArrowLeft' : 'ArrowRight'
        document.dispatchEvent(new KeyboardEvent('keydown', { key: dir, bubbles: true }))
      }
    }, 40)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: dir, bubbles: true }))
  },
  bugs: () => {
    window.__bot = setInterval(() => {
      for (const c of document.querySelectorAll('.bug-cell[data-kind="bug"]')) {
        const r = c.getBoundingClientRect()
        c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, clientX: r.x + 5, clientY: r.y + 5 }))
        c.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, clientX: r.x + 5, clientY: r.y + 5 }))
      }
    }, 120)
  },
  ideas: () => {
    window.__bot = setInterval(() => {
      for (const c of document.querySelectorAll('.ideas__cell:is([data-kind="bulb"],[data-kind="star"],[data-kind="big"])')) {
        c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 3 }))
      }
    }, 150)
  },
  memory: () => {
    const seen = new Map()
    let i = 0
    window.__bot = setInterval(() => {
      const cards = [...document.querySelectorAll('.memory__card')]
      for (const [k, c] of cards.entries()) {
        const img = c.querySelector('.memory__face img')
        if (img) seen.set(k, img.getAttribute('src'))
      }
      const down = cards.map((c, k) => [c, k]).filter(([c]) => c.dataset.state === 'down')
      if (!down.length) return
      const up = cards.map((c, k) => [c, k]).filter(([c]) => c.dataset.state === 'up')
      const tap = (k) => cards[k].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 4 }))
      if (up.length === 1) {
        const want = seen.get(up[0][1])
        const match = down.find(([, k]) => seen.get(k) === want)
        tap(match ? match[1] : down[0][1])
        return
      }
      // A known pair face down?
      const byFace = new Map()
      for (const [, k] of down) if (seen.has(k)) byFace.set(seen.get(k), [...(byFace.get(seen.get(k)) ?? []), k])
      const pair = [...byFace.values()].find((v) => v.length >= 2)
      if (pair) return tap(pair[0])
      const unknown = down.find(([, k]) => !seen.has(k))
      tap(unknown ? unknown[1] : down[i++ % down.length][1])
    }, 260)
  },
  treat: () => {
    const DIRS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']
    const dirTo = (fx, fy, tx, ty) => DIRS[(((Math.round((Math.atan2(tx - fx, -(ty - fy)) * 180) / Math.PI / 45)) % 8) + 8) % 8]
    window.__bot = setInterval(() => {
      const room = document.querySelector('.treat__room')
      if (!room) return
      const n = Number(room.style.getPropertyValue('--n'))
      const cells = [...room.querySelectorAll('.treat__cell')]
      if (cells.some((c) => c.dataset.state === 'treat')) return
      const clues = cells.map((c, i) => [c, i]).filter(([c]) => c.dataset.state === 'clue').map(([c, i]) => {
        const p = c.querySelector('.treat__paws')
        // Only three prints point the way (11-28 rules); two and one say only how far.
        return { i, dir: p.dataset.dir || null, warm: Number(p.dataset.warmth) }
      })
      const fits = cells.map((c, i) => [c, i]).filter(([c, i]) => c.dataset.state === 'hidden' && clues.every((k) => {
        const fx = k.i % n, fy = Math.floor(k.i / n), tx = i % n, ty = Math.floor(i / n)
        const d = Math.max(Math.abs(tx - fx), Math.abs(ty - fy))
        const w = d <= 1 ? 3 : d === 2 ? 2 : 1
        return (k.dir === null || dirTo(fx, fy, tx, ty) === k.dir) && w === k.warm
      }))
      const pick = fits[0] ?? cells.map((c, i) => [c, i]).find(([c]) => c.dataset.state === 'hidden')
      pick?.[0].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 5 }))
    }, 300)
  },
  story: () => {
    let title = ''
    let tried = []
    let lastPlaced = 0
    window.__bot = setInterval(() => {
      const t = document.querySelector('.story__title')?.textContent ?? ''
      const panels = [...document.querySelectorAll('.story__panel')]
      if (!panels.length || document.querySelector('.story__panels.is-solved')) return
      if (t !== title) { title = t; tried = []; lastPlaced = 0 }
      const placed = panels.filter((p) => p.dataset.slot)
      const k = placed.length
      if (k < lastPlaced) for (let j = k + 1; j < tried.length; j++) tried[j] = new Set()
      lastPlaced = k
      tried[k] ??= new Set()
      const free = panels.map((p, i) => [p, i]).filter(([p, i]) => !p.dataset.slot && !tried[k].has(i))
      const choice = free[0] ?? panels.map((p, i) => [p, i]).find(([p]) => !p.dataset.slot)
      if (!choice) return
      tried[k].add(choice[1])
      choice[0].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 6 }))
      lastPlaced = k + 1
    }, 220)
  },
  tidy: () => {
    // Click a thing, then its own box; shoo REVEN when she comes. Real pointer events, as a hand.
    const down = (el) => el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, clientX: el.getBoundingClientRect().x + el.getBoundingClientRect().width / 2, clientY: el.getBoundingClientRect().y + el.getBoundingClientRect().height / 2 }))
    const up = (el) => el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, clientX: el.getBoundingClientRect().x + el.getBoundingClientRect().width / 2, clientY: el.getBoundingClientRect().y + el.getBoundingClientRect().height / 2 }))
    window.__bot = setInterval(() => {
      const root = document.querySelector('.v2g--tidy')
      if (!root) return
      const reven = root.querySelector('.tidy__reven:not([hidden])')
      if (reven && root.dataset.reven === 'here') { down(reven); return }
      const picked = root.querySelector('.tidy__thing.is-picked')
      if (picked) { const box = root.querySelector(`.tidy__box[data-kind="${picked.dataset.kind}"]`); if (box) down(box); return }
      const thing = root.querySelector('.tidy__thing')
      if (thing) { down(thing); up(thing) }
    }, 200)
  },
}

async function stopBot(page) {
  await page.evaluate(() => { clearInterval(window.__bot); cancelAnimationFrame(window.__bot); window.__bot = 0 })
}

async function walk(browser, id, view) {
  const touch = view === 'phone'
  const ctx = await browser.newContext({ ...VIEW[view], reducedMotion: 'no-preference' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  const log = []
  const ok = (cond, msg) => { log.push(`${cond ? 'ok  ' : 'FAIL'} ${msg}`) }
  try {
    await page.goto(`${BASE}/?play=${id}&${id}seed=5&ideaseed=5&memoryseed=5&treatseed=5&storyseed=5&tidyseed=5&starseed=5&bugseed=5#garage`, { waitUntil: 'load' })
    // The entrance: press OPEN while it is there; it goes by itself after.
    for (let i = 0; i < 60; i++) {
      const s = await page.evaluate(() => { const e = document.querySelector('[data-alley-enter]'); return { ready: !!e && !e.disabled && e.getBoundingClientRect().width > 0, start: !!document.querySelector('[data-game-start]') } })
      if (s.start) break
      if (s.ready) await (touch ? page.locator('[data-alley-enter]').tap({ timeout: 1500 }) : page.locator('[data-alley-enter]').click({ timeout: 1500 })).catch(() => {})
      await sleep(400)
    }
    await page.locator('[data-game-start]').waitFor({ state: 'visible', timeout: 25000 })
    await page.waitForFunction(() => document.querySelector('.game-layer')?.style.opacity === '', null, { timeout: 5000 })
    await page.waitForFunction(() => [...document.querySelectorAll('.game__card img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 8000 }).catch(() => {})
    await sleep(300)
    // ── Start screen ──
    const start = await page.evaluate(() => {
      const q = (s) => document.querySelector(s)
      const vis = (el) => !!el && el.getBoundingClientRect().width > 0
      const small = [...document.querySelectorAll('.game__btn, .game__quit:not([hidden])')].filter((b) => { const r = b.getBoundingClientRect(); return r.width < 44 || r.height < 44 }).map((b) => b.outerHTML.slice(0, 60))
      const off = [...document.querySelectorAll('.game__btn, .game__quit:not([hidden])')].filter((b) => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth + 0.5 || r.top < 0 || r.bottom > innerHeight + 0.5 }).length
      return { mark: vis(q('.game__mark')) && q('.game__mark').naturalWidth > 0, who: vis(q('.game__who')) && q('.game__who').naturalWidth > 0, name: q('.game__name')?.textContent, hint: q('.game__hint')?.textContent?.length ?? 0, controls: document.querySelectorAll('.game__controls li').length, small, off, inside: !document.body.classList.contains('is-outside'), skin: q('.game-layer')?.dataset.skin, pauseHidden: !q('[data-game-pause]') }
    })
    ok(start.mark && start.who && start.name && start.hint > 10 && start.controls > 0, `start screen: mark ${start.mark}, crew ${start.who}, name "${start.name}", how-to ${start.controls}`)
    ok(start.small.length === 0 && start.off === 0, `shell buttons ≥44px and on screen (${start.small.join(' ')} off:${start.off})`)
    ok(start.inside, 'opened in the garage, not the playground')
    ok(start.skin === 'v2', 'cartridge skin')
    ok(start.pauseHidden === true, 'no pause button before the round')
    await page.screenshot({ path: `${SHOTS}/${id}-${view}-start.png` })
    // ── Play ──
    await press(page, '[data-game-start]', touch)
    await page.locator('[data-game-overlay]').waitFor({ state: 'hidden', timeout: 8000 })
    await page.waitForFunction(() => !document.querySelector('.v2g-loading'), null, { timeout: 8000 })
    // Touch targets in the game itself.
    const targets = await page.evaluate(() => {
      const box = document.querySelector('[data-game-box]')
      const btns = [...box.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 0)
      const small = btns.filter((b) => { const r = b.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5 }).map((b) => `${b.className} ${Math.round(b.getBoundingClientRect().width)}x${Math.round(b.getBoundingClientRect().height)}`)
      const pause = document.querySelector('[data-game-pause]').getBoundingClientRect()
      const boxR = box.getBoundingClientRect()
      return { n: btns.length, small: [...new Set(small)].slice(0, 4), pause: [pause.width, pause.height], within: boxR.bottom <= innerHeight + 1 && boxR.right <= innerWidth + 1 }
    })
    ok(targets.small.length === 0, `game controls ≥44px (${targets.n} buttons${targets.small.length ? ': ' + targets.small.join(', ') : ''})`)
    ok(targets.pause[0] >= 44 && targets.pause[1] >= 44, `pause button ${targets.pause.join('x')}`)
    ok(targets.within, 'game box fits the window')
    await page.evaluate(BOTS[id])
    let score = 0
    for (let i = 0; i < 60 && score <= 0; i++) {
      await sleep(250)
      score = Number(await page.locator('[data-game-score]').textContent())
    }
    ok(score > 0, `scores while playing (${score})`)
    await sleep(1500)
    await stopBot(page)
    await sleep(700)
    await page.screenshot({ path: `${SHOTS}/${id}-${view}-play.png` })
    // ── Pause by button ──
    await press(page, '[data-game-pause]', touch)
    await page.locator('[data-game-resume]').waitFor({ state: 'visible', timeout: 4000 })
    const t1 = await page.locator('[data-game-time]').textContent()
    const s1 = await page.locator('[data-game-score]').textContent()
    await sleep(1300)
    ok(t1 === (await page.locator('[data-game-time]').textContent()) && s1 === (await page.locator('[data-game-score]').textContent()), `pause holds the clock (${t1}s) and score`)
    // Nothing scores while paused.
    await page.evaluate(BOTS[id]); await sleep(900); await stopBot(page)
    ok(s1 === (await page.locator('[data-game-score]').textContent()), 'no score while paused')
    await press(page, '[data-game-resume]', touch)
    await page.locator('[data-game-overlay]').waitFor({ state: 'hidden', timeout: 4000 })
    await sleep(1600)
    const t2 = await page.locator('[data-game-time]').textContent()
    ok(Number(t2) < Number(t1), `resumes (${t1} → ${t2})`)
    // ── Pause by a hidden tab ──
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
      Object.defineProperty(document, 'hidden', { value: true, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await page.locator('[data-game-resume]').waitFor({ state: 'visible', timeout: 4000 })
    ok(true, 'hidden tab pauses')
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
      Object.defineProperty(document, 'hidden', { value: false, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await sleep(400)
    ok(await page.locator('[data-game-resume]').isVisible(), 'coming back does not resume on its own')
    // ── Restart from the pause ──
    await press(page, '[data-game-restart]', touch)
    await page.locator('[data-game-count]').waitFor({ state: 'visible', timeout: 4000 })
    await page.locator('[data-game-overlay]').waitFor({ state: 'hidden', timeout: 8000 })
    const fresh = { score: await page.locator('[data-game-score]').textContent(), time: Number(await page.locator('[data-game-time]').textContent()) }
    ok(fresh.score === '0', `restart: score back to 0 (clock ${fresh.time})`)
    // ── Play to the end ──
    await page.evaluate(BOTS[id])
    await page.locator('[data-game-result]').waitFor({ state: 'visible', timeout: 120000 })
    await stopBot(page)
    const res = await page.locator('[data-game-result]').evaluate((el) => ({ score: Number(el.dataset.score), best: Number(el.dataset.best), reason: el.dataset.reason, stars: el.dataset.stars }))
    const stored = await page.evaluate((g) => localStorage.getItem(`eungarage.minigame.${g}.best`), id)
    ok(res.score > 0 && res.best >= res.score && Number(stored) === res.best, `result ${res.reason}: ${res.score} pts, ${res.stars}★, best saved ${stored}`)
    await page.screenshot({ path: `${SHOTS}/${id}-${view}-result.png` })
    // ── Retry, then quit to the garage ──
    await press(page, '[data-game-retry]', touch)
    await page.locator('[data-game-count]').waitFor({ state: 'visible', timeout: 4000 })
    await page.locator('[data-game-overlay]').waitFor({ state: 'hidden', timeout: 8000 })
    ok((await page.locator('[data-game-score]').textContent()) === '0', 'retry starts a fresh round')
    await press(page, '[data-game-quit]', touch)
    await page.locator('[data-game-shell]').waitFor({ state: 'detached', timeout: 6000 })
    await sleep(700)
    const back = await page.evaluate(() => ({ outside: document.body.classList.contains('is-outside'), playing: document.body.classList.contains('is-playing'), garage: !document.querySelector('[data-garage]')?.hidden }))
    ok(!back.outside && !back.playing && back.garage, 'quit returns to the garage')
    // ── Open again: the best is on the start screen ──
    ok(errors.length === 0, `no page errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`)
  } catch (e) {
    log.push(`FAIL exception: ${String(e).split('\n').slice(0, 12).join(' / ')}`)
    try { await page.screenshot({ path: `${SHOTS}/${id}-${view}-ERROR.png` }) } catch { /* */ }
  }
  await ctx.close()
  return { id, view, log }
}

const browser = await chromium.launch({ headless: true })
let failed = 0
for (const view of views) {
  const results = []
  for (let i = 0; i < GAMES.length; i += 3) results.push(...await Promise.all(GAMES.slice(i, i + 3).map((g) => walk(browser, g, view))))
  for (const r of results) {
    console.log(`\n== ${r.id} · ${r.view}`)
    for (const l of r.log) { console.log('  ' + l); if (l.startsWith('FAIL')) failed++ }
  }
}
await browser.close()
console.log(failed ? `\n${failed} FAILED` : '\nALL OK')
process.exitCode = failed ? 1 : 0
