import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * 요미의 리듬 게임: the notes keep time with the song itself, at any frame rate (12-05).
 *
 * Played on a slow machine the round used to fall behind its song: the game kept a clock of its
 * own, advanced at most 64 ms a frame and eased only 12% a frame towards the song, so below about
 * 20 frames a second the notes ran tens of milliseconds late and a press on the beat was judged
 * late. This plays the real song in a real browser with the page really dropping frames (a busy
 * main thread, 60 → 15 frames a second) and checks two things against the song's own position:
 *
 *  - the clock the notes are drawn and judged by is the song's playback position, frame by frame;
 *  - a press made exactly on a note — delivered late, the way a key is when the page is busy — is
 *    judged by when it was pressed, not by when the page got round to it (Chromium only: the test
 *    stamps the key with its real time through the DevTools protocol, as the OS does).
 *
 * And that pause, resume, a restart and the song buffering mid-round all come back in time.
 *
 * The song's true position is taken from currentTime the only honest way: Chromium caches it for a
 * whole task (it reads up to ~12 ms old, measured 12-05), so the freshest reading — the smallest
 * (now − currentTime) over a stretch of steady play — is the song's real zero.
 */

declare global {
  interface Window {
    __m: { els: Set<HTMLMediaElement>; errors: string[] }
    __sync?: { frames: { now: number; cur: number; t: number; tAt: number; on: boolean; flowing: boolean; state: string; clock: string; rs: number; sk: boolean; pa: boolean; ix: number }[]; fps: number[]; stop: boolean; count: number; busy: number }
    __pc?: number
    __t0?: number
    __epoch?: () => number
    __taps?: string[]
    __got?: { s: number; g: number }[]
    __judged?: { kind: string; press: string; t: number }[]
  }
}

const FPS = [60, 30, 20, 15] as const
const SEED = 7
/** The PERFECT window either side of the beat (src/games/rhythm/round.ts WINDOW.perfect). */
const PERFECT = 0.06

async function listen(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      if (!sessionStorage.getItem('kept')) {
        localStorage.clear()
        localStorage.setItem('eungarage:garageHinted', 'true')
        sessionStorage.setItem('kept', '1')
      }
    } catch { /* private mode */ }
    const w = window
    w.__m = { els: new Set(), errors: [] }
    addEventListener('error', (e) => { if (e instanceof ErrorEvent) w.__m.errors.push(`pageerror: ${e.message}`) })
    addEventListener('unhandledrejection', (e) => w.__m.errors.push(`rejection: ${String((e as PromiseRejectionEvent).reason)}`))
    // A frame listener that throws is dropped by the site's ticker with a console.error, and the
    // round would stand still with no page error at all: that is an error too.
    const ce = console.error
    console.error = function (this: Console, ...a: unknown[]) {
      if (String(a[0]).startsWith('[tick]')) w.__m.errors.push(`tick: ${a.map((x) => (x instanceof Error ? x.stack ?? x.message : String(x))).join(' ')}`)
      return ce.apply(this, a)
    }
    const play = HTMLMediaElement.prototype.play
    const tr: string[] = ((w as unknown as { __tr: string[] }).__tr = [])
    const t0 = performance.now()
    w.__t0 = t0
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      if (!w.__m.els.has(this) && /desk_morning/.test(this.currentSrc || this.src)) {
        for (const k of ['play', 'playing', 'pause', 'seeking', 'seeked', 'waiting', 'stalled', 'suspend', 'canplay', 'canplaythrough', 'emptied', 'abort', 'error', 'loadstart']) {
          this.addEventListener(k, () => tr.push(`${Math.round(performance.now() - t0)} #${[...w.__m.els].indexOf(this)} ${k} t=${this.currentTime.toFixed(3)} rs=${this.readyState} ns=${this.networkState} b=${this.buffered.length ? `${this.buffered.start(0).toFixed(1)}-${this.buffered.end(this.buffered.length - 1).toFixed(1)}/${this.buffered.length}` : '-'}`))
        }
        tr.push(`${Math.round(performance.now() - t0)} media first play t=${this.currentTime.toFixed(3)}`)
      }
      w.__m.els.add(this)
      const ix = [...w.__m.els].indexOf(this)
      const out = play.call(this)
      if (/desk_morning/.test(this.currentSrc || this.src)) {
        tr.push(`${Math.round(performance.now() - t0)} #${ix} play() at ${this.currentTime.toFixed(3)}`)
        out.then(() => tr.push(`${Math.round(performance.now() - t0)} #${ix} play() ok at ${this.currentTime.toFixed(3)}`), (e: unknown) => tr.push(`${Math.round(performance.now() - t0)} #${ix} play() refused ${String(e)}`))
      }
      return out
    }
    // Who moves or stops the song, and when: the evidence for an engine that does not do as asked.
    const ct = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime')!
    Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', {
      configurable: true,
      get(this: HTMLMediaElement) { return ct.get!.call(this) as number },
      set(this: HTMLMediaElement, v: number) {
        if (/desk_morning/.test(this.currentSrc || this.src)) tr.push(`${Math.round(performance.now() - t0)} #${[...w.__m.els].indexOf(this)} set ${(ct.get!.call(this) as number).toFixed(3)}→${v.toFixed(3)} seeking=${this.seeking} rs=${this.readyState}`)
        ct.set!.call(this, v)
      },
    })
    const pause = HTMLMediaElement.prototype.pause
    HTMLMediaElement.prototype.pause = function (this: HTMLMediaElement) {
      if (!this.paused && /desk_morning/.test(this.currentSrc || this.src)) tr.push(`${Math.round(performance.now() - t0)} #${[...w.__m.els].indexOf(this)} pause() at ${this.currentTime.toFixed(3)}`)
      return pause.call(this)
    }
    // The wall clock at performance.now() 0, as it is now: the DevTools protocol takes an input's
    // timestamp on the wall clock and places it with the wall clock of the moment, so a wall clock
    // that has stepped since the page began (measured locally 12-05: 69 ms, every press GOOD) has to be
    // followed. Date.now() is whole ms: moved only by more than 2.
    let base = performance.timeOrigin
    w.__epoch = () => {
      const d = Date.now() - (base + performance.now())
      if (Math.abs(d) > 2) base += d
      return base
    }
    // When each key or finger really reached the page (its listeners run), beside its stamp: evidence
    // for a press that was not counted (on a loaded machine the browser can hand one over late).
    w.__got = []
    for (const k of ['keydown', 'pointerdown'] as const) addEventListener(k, (e) => { if (!(e instanceof KeyboardEvent && e.repeat)) w.__got!.push({ s: e.timeStamp, g: performance.now() }) }, true)
    // Every finger down, and what it landed on: a tap that missed its pad is evidence, not a mystery.
    // And each time the game itself took a press on a pad (it flashes the pad): got there or not.
    w.__taps = []
    new MutationObserver((ms) => {
      for (const m of ms) {
        const el = m.target as HTMLElement
        const was = m.oldValue ?? ''
        for (const c of ['is-pressed', 'is-empty']) if (el.classList.contains(c) && !was.split(' ').includes(c)) w.__taps!.push(`${performance.now().toFixed(1)}:game ${c} ${el.dataset['control'] ?? ''}`)
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true })
    addEventListener('pointerdown', (e) => {
      const t = e.target as HTMLElement | null
      const c = t?.closest<HTMLElement>('[data-control]')?.dataset['control']
      w.__taps!.push(`${e.timeStamp.toFixed(1)}:${c ?? `${t?.tagName}.${String(t?.className ?? '').slice(0, 24)}`}:p${e.pointerId}${e.isPrimary ? '' : '/2'}`)
    }, true)
    document.addEventListener('click', (e) => tr.push(`${Math.round(performance.now() - t0)} click ${(e.target as HTMLElement)?.closest('button')?.outerHTML?.slice(0, 60) ?? (e.target as HTMLElement)?.tagName}`), true)
    new MutationObserver((ms) => { for (const m of ms) if (m.attributeName === 'data-state') tr.push(`${Math.round(performance.now() - t0)} state ${(m.target as HTMLElement).getAttribute('data-state')}`) })
      .observe(document, { subtree: true, attributes: true, attributeFilter: ['data-state'] })
  })
}

/** The rhythm game, straight from a link, the sound on, a known chart. */
async function open(page: Page): Promise<void> {
  // The desktop window a little smaller than the other desktop specs': a headless browser draws
  // 1440×900 at ~30 frames a second on an ordinary machine (1024×640 at ~46), and this needs a true
  // 60 to slow down from.
  if (page.viewportSize()!.width > 1100) await page.setViewportSize({ width: 800, height: 600 })
  await listen(page)
  await page.goto('/', { waitUntil: 'load' })
  const b = page.locator('[data-sound-toggle]').first()
  if ((await b.getAttribute('aria-pressed')) !== 'true') await b.click()
  await expect(b).toHaveAttribute('aria-pressed', 'true')
  await page.goto(`/?play=rhythm&audiodebug&rhythmseed=${SEED}#garage`, { waitUntil: 'load' })
  await expect(page.locator('[data-game-start]')).toBeVisible({ timeout: 30_000 })
}

const layer = (page: Page) => page.locator('.game-layer')

