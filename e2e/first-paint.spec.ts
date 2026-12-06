import { test, expect } from '@playwright/test'

/**
 * One door.
 *
 * The site used to open with a curtain of its own — a slatted door and the
 * studio symbol — that rolled up by itself and handed over to the entrance,
 * whose shutter then rolled up again on ENTER. Two doors, one of them opening
 * without being asked. The first screen is now the entrance itself, and the
 * only door that moves is the one the visitor opens.
 */

const LEGACY = '#intro, .intro__curtain, .intro__skip, #introSkip, .intro__art'
const OLD_DOOR_ART = /brand\/eungarage_planet_garage_symbol/

for (const vp of [
  { name: 'desktop', width: 1440, height: 900, touch: false },
  { name: 'wide', width: 1920, height: 1080, touch: false },
  { name: 'tablet', width: 768, height: 1024, touch: true },
  { name: 'phone', width: 390, height: 844, touch: true },
  { name: 'phone-large', width: 430, height: 932, touch: true },
]) {
  test.describe(vp.name, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      hasTouch: vp.touch,
      isMobile: vp.touch,
    })

    test('the entrance is the first thing on screen, and it is the only door', async ({
      page,
    }) => {
      const requests: string[] = []
      const problems: string[] = []
      page.on('request', (r) => requests.push(r.url()))
      page.on('console', (m) => {
        if (m.type() === 'error') problems.push(`console: ${m.text()}`)
      })
      page.on('response', (r) => {
        if (r.status() >= 400) problems.push(`HTTP ${r.status()} ${r.url()}`)
      })
      // A visitor who has never been here, in a tab that remembers nothing.
      await page.addInitScript(() => {
        try {
          sessionStorage.clear()
          localStorage.clear()
        } catch {
          /* private mode */
        }
      })

      await page.goto('/', { waitUntil: 'load' })

      // No legacy curtain, in any form: not hidden, not transparent — absent.
      await expect(page.locator(LEGACY)).toHaveCount(0)

      // Whatever is under the middle of the screen belongs to the entrance.
      // A curtain over it would be the thing the pointer finds instead.
      const onTop = await page.evaluate(() => {
        const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2)
        return { inAlley: !!el?.closest('[data-alley]'), tag: el?.tagName ?? 'none' }
      })
      expect(onTop.inAlley, `topmost element was ${onTop.tag}`).toBe(true)

      // And the entrance art is really there, at a real size. Read once the scene has sized it:
      // the alley's script (`import('@/app/world')`) is loaded on its own and does not hold the
      // page's load event, so on a busy machine it can size the plate a moment after `load`
      // (12-06: delayed 150 ms, the width at `load` was 0 four times in four; the plate is
      // transparent until it is dressed, so a visitor never sees it unsized). Same bar as before.
      await expect
        .poll(() => page.locator('[data-alley-plate]').evaluate((el) => el.getBoundingClientRect().width))
        .toBeGreaterThan(vp.width * 0.9)
      await expect(page.locator('[data-alley-base]')).toBeVisible()
      await expect(page.locator('[data-alley-enter]')).toBeVisible()

      // The room waits behind the shutter.
      await expect(page.locator('[data-garage]')).toBeHidden()

      // Nothing fetched the old door.
      expect(requests.filter((u) => OLD_DOOR_ART.test(u))).toEqual([])

      // The visitor opens the door. The slats move — that is the shutter.
      const restingSlats = await page
        .locator('.alley__slats')
        .evaluate((el) => getComputedStyle(el).transform)
      await page.locator('[data-alley-enter]').click()
      await expect(page.locator('[data-alley]')).toHaveClass(/alley--rise/, { timeout: 2000 })
      const liftedSlats = await page
        .locator('.alley__slats')
        .evaluate((el) => getComputedStyle(el).transform)
      expect(liftedSlats).not.toBe(restingSlats)

      // …and it leads inside.
      await expect(page.locator('[data-garage]')).toBeVisible({ timeout: 6000 })
      await page.waitForFunction(() => document.querySelectorAll('.thing').length > 0)

      // ENTER ran once. Pressing it again does not start a second entrance.
      await expect(page.locator('[data-alley]')).toHaveAttribute('data-phase', 'inside')
      await page.locator('[data-alley-enter]').click({ force: true }).catch(() => undefined)
      await page.waitForTimeout(400)
      await expect(page.locator('[data-alley]')).toHaveAttribute('data-phase', 'inside')
      await expect(page.locator('[data-garage]')).toBeVisible()
      await expect(page.locator(LEGACY)).toHaveCount(0)

      expect(problems).toEqual([])
    })
  })
}

