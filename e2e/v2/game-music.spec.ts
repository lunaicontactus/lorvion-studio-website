import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * Each arcade game its own song (11-30).
 *
 * Played on the site, every one of the seven games sounded the same: none had
 * a track, so the garage's song simply went on under all of them (and the
 * rhythm game's chart was the garage's song too). This listens the way a
 * visitor does — the room, the arcade, a game, its round, a restart, out
 * again — and reads what is actually playing off the media elements
 * themselves, not off the table of paths.
 */

const TRACK: Record<string, string> = {
  ideas: 'tiny_office_tumbles.m4a',
  bugs: 'parcel.m4a',
  starfall: 'moon_lantern_drift.m4a',
  memory: 'snack.m4a',
  rhythm: 'desk_morning.m4a',
  story: 'poko.m4a',
  treat: 'little_drawer_clue.m4a',
}
const GAMES = Object.keys(TRACK)

declare global {
  interface Window {
    __m: { els: Set<HTMLMediaElement>; log: { t: number; ev: string; src: string }[]; errors: string[] }
  }
}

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
    w.__m = { els: new Set(), log: [], errors: [] }
    addEventListener('error', (e) => { if (e instanceof ErrorEvent) w.__m.errors.push(`pageerror: ${e.message}`) })
    addEventListener('unhandledrejection', (e) => w.__m.errors.push(`rejection: ${String((e as PromiseRejectionEvent).reason)}`))
    const name = (el: HTMLMediaElement): string => (el.currentSrc || el.src).replace(location.origin, '')
    const watch = (el: HTMLMediaElement): void => {
      if (w.__m.els.has(el)) return
      w.__m.els.add(el)
      for (const ev of ['playing', 'pause', 'ended']) el.addEventListener(ev, () => w.__m.log.push({ t: Math.round(performance.now()), ev, src: name(el) }))
      el.addEventListener('error', () => w.__m.errors.push(name(el)))
    }
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      watch(this)
      return play.call(this)
    }
  })
}

/** Songs actually sounding: playing media elements holding music (not effects, not the air). */
const music = (page: Page): Promise<string[]> =>
  page.evaluate(() => [...window.__m.els]
    .filter((e) => !e.paused && !e.ended)
    .map((e) => (e.currentSrc || e.src).replace(location.origin, ''))
    .filter((s) => /\/assets\/audio\/(music\/|ambient\.m4a)/.test(s))
    .map((s) => s.split('/').pop()!)
    .sort())

/** Wait until the music is exactly `want` (fades take up to ~1.5 s). */
async function hear(page: Page, want: string[], why: string, ms = 8000): Promise<void> {
  await expect.poll(() => music(page), { message: why, timeout: ms, intervals: [150] }).toEqual([...want].sort())
}

async function inside(page: Page): Promise<void> {
  await page.goto('/?audiodebug', { waitUntil: 'load' })
  const b = page.locator('[data-sound-toggle]').first()
  if ((await b.getAttribute('aria-pressed')) !== 'true') await b.click()
  await expect(b).toHaveAttribute('aria-pressed', 'true')
  await page.locator('[data-alley-enter]').click()
  await expect(page.locator('[data-garage]')).toBeVisible({ timeout: 20_000 })
  await hear(page, ['garage.m4a'], 'the room plays its own song', 15_000)
}

async function pick(page: Page, id: string): Promise<void> {
  const t = page.locator('[data-object="arcade"]')
  await t.focus()
  await page.waitForTimeout(250)
  await t.press('Enter')
  await page.locator(`[data-pick="${id}"]`).click({ timeout: 10_000 })
  await expect(page.locator('[data-game-start]')).toBeVisible({ timeout: 30_000 })
}

const layer = (page: Page) => page.locator('.game-layer')

/** 시작, then the 3-2-1, then a moment of play — waited for by the runner's own state, not a guess. */
async function start(page: Page): Promise<void> {
  await page.locator('[data-game-start]').click()
  await expect(layer(page), 'the round begins after the 3-2-1').toHaveAttribute('data-state', /^(PLAYING|PAUSED|RESULT)$/, { timeout: 20_000 })
  await page.waitForTimeout(1500)
}

/**
 * Bring up the card over the round: the pause card, or the result card if the round is already
 * over. Read off the runner's state (data-state), because Escape means two things — it pauses a
 * round being played and leaves a game that is not (READY, COUNTDOWN, PAUSED, RESULT) — and on a
 * slow runner the round may have ended, or the window gone (a blur is a pause), before the key.
 */
async function card(page: Page): Promise<'PAUSED' | 'RESULT'> {
  await expect(layer(page), 'a round, not the 3-2-1').toHaveAttribute('data-state', /^(PLAYING|PAUSED|RESULT)$/, { timeout: 20_000 })
  if ((await layer(page).getAttribute('data-state')) === 'PLAYING') await page.keyboard.press('Escape')
  await expect(layer(page)).toHaveAttribute('data-state', /^(PAUSED|RESULT)$/, { timeout: 5000 })
  const st = (await layer(page).getAttribute('data-state')) as 'PAUSED' | 'RESULT'
  await expect(page.locator(st === 'PAUSED' ? '[data-game-paused]' : '[data-game-result]')).toBeVisible({ timeout: 5000 })
  return st
}