async function begin(page: Page): Promise<void> {
  // The ready card settles for its first ~100 ms (the button moves twice as it lays out, measured
  // 12-05 on the iPhone viewport): pressed then, a tap can land beside it. Press once it is still,
  // as a person does.
  await page.evaluate(() => new Promise<void>((done) => {
    let last = ''
    let since = performance.now()
    const tick = (): void => {
      const b = document.querySelector('[data-game-start]')
      const r = b?.getBoundingClientRect()
      const k = r ? `${r.left},${r.top},${r.width},${r.height}` : ''
      if (k !== last) { last = k; since = performance.now() }
      if (k && performance.now() - since >= 300) done()
      else requestAnimationFrame(tick)
    }
    tick()
  }))
  await page.locator('[data-game-start]').click()
  try {
    await expect(layer(page)).toHaveAttribute('data-state', 'PLAYING', { timeout: 20_000 })
  } catch (e) {
    console.log('TRACE ' + (await page.evaluate(() => (window as unknown as { __tr: string[] }).__tr.join(' | '))))
    throw e
  }
}

/**
 * From now on every frame takes 1000/fps ms of main thread (a busy loop: a real frame drop, not a
 * slower timer), and each frame — right after the game's own step, which runs first — records the
 * song's currentTime beside the clock the game drew that frame with.
 */
async function throttle(page: Page, fps: number): Promise<void> {
  await page.evaluate((fps) => {
    const w = window
    w.__sync = { frames: [], fps: [], stop: false, count: 0, busy: 0 }
    const s = w.__sync
    let last = performance.now()
    let second = last
    let n = 0
    let prev = Number.NaN
    const frame = (): void => {
      if (s.stop) return
      const now = performance.now()
      const root = document.querySelector<HTMLElement>('[data-audio]')
      const el = [...w.__m.els].find((e) => /desk_morning/.test(e.currentSrc || e.src) && !e.paused) ?? [...w.__m.els].find((e) => /desk_morning/.test(e.currentSrc || e.src))
      if (root && el) {
        // Playing: settled with data ahead, or — an engine that says otherwise while it plays (Linux
        // WebKit: seeking, little data) — its time seen to move since the last frame.
        const moved = !Number.isNaN(prev) && el.currentTime !== prev
        prev = el.currentTime
        s.frames.push({
          now, cur: el.currentTime, t: Number(root.dataset['t']), tAt: Number(root.dataset['tAt'] ?? now),
          on: root.dataset['audio'] === 'on', flowing: !el.paused && !el.ended && ((el.readyState >= 3 && !el.seeking) || moved), clock: root.dataset['clock'] ?? '',
          state: document.querySelector('.game-layer')?.getAttribute('data-state') ?? '', rs: el.readyState, sk: el.seeking, pa: el.paused, ix: [...w.__m.els].indexOf(el),
        })
      }
      n++
      if (now - second >= 1000) { s.fps.push(n); n = 0; second = now }
      s.count++
      if (fps < 60) {
        const until = last + 1000 / fps - 0.5
        if (until - performance.now() > 1) s.busy++
        while (performance.now() < until) { /* the frame the page could not draw */ }
      }
      last = performance.now()
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }, fps)
}

interface Drift { n: number; median: number; p95: number; max: number; fps: number; busy: number }

/**
 * The rate a stretch was measured at: the one asked for — or, on a machine that does not draw that
 * many (CI's Linux WebKit draws 5–7 a second, now and then a burst faster), what it did draw, which
 * is slower still. Said so in the report; the bars on sync are the same. (The throttle only ever
 * holds frames back, so a rate below the one asked for is the machine's.) Decided 12-05 with the
 * owner: measured at the rate drawn, at every rate asked for.
 */
function reached(d: Drift, fps: number): number {
  const limited = d.fps < Math.floor(fps * 0.8)
  if (!limited) return fps
  const note = `asked for ${fps} frames a second, this machine drew at most ${d.fps}: measured at ${d.fps}`
  test.info().annotations.push({ type: 'slower machine', description: note })
  console.log(`(${test.info().project.name}: ${note})`)
  return d.fps
}

/**
 * How far the game's clock was from the song, frame by frame, while both were running. The song's
 * true position at a moment is (moment − zero) where zero is the smallest (now − currentTime) over
 * the stretch: the freshest reading there was. The stretch starts 2 s after the song does (from
 * `from`, or from its first sound): WebKit's song slips ~380 ms late over its first second of play
 * (12-05), which the game follows (test/rhythm-clock.test.ts) but one zero for the whole run cannot.
 */
async function drift(page: Page, from?: number, stop = true): Promise<Drift> {
  const s = await page.evaluate((stop) => { const x = window.__sync!; if (stop) x.stop = true; return { frames: x.frames, fps: x.fps, busy: x.count ? x.busy / x.count : 0 } }, stop)
  const sounding = s.frames.find((x) => x.on && x.flowing && x.cur > 0)?.now ?? 0
  const start = (from ?? sounding) + 2000
  const f = s.frames.filter((x) => x.now >= start && x.state === 'PLAYING' && x.on && x.flowing && Number.isFinite(x.t))
  const zero = Math.min(...f.map((x) => x.now - x.cur * 1000))
  const d = f.map((x) => Math.abs(x.t - (x.tAt - zero) / 1000)).sort((a, b) => a - b)
  const fps = [...s.fps].sort((a, b) => a - b)
  return { n: d.length, median: d[d.length >> 1] ?? NaN, p95: d[Math.floor(d.length * 0.95)] ?? NaN, max: d.at(-1) ?? NaN, fps: fps[fps.length >> 1] ?? NaN, busy: s.busy }
}

const show = (label: string, x: Drift): string =>
  `${label}: ${x.fps} fps, ${x.n} frames, off the song by median ${(x.median * 1000).toFixed(1)} ms, p95 ${(x.p95 * 1000).toFixed(1)} ms, max ${(x.max * 1000).toFixed(1)} ms`

/** The song's clock, for the player: its true zero, refreshed as it plays. */
/**
 * Where the song began (`zero`, page ms), as the player hears it. `last` is the latest reading and
 * `sure` the sure readings of the last second (when, where it began) — see `hear`.
 */
interface Ear { zero: number; origin: number; cur: number; last?: number; sure?: [number, number][] }

async function hear(page: Page, ear: Ear | null): Promise<Ear | null> {
  const r = await page.evaluate(() => {
    const el = [...window.__m.els].find((e) => /desk_morning/.test(e.currentSrc || e.src) && !e.paused)
    if (!el || el.ended) return null
    const now = performance.now()
    return { origin: window.__epoch!(), now, z: now - el.currentTime * 1000, cur: el.currentTime, ready: el.readyState >= 3 && !el.seeking }
  })
  // Not settled and not moving since the last look: stopped, or being moved (an engine that plays
  // saying otherwise — Linux WebKit — is heard by its time moving).
  if (r && !r.ready && ear && r.cur === ear.cur) return null
  // Nothing to hear (stopped, stalled, moving): forget where it was. A press timed to the song from
  // before it stopped is no press a listener would make once it plays again.
  if (!r) return null
  // A jump of more than 40 ms is the song being moved (a seek, a stall): start again from it.
  if (!ear || Math.abs(r.z - ear.zero) > 40) return { zero: r.z, origin: r.origin, cur: r.cur, last: r.z, sure: [] }
  // A sure reading: the song ran in real time since the last look (both readings put its start
  // within 3 ms of each other). A song held still — macOS WebKit holds a starting song ~300 ms — reads
  // as having started later and later at every look. The ear used to keep the lowest reading ever,
  // and from such a hold it could keep a point up to 40 ms short of where the song then played
  // steadily: 12-05/06, every press judged 7–31 ms early by a round within 1 ms of the song (local
  // runs: the song steady to ±1 ms over 1,400 frames, the round on it, the ear 8–25 ms short).
  // Where it began: the earliest sure reading of the last second; until there is one, the latest.
  const kept = (ear.sure ?? []).filter(([at]) => r.now - at <= 1000)
  const sure = ear.last !== undefined && Math.abs(r.z - ear.last) <= 3 ? [...kept, [r.now, r.z] as [number, number]] : kept
  const zero = sure.length ? Math.min(...sure.map(([, z]) => z)) : (ear.sure?.length ? ear.zero : r.z)
  return { zero, origin: r.origin, cur: r.cur, last: r.z, sure }
}

const KEY = [
  { key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 },
  { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 },
  { key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 },
] as const

/**
 * A player with perfect timing: every note pressed at the very moment the song reaches it, the key
 * stamped with that moment, and handed to the page `late` ms after (on top of whatever the busy
 * page adds). Plays until the song reaches `until` seconds.
 */
/** A press the player made: for which note (its lane, its time), stamped when, and really sent when. */
interface Press { id: string; lane: number; time: number; at: number; stamp: number; sent: number }

interface Played { pressed: number; planned: number; origin: number; presses: Press[] }

interface PlayOptions {
  /** Whose time to press to: the song's (a listener), or the game's own (no song to hear). */
  readonly source?: 'song' | 'game'
  /** Tap the pads on the screen instead of the keys. */
  readonly touch?: boolean
}

/** The game's own clock, for a round with no song: the moment its time was 0, from the frame's t and when it was taken. */
async function watchGame(page: Page, ear: Ear | null): Promise<Ear | null> {
  const r = await page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('[data-audio]')
    if (!root?.dataset['tAt'] || root.dataset['clock'] === 'waiting' || root.dataset['clock'] === 'stopped') return null
    return { origin: window.__epoch!(), z: Number(root.dataset['tAt']) - Number(root.dataset['t']) * 1000 }
  })
  // The clock is held: forget where it ran from (it starts again from wherever it is let go).
  if (!r) return null
  if (!ear || Math.abs(r.z - ear.zero) > 40) return { zero: r.z, origin: r.origin, cur: 0 }
  return { zero: Math.min(ear.zero, r.z), origin: r.origin, cur: 0 }
}

