import { test, expect } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

/**
 * 모모의 차고 정리 대작전 (12-07), played the way a visitor plays it: a mouse dragging things onto
 * their boxes, a click then a click, the keyboard, a finger on a phone. The rules are unit-tested
 * (test/tidy.test.ts); this is the screen, the controls, the runner around it (start, pause,
 * restart, the best score, back to the garage), on every browser project.
 */

const SEED = 7
const game = (page: Page) => page.locator('.v2g--tidy')
const layer = (page: Page) => page.locator('.game-layer')
const sorted = async (page: Page): Promise<number> => Number(await game(page).getAttribute('data-sorted'))
const wave = async (page: Page): Promise<number> => Number(await game(page).getAttribute('data-wave'))

async function open(page: Page): Promise<void> {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  ;(page as unknown as { __errors: string[] }).__errors = errors
  await page.addInitScript(() => {
    try {
      if (!sessionStorage.getItem('kept')) {
        localStorage.clear()
        localStorage.setItem('eungarage:garageHinted', 'true')
        sessionStorage.setItem('kept', '1')
      }
    } catch { /* private mode */ }
  })
  await page.goto(`/?play=tidy&tidyseed=${SEED}#garage`, { waitUntil: 'load' })
  await expect(page.locator('[data-game-start]')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('.game__name')).toContainText(/모모의 차고 정리 대작전|Momo’s Big Garage Tidy-Up/)
}

async function begin(page: Page): Promise<void> {
  // The ready card settles for its first moments; press it once it is still, as a person does.
  await page.evaluate(() => new Promise<void>((done) => {
    let last = ''
    let since = performance.now()
    const tick = (): void => {
      const r = document.querySelector('[data-game-start]')?.getBoundingClientRect()
      const k = r ? `${r.left},${r.top},${r.width},${r.height}` : ''
      if (k !== last) { last = k; since = performance.now() }
      if (k && performance.now() - since >= 300) done()
      else requestAnimationFrame(tick)
    }
    tick()
  }))
  await page.locator('[data-game-start]').click()
  await expect(layer(page)).toHaveAttribute('data-state', 'PLAYING', { timeout: 20_000 })
  await expect(game(page).locator('.tidy__thing').first()).toBeVisible()
}

/** A thing on the floor and its own box (by kind), and a box that is not its own. */
async function thingAndBox(page: Page, n = 0): Promise<{ thing: Locator; box: Locator; wrong: Locator; kind: string }> {
  const thing = game(page).locator('.tidy__thing').nth(n)
  const kind = (await thing.getAttribute('data-kind'))!
  return {
    thing,
    kind,
    box: game(page).locator(`.tidy__box[data-kind="${kind}"]`),
    wrong: game(page).locator(`.tidy__box:not([data-kind="${kind}"])`).first(),
  }
}

async function centre(l: Locator): Promise<{ x: number; y: number }> {
  const r = (await l.boundingBox())!
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
}

async function drag(page: Page, from: Locator, to: Locator): Promise<void> {
  const a = await centre(from)
  const b = await centre(to)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(a.x + (b.x - a.x) * 0.3, a.y + (b.y - a.y) * 0.3, { steps: 4 })
  await page.mouse.move(b.x, b.y, { steps: 6 })
  await page.mouse.up()
}

const secondsLeft = async (page: Page): Promise<number> => Number(await page.locator('[data-game-time]').textContent())
const score = async (page: Page): Promise<number> => Number(await page.locator('[data-game-score]').textContent())