async function quit(page: Page): Promise<void> {
  await card(page)
  await page.locator('[data-game-overlay] [data-game-exit]').click({ timeout: 5000 })
  await expect(page.locator('[data-game-shell]')).toHaveCount(0, { timeout: 8000 })
}

/** 처음부터 from the pause card, or 재도전 from the result card — the same restart (runner #retry). */
async function restart(page: Page): Promise<void> {
  const st = await card(page)
  await page.locator(st === 'PAUSED' ? '[data-game-paused] [data-game-restart]' : '[data-game-result] [data-game-retry]').click({ timeout: 5000 })
}

test('the room, then each of the seven games: its own song from the ready card to the round, never the garage\'s; out again, the garage\'s back', async ({ page }) => {
  test.setTimeout(420_000)
  await listen(page)
  await inside(page)
  const heard: Record<string, string> = {}
  for (const id of GAMES) {
    await pick(page, id)
    await hear(page, [TRACK[id]!], `${id}: its own song on the ready card, the garage's gone`)
    await start(page)
    await hear(page, [TRACK[id]!], `${id}: one song in the round, and it is its own`)
    heard[id] = (await music(page))[0]!
    await quit(page)
    await hear(page, ['garage.m4a'], `${id}: out of the game, the garage's song is back`)
  }
  // seven games, seven songs — none of them the garage's
  expect(new Set(Object.values(heard)).size).toBe(GAMES.length)
  expect(Object.values(heard)).not.toContain('garage.m4a')
  expect(await page.evaluate(() => window.__m.errors)).toEqual([])
})

test('a restart is the same song once, not twice; the sound switch in the game silences it and brings back the game\'s, not the room\'s', async ({ page }) => {
  test.setTimeout(240_000)
  await listen(page)
  await inside(page)
  for (const id of ['ideas', 'rhythm']) {
    await pick(page, id)
    await start(page)
    for (let i = 0; i < 2; i++) {
      await restart(page)
      await expect(layer(page)).toHaveAttribute('data-state', /^(PLAYING|PAUSED|RESULT)$/, { timeout: 20_000 })
      await page.waitForTimeout(1500)
      await hear(page, [TRACK[id]!], `${id}: after restart ${i + 1}, one song`)
    }
    // rhythm: the round's song restarts on the beat — one element sounding, never the ready card's beside it
    const playing = await page.evaluate(() => [...window.__m.els].filter((e) => !e.paused && /\/music\//.test(e.src)).length)
    expect(playing, `${id}: one music player sounding`).toBe(1)
    const sw = page.locator('[data-game-sound]')
    await sw.click()
    await hear(page, [], `${id}: sound off in the game, nothing plays`)
    await sw.click()
    if (id !== 'rhythm') await hear(page, [TRACK[id]!], `${id}: sound on again, the game's own song (not the garage's)`)
    else expect(await music(page), 'rhythm: sound on again, never the garage\'s').not.toContain('garage.m4a')
    await quit(page)
    await hear(page, ['garage.m4a'], `${id}: out, the garage's back`)
  }
  expect(await page.evaluate(() => window.__m.errors)).toEqual([])
})

test('a game opened from a link plays its song from the first press, and the music level is the visitor\'s', async ({ page }) => {
  test.setTimeout(120_000)
  await listen(page)
  // the visitor's music knob at 40 % (settings), sound on
  await page.goto('/settings.html', { waitUntil: 'load' })
  await page.evaluate(() => {
    localStorage.setItem('eungarage:levels', JSON.stringify({ music: 0.4, sfx: 0.9 }))
  })
  const b = page.locator('[data-sound-toggle]').first()
  if ((await b.getAttribute('aria-pressed')) !== 'true') await b.click()
  await page.goto('/?play=starfall&audiodebug#garage', { waitUntil: 'load' })
  await expect(page.locator('[data-game-start]')).toBeVisible({ timeout: 30_000 })
  await start(page)
  await hear(page, [TRACK['starfall']!], 'from a link: the game\'s own song once 시작 is pressed')
  const mix = await page.evaluate(() => {
    const a = (window as unknown as { __audio: { mixer: { snapshot(): { buses: Record<string, number> }; busOf(e: HTMLMediaElement): string | null } } }).__audio
    const el = [...window.__m.els].find((e) => !e.paused && /moon_lantern_drift/.test(e.src))!
    return { bus: a.mixer.busOf(el), music: a.mixer.snapshot().buses['music'], sfx: a.mixer.snapshot().buses['sfx'] }
  })
  expect(mix.bus).toBe('music')
  expect(mix.music).toBeCloseTo(0.4, 2)
  // effects keep their own knob: 0.9 of their standing level (0.8, src/systems/audio.ts applyLevels)
  expect(mix.sfx).toBeCloseTo(0.9 * 0.8, 2)
  expect(await page.evaluate(() => window.__m.errors)).toEqual([])
})