async function play(page: Page, until: number, late: () => number, opts: PlayOptions = {}): Promise<Played> {
  // The DevTools protocol stamps a press with when it was made (Chromium). Elsewhere (WebKit) a key
  // is pressed as it is sent, and is judged when it arrives: enough to keep a round going.
  const cdp = await page.context().newCDPSession(page).catch(() => null)
  const pads = opts.touch
    ? await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.rhythm__pad')].map((b) => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } }))
    : []
  await page.evaluate(() => {
    // One record of every judgement for the whole round, however many times the player sits down.
    if (window.__judged) return
    window.__judged = []
    const judge = document.querySelector<HTMLElement>('.rhythm__judge')!
    new MutationObserver(() => {
      // The round's root is looked up as it judges: on a slow machine its first frame (which marks
      // it) can come after this is set up.
      const root = document.querySelector<HTMLElement>('[data-audio]')
      window.__judged!.push({ kind: judge.dataset['kind'] ?? '', press: root?.dataset['press'] ?? '', t: Number(root?.dataset['t'] ?? 0) })
    }).observe(judge, { attributes: true, attributeFilter: ['data-kind'] })
  })
  const planned = new Set<string>()
  const timers: ReturnType<typeof setTimeout>[] = []
  let ear: Ear | null = null
  let pressed = 0
  const presses: Press[] = []
  let lastT = -1
  let movedAt = Date.now()
  for (;;) {
    ear = opts.source === 'game' ? await watchGame(page, ear) : await hear(page, ear)
    const s = await page.evaluate((game) => ({
      // Something to press to: the song playing, or — to the game's own clock — a clock that is running.
      flowing: game
        ? /^(song|wall|lost)$/.test(document.querySelector<HTMLElement>('[data-audio]')?.dataset['clock'] ?? '')
        : ((): boolean => {
          const e = [...window.__m.els].find((x) => /desk_morning/.test(x.currentSrc || x.src) && !x.paused)
          if (!e || e.ended) return false
          const moved = window.__pc !== undefined && e.currentTime !== window.__pc
          window.__pc = e.currentTime
          return (e.readyState >= 3 && !e.seeking) || moved
        })(),
      state: document.querySelector('.game-layer')?.getAttribute('data-state') ?? '',
      t: Number(document.querySelector<HTMLElement>('[data-audio]')?.dataset['t'] ?? 0),
      notes: [...document.querySelectorAll<HTMLElement>('.rhythm__note:not(.is-missed)')]
        .map((n) => ({ id: n.dataset['note']!, time: Number(n.dataset['time']), lane: Number(n.closest<HTMLElement>('[data-lane]')!.dataset['lane']) })),
    }), opts.source === 'game')
    if (s.state !== 'PLAYING' || s.t >= until) break
    if (s.t !== lastT) {
      lastT = s.t
      movedAt = Date.now()
    } else if (Date.now() - movedAt > 20_000) {
      // Longer than any wait for the song (8 s) and its asking back: the round has stopped.
      const why = await page.evaluate(() => ({
        clock: document.querySelector<HTMLElement>('[data-audio]')?.dataset['clock'],
        errors: window.__m.errors,
        hidden: document.hidden,
        song: [...window.__m.els].filter((e) => /desk_morning/.test(e.currentSrc || e.src)).map((e) => `paused=${e.paused} t=${e.currentTime.toFixed(3)} rs=${e.readyState} ns=${e.networkState} err=${e.error?.code ?? ''}`),
        frames: window.__sync?.frames.slice(-3).map((f) => `${Math.round(f.now)}:${f.t.toFixed(3)}/${f.clock}`),
        now: Math.round(performance.now()),
      }))
      throw new Error(`the round stood still at t=${s.t} for 20 s: ${JSON.stringify(why)}`)
    }
    if (ear && s.flowing) {
      for (const n of s.notes) {
        if (planned.has(n.id) || n.time > until) continue
        const at = ear.origin + ear.zero + n.time * 1000
        const stamp = ear.zero + n.time * 1000
        // A listener: pressed against where the song is now, never planned far ahead of it.
        if (at - Date.now() > 250) continue
        planned.add(n.id)
        const k = KEY[n.lane]!
        const delay = Math.max(0, at - Date.now()) + late()
        const pad = pads[n.lane]
        timers.push(setTimeout(() => {
          pressed++
          // When the player really sent it (this runner's clock: on a loaded machine its timers run late).
          presses.push({ id: n.id, lane: n.lane, time: n.time, at, stamp, sent: Date.now() })
          if (pad && cdp) {
            // A finger on the pad, stamped with the moment it touched (a second finger for a chord).
            const id = Number(n.id) % 8
            void cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pad.x, y: pad.y, id }], timestamp: at / 1000 }).catch(() => undefined)
            setTimeout(() => void cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }).catch(() => undefined), 30)
            return
          }
          if (!cdp) {
            void page.keyboard.down(k.key).then(() => page.keyboard.up(k.key)).catch(() => undefined)
            return
          }
          void cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', ...k, timestamp: at / 1000 }).catch(() => undefined)
          setTimeout(() => void cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...k }).catch(() => undefined), 30)
        }, delay))
      }
    }
    await page.waitForTimeout(60)
  }
  // The last presses land, and the round is paused there: what comes after is nobody's to play.
  await page.waitForTimeout(400)
  for (const x of timers) clearTimeout(x)
  await cdp?.detach().catch(() => undefined)
  if ((await layer(page).getAttribute('data-state')) === 'PLAYING') await page.keyboard.press('Escape')
  return { pressed, planned: planned.size, origin: ear?.origin ?? 0, presses }
}

/**
 * When the round waited on its song (read off its own frames), and which presses were made then: a
 * press made after the music had stopped — or before a song switched back on is heard — lands where
 * the song is held, early by as much as its note was past the stop. No player can time that; those
 * are counted apart, and every other press is held to the full bar.
 */
async function waits(page: Page, played: Played, after = 0): Promise<{ windows: { from: number; to: number }[]; into: Set<string> }> {
  const frames = await page.evaluate(() => window.__sync!.frames.map((f) => ({ now: f.now, clock: f.clock })))
  const windows: { from: number; to: number }[] = []
  for (const f of frames) {
    const last = windows.at(-1)
    if (f.clock === 'waiting' && f.now > after) {
      if (last && f.now - last.to < 200) last.to = f.now
      else windows.push({ from: f.now, to: f.now })
    }
  }
  const into = new Set(played.presses.filter((p) => windows.some((w) => p.at - played.origin >= w.from - 70 && p.at - played.origin <= w.to)).map((p) => p.id))
  return { windows, into }
}

interface Judged { perfect: number; good: number; miss: number; offsets: number[]; byNote: Map<string, number> }

/** What was judged up to song time `until` (a note at `until` is judged by until + 0.35 s, when it is gone: WINDOW.gone). */
async function judged(page: Page, until: number): Promise<Judged> {
  const j = (await page.evaluate(() => window.__judged ?? [])).filter((x) => x.t <= until + 0.35)
  return {
    perfect: j.filter((x) => x.kind === 'perfect').length,
    good: j.filter((x) => x.kind === 'good').length,
    miss: j.filter((x) => x.kind === 'miss').length,
    offsets: [...new Set(j.map((x) => x.press))].map((p) => Number(p.split(':')[2])).filter(Number.isFinite),
    byNote: new Map([...new Set(j.map((x) => x.press))].filter((p) => p.split(':').length === 4).map((p) => [p.split(':')[3]!, Number(p.split(':')[2])])),
  } satisfies Judged
}

/**
 * A press the round did not count: the note, how late the runner really sent it, every finger or
 * key that went down near it, and what the clock said in the frames around it. Evidence, printed.
 */
async function uncounted(page: Page, played: Played, j: Judged): Promise<void> {
  const missing = played.presses.filter((x) => !j.byNote.has(x.id))
  if (!missing.length) return
  const ev = await page.evaluate(() => ({ got: window.__got ?? [], taps: window.__taps ?? [], frames: (window.__sync?.frames ?? []).map((f) => ({ now: f.now, t: f.t, tAt: f.tAt, cur: f.cur, clock: f.clock })), judged: window.__judged ?? [] }))
  for (const p of missing) {
    const at = p.stamp
    const near = (x: number): boolean => Math.abs(x - at) < 400
    const got = ev.got.find((x) => Math.abs(x.s - p.stamp) < 2)?.g
    const gone = ev.frames.find((f) => f.t > p.time + 0.35)?.tAt
    console.log(`UNCOUNTED note ${p.id} (lane ${p.lane}, at ${p.time.toFixed(3)} s): stamped ${at.toFixed(1)}, sent ${(p.sent - p.at).toFixed(0)} ms and reached the page ${got === undefined ? 'never' : `${(got - p.stamp).toFixed(0)} ms`} after its beat, its note called missed at ${gone?.toFixed(0) ?? '-'}; down: ${ev.taps.filter((x) => near(Number(x.split(':')[0]))).join(' ')}; frames: ${ev.frames.filter((f) => near(f.now)).map((f) => `${f.now.toFixed(0)}:${f.clock}/${f.t.toFixed(3)}/${f.cur.toFixed(3)}`).join(' ')}; judged: ${ev.judged.filter((x) => Math.abs(x.t - p.time) < 0.5).map((x) => `${x.kind}@${x.t.toFixed(3)}(${x.press})`).join(' ')}`)
  }
}