test('desktop: drag, click-then-click and the keyboard put things away; a wrong box costs 2 s; a clear floor is the next, bigger pile', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the phone test below')
  test.setTimeout(150_000)
  await open(page)
  await begin(page)
  expect(await wave(page)).toBe(1)
  await expect(game(page).locator('.tidy__box')).toHaveCount(3)
  const total = await game(page).locator('.tidy__thing').count()
  expect(total).toBe(6)

  // 1. Drag with the mouse onto its box.
  let t = await thingAndBox(page, 0)
  await drag(page, t.thing, t.box)
  await expect.poll(() => sorted(page), { message: 'a dragged thing is put away' }).toBe(1)
  await expect(game(page).locator('.tidy__thing')).toHaveCount(total - 1)
  expect(await score(page)).toBe(10)

  // 2. A wrong box: the thing stays, the combo ends, two seconds go.
  t = await thingAndBox(page, 0)
  const before = await secondsLeft(page)
  await t.thing.click()
  await expect(t.thing).toHaveClass(/is-picked/)
  await t.wrong.click()
  const after = await secondsLeft(page)
  expect(before - after, 'two seconds off for the wrong box').toBeGreaterThanOrEqual(2)
  expect(before - after).toBeLessThanOrEqual(3)
  expect(await sorted(page)).toBe(1)
  expect(await game(page).getAttribute('data-combo')).toBe('0')
  await expect(game(page).locator('.tidy__thing')).toHaveCount(total - 1)

  // 3. Click the thing, then its box.
  await t.box.click()
  await expect.poll(() => sorted(page), { message: 'click then click' }).toBe(2)

  // 4. The keyboard: → chooses a thing, its box's number puts it away.
  await page.keyboard.press('ArrowRight')
  const picked = game(page).locator('.tidy__thing.is-picked')
  await expect(picked).toHaveCount(1)
  const kind = await picked.getAttribute('data-kind')
  const num = await game(page).locator(`.tidy__box[data-kind="${kind}"]`).getAttribute('data-choice')
  await page.keyboard.press(num!)
  await expect.poll(() => sorted(page), { message: 'the keyboard' }).toBe(3)

  // The rest by dragging; the floor clears, MOMO dances, the next pile has four boxes and more things.
  while ((await game(page).locator('.tidy__thing').count()) > 0) {
    t = await thingAndBox(page, 0)
    await drag(page, t.thing, t.box)
  }
  await expect(game(page)).toHaveAttribute('data-party', 'on')
  await expect(game(page).locator('.tidy__party')).toBeVisible()
  await expect.poll(() => wave(page), { timeout: 5000 }).toBe(2)
  await expect(game(page).locator('.tidy__box')).toHaveCount(4)
  await expect(game(page).locator('.tidy__thing')).toHaveCount(8)

  // REVEN comes to the second pile (8–12 s); a click shoos her for +30.
  await expect(game(page)).toHaveAttribute('data-reven', 'here', { timeout: 15_000 })
  const s0 = await score(page)
  await game(page).locator('.tidy__reven').click()
  await expect(game(page)).toHaveAttribute('data-reven', 'away')
  expect(await score(page)).toBe(s0 + 30)

  // Pause and resume: nothing moves while paused.
  await page.keyboard.press('Escape')
  await expect(layer(page)).toHaveAttribute('data-state', 'PAUSED')
  const paused = await secondsLeft(page)
  await page.waitForTimeout(1500)
  expect(await secondsLeft(page)).toBe(paused)
  await page.locator('[data-game-paused] [data-game-resume]').click()
  await expect(layer(page)).toHaveAttribute('data-state', /^(COUNTDOWN|PLAYING)$/)
  await expect(layer(page)).toHaveAttribute('data-state', 'PLAYING', { timeout: 10_000 })

  // The round runs out: the result, and the score kept as the best.
  const result = page.locator('[data-game-result]')
  await expect(result).toBeVisible({ timeout: 70_000 })
  const final = Number(await result.getAttribute('data-score'))
  expect(final).toBeGreaterThan(0)
  expect(Number(await result.getAttribute('data-best'))).toBe(final)
  await expect(result).toContainText(/정리한 물건|things put away/)
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /score|best|arcade/i.test(k)).length)).toBeGreaterThan(0)

  // Again from the start, then out to the garage.
  await result.locator('[data-game-retry]').click()
  await expect(layer(page)).toHaveAttribute('data-state', 'PLAYING', { timeout: 20_000 })
  expect(await wave(page)).toBe(1)
  expect(await sorted(page)).toBe(0)
  await page.keyboard.press('Escape')
  await page.locator('[data-game-overlay] [data-game-exit]').click()
  await expect(page.locator('[data-game-shell]')).toHaveCount(0, { timeout: 8000 })
  await expect(page.locator('[data-garage]')).toBeVisible()
  expect((page as unknown as { __errors: string[] }).__errors).toEqual([])
})

test('phone: tap a thing, tap its box — every box a thumb’s size, nothing off the edge, REVEN tapped away', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'the desktop test above')
  test.setTimeout(150_000)
  await open(page)
  await begin(page)
  const vw = page.viewportSize()!.width
  const vh = page.viewportSize()!.height
  for (const b of await game(page).locator('.tidy__box').all()) {
    const r = (await b.boundingBox())!
    expect(r.height, 'a box is a thumb high').toBeGreaterThanOrEqual(44)
    expect(r.width).toBeGreaterThanOrEqual(44)
    expect(r.x).toBeGreaterThanOrEqual(0)
    expect(r.x + r.width).toBeLessThanOrEqual(vw + 1)
    expect(r.y + r.height).toBeLessThanOrEqual(vh + 1)
  }
  for (const th of await game(page).locator('.tidy__thing').all()) {
    const r = (await th.boundingBox())!
    expect(r.width, 'a thing is a thumb wide').toBeGreaterThanOrEqual(44)
    expect(r.x).toBeGreaterThanOrEqual(-1)
    expect(r.x + r.width).toBeLessThanOrEqual(vw + 1)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no sideways scroll').toBe(true)

  // Clear the first pile by taps.
  for (let n = 1; (await game(page).locator('.tidy__thing').count()) > 0; n++) {
    const t = await thingAndBox(page, 0)
    const a = await centre(t.thing)
    await page.touchscreen.tap(a.x, a.y)
    await expect(t.thing).toHaveClass(/is-picked/)
    const b = await centre(t.box)
    await page.touchscreen.tap(b.x, b.y)
    await expect.poll(() => sorted(page), { message: `tap ${n}` }).toBe(n)
  }
  await expect.poll(() => wave(page), { timeout: 5000 }).toBe(2)
  await expect(game(page).locator('.tidy__box')).toHaveCount(4)
  await expect(game(page)).toHaveAttribute('data-reven', 'here', { timeout: 15_000 })
  const r = await centre(game(page).locator('.tidy__reven'))
  await page.touchscreen.tap(r.x, r.y)
  await expect(game(page)).toHaveAttribute('data-reven', 'away')
  expect((page as unknown as { __errors: string[] }).__errors).toEqual([])
})