test('a second visit in the same tab starts exactly the same way', async ({ page }) => {
  const seen: string[] = []
  page.on('request', (r) => seen.push(r.url()))
  await page.goto('/', { waitUntil: 'load' })
  await expect(page.locator(LEGACY)).toHaveCount(0)
  await page.locator('[data-alley-enter]').click()
  await expect(page.locator('[data-garage]')).toBeVisible({ timeout: 6000 })

  // Reload: the curtain used to play only for a tab that had not seen it, so
  // the first visit and the second looked like different sites.
  await page.reload({ waitUntil: 'load' })
  await expect(page.locator(LEGACY)).toHaveCount(0)
  await expect(page.locator('[data-alley-base]')).toBeVisible()
  await expect(page.locator('[data-garage]')).toBeHidden()
  expect(seen.filter((u) => OLD_DOOR_ART.test(u))).toEqual([])

  // Nothing is left remembering an opening.
  const keys = await page.evaluate(() => {
    const out: string[] = []
    for (let i = 0; i < sessionStorage.length; i++) out.push(sessionStorage.key(i) ?? '')
    for (let i = 0; i < localStorage.length; i++) out.push(localStorage.key(i) ?? '')
    return out
  })
  expect(keys.filter((k) => /intro|opening|skip|splash/i.test(k))).toEqual([])
})

test('a visitor who asked for less motion gets the entrance, not a blank page', async ({
  browser,
}) => {
  const context = await browser.newContext({
    reducedMotion: 'reduce',
    viewport: { width: 1440, height: 900 },
  })
  const page = await context.newPage()
  await page.goto('/', { waitUntil: 'load' })
  await expect(page.locator(LEGACY)).toHaveCount(0)
  await expect(page.locator('[data-alley-base]')).toBeVisible()
  await expect(page.locator('[data-alley-enter]')).toBeVisible()
  await page.locator('[data-alley-enter]').click()
  await expect(page.locator('[data-garage]')).toBeVisible({ timeout: 4000 })
  await context.close()
})

test('a deep link still lands on the entrance and opens its thing after ENTER', async ({
  page,
}) => {
  await page.goto('/#pc', { waitUntil: 'load' })
  await expect(page.locator(LEGACY)).toHaveCount(0)
  await expect(page.locator('[data-alley-base]')).toBeVisible()
  await page.locator('[data-alley-enter]').click()
  await expect(page.locator('[data-crt]')).toBeVisible({ timeout: 8000 })
  await expect(page.locator('[data-game]')).toHaveCount(5, { timeout: 8000 })
})