test.describe('the song is the clock', () => {
  for (const fps of FPS) {
    test(`at ${fps} frames a second the notes stay on the song`, async ({ page }) => {
      test.setTimeout(120_000)
      await open(page)
      await begin(page)
      await throttle(page, fps)
      // The song is a second in, the countdown long gone: twenty seconds of the round — played, so it
      // runs that long (left alone, its misses empty the gauge at ~13 s and the round is over).
      await play(page, 21, () => 0)
      const d = await drift(page)
      const mix = await page.evaluate(() => {
        const c: Record<string, number> = {}
        for (const f of window.__sync!.frames) { const k = `rs${f.rs}/${f.clock}${f.on ? '' : '/off'}${f.flowing ? '' : '/still'}${f.sk ? '/seeking' : ''}`; c[k] = (c[k] ?? 0) + 1 }
        return Object.entries(c).map(([k, v]) => `${k}×${v}`).join(' ')
      })
      console.log(show(`sync ${test.info().project.name}`, d) + ` (frames by readyState/clock: ${mix})`)
      const at = reached(d, fps)
      if (d.median >= 0.012 || d.max >= PERFECT / 2 || d.n <= at * 9) {
        // What the song and the clock said, frame by frame, from the start: the evidence for a fix.
        const fr = await page.evaluate(() => {
          const f = window.__sync!.frames
          const t0 = f[0]?.now ?? 0
          return f.slice(0, 60).map((x) => `${Math.round(x.now - t0)}:#${x.ix}:${x.cur.toFixed(3)}${x.pa ? 'P' : ''}${x.sk ? 'S' : ''}${x.flowing ? '' : 'F'}r${x.rs}/${x.clock}/${x.t.toFixed(3)}${x.on ? '' : '/off'}${x.state === 'PLAYING' ? '' : `/${x.state}`}`).join(' ')
        })
        console.log(`FRAMES ${test.info().project.name} ${fps}: ${fr}`)
        const els = await page.evaluate(() => [...window.__m.els].filter((e) => /\/music\//.test(e.currentSrc || e.src)).map((e) => `${(e.currentSrc || e.src).split('/').pop()} paused=${e.paused} t=${e.currentTime.toFixed(2)} rs=${e.readyState} seeking=${e.seeking} ended=${e.ended}`))
        console.log(`SONGS ${test.info().project.name} ${fps}: ${els.join(' || ')}`)
        const tr = await page.evaluate(() => (window as unknown as { __tr: string[] }).__tr.filter((x) => / media |#\d| state /.test(x)).slice(0, 80))
        console.log(`TRACE ${test.info().project.name} ${fps}: ${tr.join(' | ')} (frames from ${await page.evaluate(() => Math.round((window.__sync!.frames[0]?.now ?? 0) - window.__t0!))})`)
      }
      expect(d.n, 'frames measured with the song playing').toBeGreaterThan(at * 9)
      expect(d.fps, 'the page really ran at this rate').toBeLessThanOrEqual(fps + 2)
      expect(d.fps, 'the page really ran at this rate').toBeGreaterThanOrEqual(Math.floor(at * 0.8))
      // Half a PERFECT window off at worst, a few milliseconds as a rule.
      expect(d.median).toBeLessThan(0.012)
      expect(d.max).toBeLessThan(PERFECT / 2)
      expect(await page.evaluate(() => window.__m.errors)).toEqual([])
    })
  }
})

test.describe('a press is judged by when it was made', () => {
  for (const fps of FPS) {
    test(`at ${fps} frames a second, every note pressed on the beat is PERFECT, however late the page gets the key`, async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'the key is stamped with its real time through the DevTools protocol (Chromium)')
      test.setTimeout(150_000)
      await open(page)
      await begin(page)
      await throttle(page, fps)
      // Through the headphone drop (31.8–39.6 s, every half beat, the fastest fall) and out.
      const played = await play(page, 42, () => Math.random() * 40)
      const { pressed, presses } = played
      const j = await judged(page, 42)
      await uncounted(page, played, j)
      const lateSends = presses.map((x) => x.sent - x.at).sort((a, b) => a - b)
      console.log(`(sent after the beat: median ${lateSends[lateSends.length >> 1]?.toFixed(0)} ms, max ${lateSends.at(-1)?.toFixed(0)} ms — 0–40 of it on purpose)`)
      const abs = j.offsets.map(Math.abs).sort((a, b) => a - b)
      const d = await drift(page)
      console.log(`judge ${test.info().project.name} ${fps} fps (measured ${d.fps}): pressed ${pressed}, PERFECT ${j.perfect}, GOOD ${j.good}, MISS ${j.miss}; |offset| median ${abs[abs.length >> 1]?.toFixed(1)} ms, max ${abs.at(-1)?.toFixed(1)} ms`)
      if (j.miss) {
        const all = await page.evaluate(() => window.__judged ?? [])
        console.log('MISSES ' + all.filter((x) => x.kind === 'miss').map((x) => `t=${x.t.toFixed(3)} last=${x.press}`).join(' | '))
      }
      expect(pressed).toBeGreaterThan(60)
      expect(j.miss, 'no note pressed on its beat is a miss').toBe(0)
      expect(j.good, 'no note pressed on its beat is only GOOD').toBe(0)
      expect(j.perfect).toBe(pressed)
      expect(abs.at(-1)!, 'the worst press, in ms off its beat').toBeLessThan(PERFECT * 1000 / 2)
      expect(await page.evaluate(() => window.__m.errors)).toEqual([])
    })
  }
})

test('pause, resume and a restart: each comes back on the song', async ({ page }) => {
  test.setTimeout(150_000)
  await open(page)
  await begin(page)
  await throttle(page, 20)
  await page.waitForTimeout(6000)
  const state = (): Promise<{ t: number; now: number }> => page.evaluate(() => ({ t: Number(document.querySelector<HTMLElement>('[data-audio]')!.dataset['t']), now: performance.now() }))
  await page.keyboard.press('Escape')
  await expect(layer(page)).toHaveAttribute('data-state', 'PAUSED')
  const paused = await state()
  const song = await page.evaluate(() => [...window.__m.els].find((e) => /desk_morning/.test(e.currentSrc || e.src))!.paused)
  expect(song, 'the song stops with the round').toBe(true)
  await page.waitForTimeout(2000)
  expect((await state()).t, 'still while paused').toBe(paused.t)
  await page.locator('[data-game-resume]').click()
  await expect(layer(page)).toHaveAttribute('data-state', 'PLAYING')
  await page.waitForTimeout(6000)
  // The first frame of play after the pause: the moment of the resume, read off the page's own frames.
  const resumedAt = await page.evaluate((at) => window.__sync!.frames.find((f) => f.now > at && f.state === 'PLAYING')!.now, paused.now)
  const afterResume = await drift(page, resumedAt, false)
  console.log(show(`resume ${test.info().project.name}`, afterResume))
  expect(afterResume.n).toBeGreaterThan(reached(afterResume, 20) * 2.5)
  expect(afterResume.median).toBeLessThan(0.012)
  expect(afterResume.max).toBeLessThan(PERFECT / 2)
  // From where it stopped, not from where the wall clock got to (2 s on): within two frames of it —
  // 0.1 s at 20 a second; at the rate drawn on a machine that draws fewer (owner's choice, 12-05),
  // where the song has played on that long before the first frame comes. Two frames exactly counts
  // (owner's choice, 12-06: ≤ two frames + 1 µs — the iPhone once came back 0.10000000000000053 s on,
  // two 50 ms frames to the last bit of floating point). The game's judgement windows are untouched.
  const first = await page.evaluate((at) => window.__sync!.frames.find((f) => f.now >= at)!.t, resumedAt)
  expect(Math.abs(first - paused.t), 'resumed where it was paused, not where the wall clock got to').toBeLessThanOrEqual(2 / reached(afterResume, 20) + 1e-6)

  await page.keyboard.press('Escape')
  await expect(layer(page)).toHaveAttribute('data-state', 'PAUSED')
  await page.locator('[data-game-paused] [data-game-restart]').click()
  await expect(layer(page)).toHaveAttribute('data-state', 'PLAYING', { timeout: 20_000 })
  const restartedAt = (await state()).now
  await page.waitForTimeout(6000)
  const restarted = await state()
  // From the top: where the song itself began (read off the frames once the clock hears it — Linux
  // WebKit starts it ~1 s on from where it is asked), and the round on from there no more than a
  // second beyond the time since. A restart that went on from where it was (14 s and more) fails
  // both. Owner's choice, 12-05: the second the engine starts ahead is read from the song itself.
  const songStart = await page.evaluate((at) => {
    const f = window.__sync!.frames.find((x) => x.now > at && x.clock === 'song' && x.state === 'PLAYING')
    return f ? f.cur - (f.now - at) / 1000 : Number.NaN
  }, restartedAt)
  expect(songStart, 'the song itself began from the top').toBeLessThan(1.5)
  expect(restarted.t - (restarted.now - restartedAt) / 1000 - Math.max(0, songStart), 'a restart is the song from the top').toBeLessThan(1)
  const afterRestart = await drift(page, restartedAt)
  console.log(show(`restart ${test.info().project.name}`, afterRestart))
  expect(afterRestart.n).toBeGreaterThan(reached(afterRestart, 20) * 2.5)
  expect(afterRestart.median).toBeLessThan(0.012)
  expect(afterRestart.max).toBeLessThan(PERFECT / 2)
  // Exactly one song sounding.
  const sounding = await page.evaluate(() => [...window.__m.els].filter((e) => !e.paused && !e.ended && /\/music\//.test(e.currentSrc || e.src)).length)
  expect(sounding).toBe(1)
  expect(await page.evaluate(() => window.__m.errors)).toEqual([])
})

test('the song runs out of data mid-round: the notes wait for it, and every note played to the song is still PERFECT', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'presses stamped through the DevTools protocol; the held download is Chromium\'s media fetch')
  test.setTimeout(150_000)
  // Only the first 250 KB of the song (~20 s) at first; the rest is held back until the test lets it go.
  const SIZE = 744_060
  const FIRST = 250_000
  let release: () => void = () => undefined
  const held = new Promise<void>((r) => { release = r })
  let waited = false
  await page.route('**/assets/audio/music/desk_morning.m4a', async (route) => {
    const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers()['range'] ?? '')
    const from = range ? Number(range[1]) : 0
    const resp = await route.fetch({ headers: { ...route.request().headers(), range: `bytes=${from}-` } })
    const body = await resp.body()
    if (from < FIRST) {
      const part = body.subarray(0, FIRST - from)
      await route.fulfill({ status: 206, body: part, headers: { 'content-type': 'audio/mp4', 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${FIRST - 1}/${SIZE}`, 'content-length': String(part.length) } })
      return
    }
    waited = true
    await held
    await route.fulfill({ status: 206, body, headers: { 'content-type': 'audio/mp4', 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${SIZE - 1}/${SIZE}`, 'content-length': String(body.length) } })
  })
  await open(page)
  await page.evaluate(() => {
    const w = window as unknown as { __stall: { at: number; t: number; cur: number }[] }
    w.__stall = []
    addEventListener('waiting', (e) => {
      const el = e.target as HTMLMediaElement
      if (!/desk_morning/.test(el.currentSrc || el.src)) return
      const root = document.querySelector<HTMLElement>('[data-audio]')
      w.__stall.push({ at: performance.now(), t: Number(root?.dataset['t']), cur: el.currentTime })
    }, true)
  })
  await begin(page)
  await throttle(page, 30)
  // Play to the song; once it has stalled for 2.5 s, let the rest of it come.
  const player = play(page, 30, () => Math.random() * 40)
  // Stalled: the song, asked to play, not moving (a 'waiting' event, or its position still for 300 ms).
  // (The round's own song: the one asked to play. The ready card's copy of it is paused by then.)
  const stalled = (): Promise<string> => page.evaluate(async () => {
    const el = [...window.__m.els].find((e) => /desk_morning/.test(e.currentSrc || e.src) && !e.paused)
    const layerState = document.querySelector('.game-layer')?.getAttribute('data-state')
    if (!el || el.paused) return `no song (${layerState})`
    const a = el.currentTime
    await new Promise((r) => setTimeout(r, 300))
    const w = (window as unknown as { __stall: unknown[] }).__stall.length
    return a > 5 && (w > 0 || el.currentTime === a) ? 'stalled' : `playing at ${a.toFixed(2)} (${layerState}, readyState ${el.readyState})`
  })
  await expect.poll(stalled, { timeout: 60_000, intervals: [100] }).toBe('stalled')
  expect(waited, 'the rest of the song was asked for and held back').toBe(true)
  const stalledAt = await page.evaluate(() => ({ now: performance.now(), t: Number(document.querySelector<HTMLElement>('[data-audio]')!.dataset['t']), cur: [...window.__m.els].find((e) => /desk_morning/.test(e.currentSrc || e.src) && !e.paused)!.currentTime }))
  await page.waitForTimeout(2500)
  const during = await page.evaluate(() => ({ t: Number(document.querySelector<HTMLElement>('[data-audio]')!.dataset['t']), cur: [...window.__m.els].find((e) => /desk_morning/.test(e.currentSrc || e.src) && !e.paused)!.currentTime, clock: document.querySelector<HTMLElement>('[data-audio]')!.dataset['clock'], state: document.querySelector('.game-layer')!.getAttribute('data-state') }))
  console.log(`stall: song stopped at ${stalledAt.cur.toFixed(3)} s; 2.5 s later the song is at ${during.cur.toFixed(3)} s and the notes at ${during.t.toFixed(3)} s`)
  // Waiting with the song: no further on than where it stopped (one frame, and the 200 ms it takes to call a song stuck).
  expect(during.state).toBe('PLAYING')
  expect(during.clock, 'the clock is waiting on the song').toBe('waiting')
  expect(during.t - during.cur, 'the notes did not run on without the song').toBeLessThan(0.25)
  expect(during.t - stalledAt.t, 'the notes did not run on without the song').toBeLessThan(0.25)
  release()
  const { pressed, planned, origin, presses } = await player
  const j = await judged(page, 30)
  // When the round was waiting on the song, read off its own frames.
  const frames = await page.evaluate(() => window.__sync!.frames.map((f) => ({ now: f.now, clock: f.clock })))
  const waits: { from: number; to: number }[] = []
  for (const f of frames) {
    const last = waits.at(-1)
    if (f.clock === 'waiting' && f.now > stalledAt.now - 3000) {
      if (last && f.now - last.to < 200) last.to = f.now
      else waits.push({ from: f.now, to: f.now })
    }
  }
  // A press made after the music had stopped (the player cannot hear that yet) lands where the song
  // is held: early, by as much as the note was past the stop. Counted apart; every other press is
  // held to the same bar as the steady rounds.
  const intoStall = presses.filter((p) => waits.some((w) => p.at - origin >= w.from - 1000 / 30 && p.at - origin <= w.to))
  const steady = presses.filter((p) => !intoStall.includes(p)).map((p) => Math.abs(j.byNote.get(p.id) ?? Number.NaN)).sort((a, b) => a - b)
  const after = await drift(page, stalledAt.now + 2500)
  console.log(`stall ${test.info().project.name}: waited ${waits.map((w) => `${Math.round(w.to - w.from)} ms`).join(', ')}; pressed ${pressed} of ${planned}, PERFECT ${j.perfect}, GOOD ${j.good}, MISS ${j.miss}; pressed into the stall ${intoStall.length} (${intoStall.map((p) => `${j.byNote.get(p.id)?.toFixed(1)} ms`).join(', ')}); the rest |offset| median ${steady[steady.length >> 1]?.toFixed(1)} ms, max ${steady.at(-1)?.toFixed(1)} ms; ${show('after', after)}`)
  // Evidence (12-06: once, every press after the stall judged ~30 ms off while the round's clock was
  // 0.3 ms off the song): each press signed, and where its song began by the player's ear (stamp −
  // note) next to where it began by the round's frames and by the song's own position, before and
  // after the stall. Prints only; changes no bar.
  const zeros = await page.evaluate((at) => {
    const fr = window.__sync!.frames.filter((f) => f.clock === 'song')
    const mid = (xs: number[]): number => xs.sort((a, b) => a - b)[xs.length >> 1] ?? Number.NaN
    const side = (fs: typeof fr): string => `round ${mid(fs.map((f) => f.now - f.t * 1000)).toFixed(1)} song ${mid(fs.map((f) => f.now - f.cur * 1000)).toFixed(1)} min-song ${Math.min(...fs.map((f) => f.now - f.cur * 1000)).toFixed(1)}`
    return `before: ${side(fr.filter((f) => f.now < at))} | after: ${side(fr.filter((f) => f.now > at + 2500))}`
  }, stalledAt.now)
  console.log(`stall presses ${test.info().project.name}: ${presses.map((p) => `${p.time.toFixed(2)}s ${(j.byNote.get(p.id) ?? Number.NaN).toFixed(1)}ms ear0=${(p.stamp - p.time * 1000).toFixed(1)}`).join(' | ')}`)
  console.log(`stall zeros ${test.info().project.name} (page ms): ${zeros}`)
  expect(waits.length, 'the round waited for the song').toBeGreaterThan(0)
  expect(j.miss, 'no note missed: none fell while the song was not playing').toBe(0)
  expect(j.good).toBe(0)
  expect(j.perfect).toBe(pressed)
  expect(pressed).toBeGreaterThan(30)
  expect(intoStall.length, 'only a note or two can fall in the moment the music stops').toBeLessThanOrEqual(2)
  expect(steady.every(Number.isFinite), 'every press was judged').toBe(true)
  expect(steady.at(-1)!, 'presses made to the playing song, ms off their beat').toBeLessThan(PERFECT * 1000 / 2)
  expect(after.median).toBeLessThan(0.012)
  expect(after.max).toBeLessThan(PERFECT / 2)
  expect(await page.evaluate(() => window.__m.errors)).toEqual([])
})

test.describe('a finger on the pads (phones)', () => {
  for (const fps of [60, 30, 15]) {
    test(`at ${fps} frames a second, every pad tapped on the beat is PERFECT`, async ({ page, browserName, isMobile }) => {
      test.skip(browserName !== 'chromium' || !isMobile, 'a phone, with the touch stamped with its real time through the DevTools protocol (Android Chromium)')
      test.setTimeout(150_000)
      await open(page)
      await begin(page)
      await throttle(page, fps)
      const played = await play(page, 30, () => Math.random() * 40, { touch: true })
      const { pressed } = played
      const j = await judged(page, 30)
      await uncounted(page, played, j)
      const abs = j.offsets.map(Math.abs).sort((a, b) => a - b)
      const d = await drift(page)
      console.log(`touch ${test.info().project.name} ${fps} fps (measured ${d.fps}): tapped ${pressed}, PERFECT ${j.perfect}, GOOD ${j.good}, MISS ${j.miss}; |offset| median ${abs[abs.length >> 1]?.toFixed(1)} ms, max ${abs.at(-1)?.toFixed(1)} ms; ${show('sync', d)}`)
      expect(pressed).toBeGreaterThan(30)
      expect(j.miss).toBe(0)
      expect(j.good).toBe(0)
      expect(j.perfect).toBe(pressed)
      expect(abs.at(-1)!).toBeLessThan(PERFECT * 1000 / 2)
      expect(d.max).toBeLessThan(PERFECT / 2)
      expect(await page.evaluate(() => window.__m.errors)).toEqual([])
    })
  }

  test('iPhone: real taps on the pads, on the beat, are PERFECT (end to end: no timestamp is set, the tap is the tap)', async ({ page, isMobile, browserName }) => {
    test.skip(browserName !== 'webkit' || !isMobile, 'the iPhone (WebKit)')
    test.setTimeout(150_000)
    await open(page)
    await begin(page)
    await page.evaluate(() => {
      window.__judged = []
      const judge = document.querySelector<HTMLElement>('.rhythm__judge')!
      new MutationObserver(() => {
        // Looked up as it judges: on a slow machine the round's first frame (which marks its root)
        // can come after this is set up (CI's Linux WebKit, 12-05: nothing recorded at all).
        const root = document.querySelector<HTMLElement>('[data-audio]')
        window.__judged!.push({ kind: judge.dataset['kind'] ?? '', press: root?.dataset['press'] ?? '', t: Number(root?.dataset['t'] ?? 0) })
      }).observe(judge, { attributes: true, attributeFilter: ['data-kind'] })
    })
    // Evidence (12-06), prints only: where a tap's time goes between the runner and the game.
    // In the page — a 10 ms heartbeat (a gap is the page's main thread held up that long), how long
    // each frame's work takes, and every touchstart/pointerdown with the browser's stamp and when the
    // page ran it. In the runner — its own event-loop lag, and when each page.evaluate poll was in flight.
    await page.evaluate(() => {
      const w = window as unknown as { __diag: { hb: [number, number][]; raf: [number, number][]; render: [number, number][]; frames: number; touch: { type: string; s: number; g: number }[] } }
      const d = (w.__diag = { hb: [], raf: [], render: [], frames: 0, touch: [] })
      let last = performance.now()
      const beat = (): void => { const now = performance.now(); if (now - last > 25) d.hb.push([last, now - last]); last = now; setTimeout(beat, 10) }
      setTimeout(beat, 10)
      // A frame's whole main-thread turn: from its first rAF callback to the first task after it —
      // the callbacks, then the browser's own style, layout and paint of the page.
      const ch = new MessageChannel()
      let turn = Number.NaN
      ch.port1.onmessage = () => { const dur = performance.now() - turn; if (dur > 16) d.render.push([turn, dur]); turn = Number.NaN }
      let seen = -1
      const raf = window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame = (cb) => raf((ts) => {
        const a = performance.now()
        if (ts !== seen) { seen = ts; d.frames++; turn = a; ch.port2.postMessage(0) }
        cb(ts)
        const dur = performance.now() - a
        if (dur > 8) d.raf.push([a, dur])
      })
      for (const k of ['touchstart', 'pointerdown'] as const) addEventListener(k, (e) => { d.touch.push({ type: k, s: e.timeStamp, g: performance.now() }) }, true)
      // Every frame: where the song began by its own position now (now − currentTime), and by the
      // round's clock (tAt − t), to set beside the player's ear.
      const z = ((w as unknown as { __z: [number, number, number][] }).__z = [])
      const look = (): void => {
        const el = [...window.__m.els].find((e) => /desk_morning/.test(e.currentSrc || e.src) && !e.paused)
        const root = document.querySelector<HTMLElement>('[data-audio]')
        const now = performance.now()
        if (el && root?.dataset['clock'] === 'song') z.push([now, now - el.currentTime * 1000, Number(root.dataset['tAt']) - Number(root.dataset['t']) * 1000])
        raf(look)
      }
      raf(look)
    })
    const nodeLag: [number, number][] = []
    let lastTick = Date.now()
    const lagTimer = setInterval(() => { const n = Date.now(); if (n - lastTick > 25) nodeLag.push([lastTick, n - lastTick]); lastTick = n }, 10)
    const polls: [number, number][] = []
    // What the runner's CPUs are doing meanwhile: every 2 s, each process's share (names only).
    const { execFile } = await import('node:child_process')
    const cpu = new Map<string, number[]>()
    const sampler = setInterval(() => execFile('ps', ['-A', '-o', 'pcpu=,comm='], (err, out) => {
      if (err) return
      const now = new Map<string, number>()
      for (const line of out.split('\n')) { const m = /^\s*([\d.]+)\s+(.+)$/.exec(line); if (!m) continue; const name = m[2]!.split('/').pop()!.slice(0, 40); now.set(name, (now.get(name) ?? 0) + Number(m[1])) }
      for (const [k, v] of now) cpu.set(k, [...(cpu.get(k) ?? []), v])
    }), 2000)
    const pads = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.rhythm__pad')].map((b) => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } }))
    const planned = new Set<string>()
    let ear: Ear | null = null
    let tapped = 0
    // When each tap was really sent (this runner's timers can run late) — evidence, printed below.
    const sends: { id: string; time: number; stamp: number; late: number; at: number; fired: number; acked: number; origin: number }[] = []
    for (;;) {
      const p0 = Date.now()
      ear = await hear(page, ear)
      const s = await page.evaluate(() => ({
        state: document.querySelector('.game-layer')?.getAttribute('data-state') ?? '',
        t: Number(document.querySelector<HTMLElement>('[data-audio]')?.dataset['t'] ?? 0),
        notes: [...document.querySelectorAll<HTMLElement>('.rhythm__note:not(.is-missed)')]
          .map((n) => ({ id: n.dataset['note']!, time: Number(n.dataset['time']), lane: Number(n.closest<HTMLElement>('[data-lane]')!.dataset['lane']), chord: n.classList.contains('is-chord') })),
      }))
      polls.push([p0, Date.now()])
      if (s.state !== 'PLAYING' || s.t >= 24) break
      if (ear) {
        for (const n of s.notes) {
          // One finger at a time: chords (two lanes at once) are for the stamped test above.
          if (planned.has(n.id) || n.time > 24 || n.chord) continue
          const at = ear.origin + ear.zero + n.time * 1000
          if (at - Date.now() > 250) continue
          planned.add(n.id)
          const stamp = ear.zero + n.time * 1000
          const origin = ear.origin
          setTimeout(() => {
            tapped++
            const rec = { id: n.id, time: n.time, stamp, late: Date.now() - at, at, fired: Date.now(), acked: Number.NaN, origin }
            sends.push(rec)
            void page.touchscreen.tap(pads[n.lane]!.x, pads[n.lane]!.y).then(() => { rec.acked = Date.now() }).catch(() => undefined)
          }, Math.max(0, at - Date.now()))
        }
      }
      await page.waitForTimeout(40)
    }
    await page.waitForTimeout(400)
    clearInterval(lagTimer)
    clearInterval(sampler)
    if ((await layer(page).getAttribute('data-state')) === 'PLAYING') await page.keyboard.press('Escape')
    const j = await judged(page, 24)
    {
      // Each tap, in ms from its beat: the runner fired it (+fired), the protocol answered (+ack), the
      // browser stamped touchstart (+stamp) and the page ran it (+got); the game's judgement; and,
      // between the firing and the stamp, the longest hold-up of the page's main thread (heartbeat),
      // the longest frame's work, the runner's longest event-loop lag, and whether a poll was in flight.
      const d = await page.evaluate(() => (window as unknown as { __diag: { hb: [number, number][]; raf: [number, number][]; render: [number, number][]; frames: number; touch: { type: string; s: number; g: number }[] } }).__diag)
      const os = await import('node:os')
      const fps = await page.evaluate(() => window.__sync?.frames.length ?? 0)
      const cause: Record<string, number> = { onTime: 0, pageRendering: 0, pageBusy: 0, beforePage: 0, never: 0 }
      const lines = [...sends].sort((a, b) => a.stamp - b.stamp).map((x) => {
        const firedP = x.fired - x.origin // the firing, on the page's clock
        const ts = d.touch.find((e) => e.type === 'touchstart' && e.s >= firedP - 5 && e.s < firedP + 1000)
        const pd = d.touch.find((e) => e.type === 'pointerdown' && e.s >= firedP - 5 && e.s < firedP + 1000)
        const upto = ts ? ts.s : firedP + 300
        const over = (a: number, len: number): boolean => a < upto && a + len > firedP
        const hb = Math.max(0, ...d.hb.filter(([a, len]) => over(a, len)).map(([, len]) => len))
        const raf = Math.max(0, ...d.raf.filter(([a, len]) => over(a, len)).map(([, len]) => len))
        const render = Math.max(0, ...d.render.filter(([a, len]) => over(a, len)).map(([, len]) => len))
        const lag = Math.max(0, ...nodeLag.filter(([a, len]) => a < x.fired + 300 && a + len > x.fired - 50).map(([, len]) => len))
        const inPoll = polls.some(([a, b]) => a <= x.fired && b >= x.fired)
        const by = ts ? ts.s - firedP : Number.POSITIVE_INFINITY
        const kind = !ts ? 'never' : by <= 30 ? 'onTime' : hb >= by - 15 ? (render >= by - 15 ? 'pageRendering' : 'pageBusy') : 'beforePage'
        cause[kind as keyof typeof cause] = (cause[kind as keyof typeof cause] ?? 0) + 1
        const off = j.byNote.get(x.id)
        return `n${x.id} fired +${(x.fired - x.at).toFixed(0)} ack +${Number.isFinite(x.acked) ? (x.acked - x.at).toFixed(0) : '-'} stamp +${ts ? (ts.s - x.stamp).toFixed(0) : '-'} (pointer +${pd ? (pd.s - x.stamp).toFixed(0) : '-'}) got +${ts ? (ts.g - x.stamp).toFixed(0) : '-'} judged ${off?.toFixed(1) ?? 'never'} | page held ${hb.toFixed(0)} frame ${raf.toFixed(0)} frame+render ${render.toFixed(0)} runner lag ${lag.toFixed(0)} poll ${inPoll ? 'yes' : 'no'} → ${kind}`
      })
      // Where the song began, page ms: by the song's own position (each frame), by the round's clock,
      // and by the player's ear (stamp − note, per tap).
      const zs = await page.evaluate(() => (window as unknown as { __z: [number, number, number][] }).__z)
      const q = (xs: number[], f: number): number => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * f))] ?? Number.NaN
      const song = zs.map((r) => r[1]); const round = zs.map((r) => r[2]); const ears = [...new Set(sends.map((x) => (x.stamp - x.time * 1000).toFixed(1)))]
      const med = q(song, 0.5)
      const levels = new Map<number, number>(); for (const v of song) { const k = Math.round(v - med); levels.set(k, (levels.get(k) ?? 0) + 1) }
      console.log(`ZEROS ${test.info().project.name}: song min ${Math.min(...song).toFixed(1)} p5 ${q(song, 0.05).toFixed(1)} median ${med.toFixed(1)} p95 ${q(song, 0.95).toFixed(1)} (${song.length} frames; ms from median → frames ${[...levels].sort((a, b) => a[0] - b[0]).map(([k, n]) => `${k}:${n}`).join(' ')}) | round median ${q(round, 0.5).toFixed(1)} first ${round[0]?.toFixed(1)} last ${round.at(-1)?.toFixed(1)} | ear ${ears.join(', ')}`)
      const held = d.hb.reduce((a, [, len]) => a + len, 0)
      const rendered = d.render.reduce((a, [, len]) => a + len, 0)
      const top = [...cpu].map(([k, v]) => [k, v.reduce((a, b) => a + b, 0) / v.length] as const).sort((a, b) => b[1] - a[1]).slice(0, 8)
      console.log(`TAP TIMES ${test.info().project.name} (cpus ${os.cpus().length}, load ${os.loadavg().map((v) => v.toFixed(1)).join('/')}, frames ${d.frames} (${fps}); page held >25 ms ${d.hb.length}× (${(held / 1000).toFixed(1)} s), frame turns >16 ms ${d.render.length}× (${(rendered / 1000).toFixed(1)} s), callbacks >8 ms ${d.raf.length}×, runner lag >25 ms ${nodeLag.length}×): ${JSON.stringify(cause)}\n  CPU % by process (mean of ${cpu.size ? [...cpu.values()][0]!.length : 0} samples): ${top.map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ')}\n  ${lines.join('\n  ')}`)
    }
    const signed = j.offsets
    const abs = signed.map(Math.abs).sort((a, b) => a - b)
    console.log(`touch ${test.info().project.name}: tapped ${tapped}, PERFECT ${j.perfect}, GOOD ${j.good}, MISS ${j.miss}; offset median ${[...signed].sort((a, b) => a - b)[signed.length >> 1]?.toFixed(1)} ms, |offset| max ${abs.at(-1)?.toFixed(1)} ms`)
    if (j.perfect !== tapped) {
      const got = await page.evaluate(() => window.__got ?? [])
      for (const x of sends) {
        const off = j.byNote.get(x.id)
        if (off !== undefined && Math.abs(off) <= PERFECT * 1000) continue
        const g = got.filter((e) => e.s > x.stamp - 50).sort((a, b) => a.s - b.s)[0]
        console.log(`NOT PERFECT note ${x.id} (at ${x.time.toFixed(3)} s): judged ${off?.toFixed(1) ?? 'never'} ms; the runner sent it ${x.late.toFixed(0)} ms after its beat; the page stamped it ${g ? `${(g.s - x.stamp).toFixed(0)} ms` : '-'} and got it ${g ? `${(g.g - x.stamp).toFixed(0)} ms` : '-'} after its beat`)
      }
      // What the taps landed on, what the game took, and what the round and the song did meanwhile.
      const ev = await page.evaluate(() => ({ taps: window.__taps ?? [], tr: (window as unknown as { __tr: string[] }).__tr.filter((x) => / state |click|#\d/.test(x)).slice(0, 60), t0: window.__t0 ?? 0, pads: [...document.querySelectorAll<HTMLElement>('.rhythm__pad')].map((b) => { const r = b.getBoundingClientRect(); return `${b.dataset['control']}@${Math.round(r.left + r.width / 2)},${Math.round(r.top + r.height / 2)}` }), clock: document.querySelector<HTMLElement>('[data-audio]')?.dataset['clock'], t: document.querySelector<HTMLElement>('[data-audio]')?.dataset['t'] }))
      console.log(`TAPS ${test.info().project.name}: pads then ${JSON.stringify(pads.map((x) => `${Math.round(x.x)},${Math.round(x.y)}`))}, now ${ev.pads.join(' ')}; clock ${ev.clock} t=${ev.t}; down: ${ev.taps.slice(0, 80).join(' ')}`)
      console.log(`TRACE ${test.info().project.name} (from ${Math.round(ev.t0)}): ${ev.tr.join(' | ')}`)
    }
    expect(tapped).toBeGreaterThan(15)
    // A tap carries no stamp of its own here: the browser stamps it when its page gets to it. On a
    // page drawing 4 a second (CI's Linux WebKit) that can be 80-140 ms after the tap was sent, and
    // the game rightly judges it by that stamp. Owner's choice, 12-05: a tap the browser stamped
    // more than 30 ms after it was sent is counted apart and named — at most one in ten — and every
    // tap stamped on time is PERFECT.
    const got = (await page.evaluate(() => window.__got ?? [])).map((x) => ({ ...x, used: false }))
    const stampedLate = new Map<string, number>()
    for (const x of [...sends].sort((a, b) => a.stamp - b.stamp)) {
      const sent = x.stamp + x.late
      const g = got.find((e) => !e.used && e.s >= sent - 5 && e.s < sent + 1000)
      if (g) g.used = true
      const by = g ? g.s - sent : Number.POSITIVE_INFINITY
      if (by > 30) stampedLate.set(x.id, by)
    }
    console.log(`(taps the browser stamped more than 30 ms after they were sent: ${stampedLate.size} of ${tapped}${stampedLate.size ? ` — ${[...stampedLate].map(([id, by]) => `note ${id} +${Number.isFinite(by) ? by.toFixed(0) : 'never'} ms`).join(', ')}` : ''})`)
    expect(stampedLate.size, 'taps the browser stamped late: one in ten at most').toBeLessThanOrEqual(Math.floor(tapped / 10))
    const offBeat = sends.filter((x) => !stampedLate.has(x.id)).filter((x) => !(Math.abs(j.byNote.get(x.id) ?? Number.POSITIVE_INFINITY) <= PERFECT * 1000)).map((x) => x.id)
    expect(offBeat, 'every tap stamped on time is PERFECT').toEqual([])
    expect(j.good + j.miss, 'nothing but the taps stamped late is off the beat').toBeLessThanOrEqual(stampedLate.size)
    expect(await page.evaluate(() => window.__m.errors)).toEqual([])
  })
})

test.describe('when the music stops or never comes', () => {
  test('the sound switched off mid-round and on again: the notes keep real time without it, and are back on the song after', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'presses stamped through the DevTools protocol (Chromium)')
    test.setTimeout(150_000)
    await open(page)
    await begin(page)
    await throttle(page, 30)
    // Someone playing the whole time, to the game's own clock — song or no song.
    const player = play(page, 28, () => Math.random() * 40, { source: 'game' })
    await page.waitForTimeout(5000)
    await page.locator('[data-game-sound]').click()
    await expect.poll(() => page.evaluate(() => document.querySelector<HTMLElement>('[data-audio]')!.dataset['clock'])).toBe('wall')
    const silent = await page.evaluate(() => [...window.__m.els].filter((e) => !e.paused && /\/music\//.test(e.currentSrc || e.src)).length)
    expect(silent, 'no song while the sound is off').toBe(0)
    const offAt = await page.evaluate(() => ({ t: Number(document.querySelector<HTMLElement>('[data-audio]')!.dataset['t']), now: performance.now() }))
    await page.waitForTimeout(7000)
    const offEnd = await page.evaluate(() => ({ t: Number(document.querySelector<HTMLElement>('[data-audio]')!.dataset['t']), now: performance.now() }))
    const onAt = await page.evaluate(() => performance.now())
    const dump = async (why: string): Promise<void> => {
      const fr = await page.evaluate((from) => window.__sync!.frames.filter((f) => f.now > from - 100), onAt)
      const t0 = await page.evaluate(() => performance.now())
      const tr = await page.evaluate(() => (window as unknown as { __tr: string[] }).__tr.filter((x) => / media |#\d/.test(x)).slice(-40))
      console.log(`${why} (trace clock ends ${Math.round(t0)}, sound on at ${Math.round(onAt)}) FRAMES ` + fr.filter((_, i) => i % 6 === 0 || i < 12).slice(0, 60).map((f) => `${Math.round(f.now - onAt)}:cur=${f.cur.toFixed(3)} t=${f.t.toFixed(3)} fl=${f.flowing ? 1 : 0} ${f.clock}`).join(' | '))
      console.log('MEDIA ' + tr.join(' || '))
    }
    const longWait = setTimeout(() => void dump('STILL NOT BACK 20 s after sound on').catch(() => undefined), 20_000)
    await page.locator('[data-game-sound]').click()
    try {
      await expect.poll(() => page.evaluate(() => document.querySelector<HTMLElement>('[data-audio]')!.dataset['clock']), { intervals: [50] }).toBe('song')
    } catch (e) {
      const fr = await page.evaluate((from) => window.__sync!.frames.filter((f) => f.now > from - 100), onAt)
      const els = await page.evaluate(() => [...window.__m.els].map((x) => `${(x.currentSrc || x.src).split('/').pop()} paused=${x.paused} t=${x.currentTime.toFixed(3)} rs=${x.readyState} ns=${x.networkState} seeking=${x.seeking} err=${x.error?.code ?? ''}`))
      await dump('POLL FAILED')
      console.log('SOUND-ON FRAMES ' + fr.filter((_, i) => i % 5 === 0 || i < 12).map((f) => `${Math.round(f.now - onAt)}:cur=${f.cur.toFixed(3)} t=${f.t.toFixed(3)} fl=${f.flowing ? 1 : 0} on=${f.on ? 1 : 0} ${f.clock}`).join(' | '))
      console.log('ELS ' + els.join(' || '))
      throw e
    }
    const backAt = await page.evaluate(() => performance.now())
    if (backAt - onAt > 1000) await dump(`BACK ONLY AFTER ${Math.round(backAt - onAt)} ms`)
    const played = await player
    clearTimeout(longWait)
    const j = await judged(page, 28)
    const w = await waits(page, played)
    const steady = played.presses.filter((p) => !w.into.has(p.id)).map((p) => Math.abs(j.byNote.get(p.id) ?? Number.NaN)).sort((a, b) => a - b)
    const into = played.presses.filter((p) => w.into.has(p.id)).map((p) => j.byNote.get(p.id))
    const d = await drift(page, backAt)
    const rate = (offEnd.t - offAt.t) / ((offEnd.now - offAt.now) / 1000)
    console.log(`sound off/on ${test.info().project.name}: silent for ${((offEnd.now - offAt.now) / 1000).toFixed(1)} s at ${rate.toFixed(3)}× real time; pressed ${played.pressed}, PERFECT ${j.perfect}, GOOD ${j.good}, MISS ${j.miss}; waits ${w.windows.map((x) => `${Math.round(x.to - x.from)} ms`).join(', ')}, pressed into them ${into.length} (${into.map((x) => `${x?.toFixed(1)} ms`).join(', ')}); the rest |offset| max ${steady.at(-1)?.toFixed(1)} ms; ${show('sync after', d)}`)
    expect(rate, 'real time while the sound is off').toBeGreaterThan(0.97)
    expect(rate).toBeLessThan(1.03)
    expect(j.miss).toBe(0)
    expect(played.pressed).toBeGreaterThan(25)
    expect(steady.every(Number.isFinite), 'every press was judged').toBe(true)
    expect(steady.at(-1)!, 'presses made to a running clock, ms off their beat').toBeLessThan(PERFECT * 1000 / 2)
    expect(into.length).toBeLessThanOrEqual(2)
    expect(d.max).toBeLessThan(PERFECT / 2)
    expect(await page.evaluate(() => window.__m.errors)).toEqual([])
  })

  test('the song fails to load: the round plays out in real time to its end, every note on time, nothing broken', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'presses stamped through the DevTools protocol (Chromium)')
    test.setTimeout(150_000)
    await page.route('**/assets/audio/music/desk_morning.m4a', (route) => route.abort('failed'))
    await open(page)
    await begin(page)
    await throttle(page, 30)
    await expect.poll(() => page.evaluate(() => document.querySelector<HTMLElement>('[data-audio]')?.dataset['clock']), { timeout: 15_000 }).toBe('wall')
    const t0 = await page.evaluate(() => ({ t: Number(document.querySelector<HTMLElement>('[data-audio]')!.dataset['t']), now: performance.now() }))
    const { pressed } = await play(page, 61, () => Math.random() * 40, { source: 'game' })
    await expect(layer(page), 'the round ends by itself, with its result').toHaveAttribute('data-state', 'RESULT', { timeout: 10_000 })
    await expect(page.locator('[data-game-result]')).toBeVisible()
    const j = await judged(page, 61)
    const t1 = await page.evaluate(() => ({ t: Number(document.querySelector<HTMLElement>('[data-audio]')!.dataset['t']), now: performance.now() }))
    const rate = (t1.t - t0.t) / ((t1.now - t0.now) / 1000)
    console.log(`no song ${test.info().project.name}: clock ran at ${rate.toFixed(3)}× real time at 30 fps; pressed ${pressed}, PERFECT ${j.perfect}, GOOD ${j.good}, MISS ${j.miss}`)
    expect(rate, 'real time, not a capped frame at a time').toBeGreaterThan(0.97)
    expect(rate).toBeLessThan(1.03)
    expect(pressed).toBeGreaterThan(80)
    expect(j.miss).toBe(0)
    expect(j.perfect).toBe(pressed)
    // A missing song is the song's problem, not the page's: nothing thrown, nothing unhandled.
    expect(await page.evaluate(() => window.__m.errors.filter((e) => /^(pageerror|rejection)/.test(e)))).toEqual([])
  })

  test('the song stalls for longer than any buffering (10 s): the round goes on without it, then the song is put back where the round is', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'the held download is Chromium\'s media fetch')
    test.setTimeout(150_000)
    const SIZE = 744_060
    const FIRST = 250_000
    let release: () => void = () => undefined
    const held = new Promise<void>((r) => { release = r })
    await page.route('**/assets/audio/music/desk_morning.m4a', async (route) => {
      const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers()['range'] ?? '')
      const from = range ? Number(range[1]) : 0
      const resp = await route.fetch({ headers: { ...route.request().headers(), range: `bytes=${from}-` } })
      const body = await resp.body()
      if (from < FIRST) {
        const part = body.subarray(0, FIRST - from)
        await route.fulfill({ status: 206, body: part, headers: { 'content-type': 'audio/mp4', 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${FIRST - 1}/${SIZE}`, 'content-length': String(part.length) } })
        return
      }
      await held
      await route.fulfill({ status: 206, body, headers: { 'content-type': 'audio/mp4', 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${SIZE - 1}/${SIZE}`, 'content-length': String(body.length) } })
    })
    await open(page)
    await begin(page)
    await throttle(page, 30)
    // Someone playing all the while, to whatever the game's clock says.
    const player = play(page, 48, () => Math.random() * 40, { source: 'game' })
    const clock = (): Promise<string> => page.evaluate(() => document.querySelector<HTMLElement>('[data-audio]')!.dataset['clock'] ?? '')
    await expect.poll(clock, { timeout: 40_000, intervals: [100] }).toBe('waiting')
    // Past the 8 s it waits: lost, and the round goes on in real time.
    await expect.poll(clock, { timeout: 15_000, intervals: [200] }).toBe('lost')
    const a = await page.evaluate(() => ({ t: Number(document.querySelector<HTMLElement>('[data-audio]')!.dataset['t']), now: performance.now() }))
    await page.waitForTimeout(1500)
    const b = await page.evaluate(() => ({ t: Number(document.querySelector<HTMLElement>('[data-audio]')!.dataset['t']), now: performance.now() }))
    expect((b.t - a.t) / ((b.now - a.now) / 1000), 'real time while the song is gone').toBeGreaterThan(0.95)
    expect(await layer(page).getAttribute('data-state')).toBe('PLAYING')
    // The song comes back: put where the round is, and the clock is the song again.
    release()
    await expect.poll(clock, { timeout: 15_000, intervals: [100] }).toBe('song')
    const backAt = await page.evaluate(() => performance.now())
    await page.waitForTimeout(5000)
    const d = await drift(page, backAt, false)
    const where = await page.evaluate(() => ({ t: Number(document.querySelector<HTMLElement>('[data-audio]')!.dataset['t']), cur: [...window.__m.els].find((e) => /desk_morning/.test(e.currentSrc || e.src) && !e.paused)!.currentTime }))
    const played = await player
    const j = await judged(page, 48)
    const w = await waits(page, played)
    const steady = played.presses.filter((p) => !w.into.has(p.id)).map((p) => Math.abs(j.byNote.get(p.id) ?? Number.NaN)).sort((a, b) => a - b)
    const into = played.presses.filter((p) => w.into.has(p.id)).map((p) => j.byNote.get(p.id))
    if (j.miss) {
      const all = await page.evaluate(() => window.__judged ?? [])
      console.log('MISSES ' + all.filter((x) => x.kind === 'miss').map((x) => `t=${x.t.toFixed(3)}`).join(' | ') + ' WAITS ' + w.windows.map((x) => `${Math.round(x.from)}-${Math.round(x.to)}`).join(', '))
    }
    console.log(`lost and found ${test.info().project.name}: back on the song at ${where.cur.toFixed(2)} s with the round at ${where.t.toFixed(2)} s; ${show('sync after', d)}; played ${played.pressed}, PERFECT ${j.perfect}, GOOD ${j.good}, MISS ${j.miss}; pressed into the waits ${into.length} (${into.map((x) => `${x?.toFixed(1)} ms`).join(', ')}); the rest |offset| max ${steady.at(-1)?.toFixed(1)} ms`)
    expect(Math.abs(where.cur - where.t)).toBeLessThan(0.05)
    expect(j.miss, 'nothing missed for the song going away and coming back').toBe(0)
    expect(steady.every(Number.isFinite), 'every press was judged').toBe(true)
    expect(steady.at(-1)!, 'presses made to a running clock, ms off their beat').toBeLessThan(PERFECT * 1000 / 2)
    expect(into.length).toBeLessThanOrEqual(2)
    expect(d.max).toBeLessThan(PERFECT / 2)
    expect(await page.evaluate(() => window.__m.errors)).toEqual([])
  })
})