test('the door is never shown open before the shutter arrives', async ({ page }) => {
  // The base plate has the doorway painted open; the shutter is a separate
  // image on top of it. Held back, the entrance used to paint the open
  // doorway first and drop the shutter in afterwards — a door that shuts
  // itself while you look at it.
  await page.route('**/alley_shutter.webp', async (route) => {
    await new Promise((r) => setTimeout(r, 900))
    await route.continue()
  })
  await page.goto('/', { waitUntil: 'commit' })

  // Read against the page's own clock. The entrance shows whatever arrived
  // once its deadline passes (1.6s after the script runs, src/scenes/alley.ts)
  // so a slow image never leaves it blank; on a slow runner the 900ms hold
  // can outlast that, and a reading after it is the fallback, not the bug.
  // The clock starts at navigation, before the script, so anything read
  // before 1600 is before the deadline too.
  const readings: { r: string; at: number }[] = []
  for (let i = 0; i < 14; i++) {
    await page.waitForTimeout(90)
    const r = await page.evaluate(() => {
      const plate = document.querySelector('[data-alley-plate]')
      const shutter = document.querySelector<HTMLImageElement>('[data-alley-shutter-img]')
      if (!plate || !shutter) return { r: 'not built', at: performance.now() }
      return { r: `${Number(getComputedStyle(plate).opacity) > 0.02 ? 'shown' : 'held'}:${
        shutter.complete ? 'shutter' : 'no-shutter'
      }`, at: performance.now() }
    })
    readings.push(r)
  }
  const early = readings.filter((x) => x.at < 1600)
  expect(early.length, 'too few looks before the deadline to say anything').toBeGreaterThanOrEqual(3)
  // Never shown while the shutter is still missing.
  expect(early.filter((x) => x.r === 'shown:no-shutter').map((x) => `${x.r}@${Math.round(x.at)}ms`)).toEqual([])
  // And it does appear.
  await expect(page.locator('[data-alley]')).toHaveClass(/alley--dressed/, { timeout: 4000 })
  await expect(page.locator('[data-alley-base]')).toBeVisible()
})

test('a shutter that never arrives does not leave the entrance blank', async ({ page }) => {
  await page.route('**/alley_shutter.webp', (route) => route.abort())
  await page.goto('/', { waitUntil: 'load' })
  await expect(page.locator('[data-alley]')).toHaveClass(/alley--dressed/, { timeout: 4000 })
  await expect
    .poll(
      async () =>
        await page
          .locator('[data-alley-plate]')
          .evaluate((el) => Number(getComputedStyle(el).opacity)),
      { timeout: 3000 },
    )
    .toBe(1)
  await expect(page.locator('[data-alley-enter]')).toBeVisible()
})

test('the room is already here when the shutter goes up', async ({ page }) => {
  // The painted room is the biggest file on the site. Fetched only at ENTER,
  // it left a brown space with one dokkaebi in it for about a second.
  const asked: number[] = []
  const t0 = Date.now()
  page.on('request', (r) => {
    if (/room_(landscape|portrait)\.webp/.test(r.url())) asked.push(Date.now() - t0)
  })
  await page.goto('/', { waitUntil: 'load' })
  await expect(page.locator('[data-alley]')).toHaveClass(/alley--dressed/)
  // Asked for while the visitor is still outside, and only once.
  await expect.poll(() => asked.length, { timeout: 5000 }).toBe(1)
  await expect(page.locator('[data-garage]')).toBeHidden()
})

test('ENTER pressed before the room’s script has arrived still opens the door', async ({ page, browserName }) => {
  // 11-29: the door is on the page before its script. A keyboard user (or a
  // click on a slow line once the picture is in) pressed it in that moment and
  // nothing happened, ever. Hold the script back, press, then let it come.
  const TAB = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  let release!: () => void
  const gate = new Promise<void>((r) => { release = r })
  await page.route(/\/assets\/world-[^/]+\.js$/, async (route) => { await gate; await route.continue() })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('[data-alley]')).toHaveClass(/alley--dressed/, { timeout: 10_000 }).catch(() => undefined)
  let ok = false
  for (let i = 0; i < 30 && !ok; i++) { await page.keyboard.press(TAB); ok = await page.evaluate(() => !!document.activeElement?.matches('[data-alley-enter]')) }
  expect(ok, 'ENTER can be reached by keyboard before the script').toBe(true)
  await expect(page.locator('[data-garage]')).toBeHidden()
  await page.keyboard.press('Enter')
  release()
  await expect(page.locator('[data-garage]')).toBeVisible({ timeout: 20_000 })
})
