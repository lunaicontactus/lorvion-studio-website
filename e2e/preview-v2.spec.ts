import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * EUNGARAGE 2.0 previews (?v2=on = ?entrance2=on + ?minihompy=on).
 *
 * Without the flag the site must be exactly the live one; with it, the
 * approved entrance must work as layers (REVEN walks and taps, the shutter
 * goes up, MOMO waves, we land in the minihompy garage), and every control on
 * the minihompy must do what it says. Nothing here is shown to a visitor.
 */

async function fresh(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      if (sessionStorage.getItem('v2')) return
      sessionStorage.setItem('v2', '1')
      localStorage.clear()
      localStorage.setItem('eungarage:garageHinted', 'true')
    } catch { /* private mode */ }
  })
}

async function press(page: Page, sel: string, touch: boolean): Promise<void> {
  const el = page.locator(sel).first()
  await el.scrollIntoViewIfNeeded()
  if (touch) await el.tap()
  else await el.click()
}

for (const [name, opt] of [
  ['desktop', { viewport: { width: 1440, height: 900 } }],
  ['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
] as const) {
  test.describe(name, () => {
    test.use(opt)
    const touch = name === 'phone'

    test('without the flag, nothing of 2.0 is there', async ({ page }) => {
      await fresh(page)
      await page.goto('/', { waitUntil: 'load' })
      await expect(page.locator('[data-alley-enter]')).toBeVisible()
      expect(await page.evaluate(() => [document.documentElement.dataset['entrance'], document.documentElement.dataset['minihompy']])).toEqual([undefined, undefined])
      await expect(page.locator('.e2, .e2-room, [data-mh]')).toHaveCount(0)
      expect(await page.locator('[data-alley-base]').getAttribute('src')).toContain('/alley/alley_base_desktop.webp')
    })

    test('the entrance in layers: REVEN taps, the shutter goes up, MOMO waves, the minihompy garage', async ({ page }) => {
      test.setTimeout(60_000)
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await fresh(page)
      await page.goto('/?v2=on', { waitUntil: 'networkidle' })
      // The approved picture, as layers — not one flat image.
      expect(await page.locator('[data-alley-base]').evaluate((i: HTMLImageElement) => i.currentSrc)).toMatch(/\/entrance\/base_(desktop|mobile)\.webp$/)
      expect(await page.locator('[data-alley-shutter-img]').getAttribute('src')).toBe('/assets/images/entrance/shutter.webp')
      expect(await page.locator('[data-alley-layer="sign"]').getAttribute('src')).toBe('/assets/images/entrance/sign.webp')
      await expect(page.locator('[data-e2-reven]')).toBeVisible()
      await expect(page.locator('[data-alley-enter]')).toContainText('OPEN THE GARAGE')
      await expect(page.locator('[data-alley-tagline]')).toContainText('Little Garage, Big Worlds.')
      // The 2.0 logo in the bar and on the tab.
      expect(await page.locator('.site-nav .brand-logo').getAttribute('src')).toBe('/assets/images/brand/v3/lockup.svg')
      expect(await page.locator('link[rel~="icon"]').first().getAttribute('href')).toBe('/assets/images/brand/v3/favicon.ico')
      // The mailbox is still the way to write.
      await expect(page.locator('[data-alley-mailbox]')).toHaveAttribute('href', '/contact.html')

      const before = await page.locator('[data-e2-reven]').boundingBox()
      await page.evaluate(() => {
        const seen: string[] = []
        ;(window as unknown as { __seen: string[] }).__seen = seen
        const alley = document.querySelector('[data-alley]')!
        new MutationObserver(() => {
          for (const c of ['alley--bump', 'alley--rise', 'alley--peek', 'alley--push']) if (alley.classList.contains(c) && !seen.includes(c)) seen.push(c)
        }).observe(alley, { attributes: true, attributeFilter: ['class'] })
      })
      await press(page, '[data-alley-enter]', touch)
      // REVEN walks to the shutter before the knock.
      await expect.poll(async () => (await page.locator('[data-e2-reven]').boundingBox())!.x, { timeout: 3000 }).toBeLessThan(before!.x - 20)
      await expect.poll(() => page.evaluate(() => (window as unknown as { __seen: string[] }).__seen.join(',')), { timeout: 6000 })
        .toBe('alley--bump,alley--rise,alley--peek,alley--push')
      // MOMO waves at the door (her own wave frames).
      expect(await page.locator('[data-alley-peek] img').getAttribute('src')).toMatch(/momo_wave_front_0\d\.webp$/)
      // And we are in the minihompy, the garage in its frame.
      await expect(page.locator('[data-mh]')).toBeVisible({ timeout: 10_000 })
      await page.waitForFunction(() => document.querySelectorAll('.thing').length > 0)
      const slot = await page.locator('[data-mh-slot]').boundingBox()
      const room = await page.locator('[data-garage]').boundingBox()
      expect(Math.abs(slot!.width - room!.width)).toBeLessThan(2)
      expect(errors).toEqual([])
    })

    test('the minihompy: BGM, shortcuts into the room, big view, the server-only parts honest', async ({ page }) => {
      test.setTimeout(60_000)
      await fresh(page)
      await page.goto('/?minihompy=on', { waitUntil: 'networkidle' })
      await press(page, '[data-alley-enter]', touch)
      await page.waitForFunction(() => document.querySelectorAll('.thing').length > 0 && document.querySelector('[data-mh]'))
      const now = page.locator('[data-mh-bgm-now]')
      await expect(now).toContainText('꺼짐')
      await press(page, '[data-mh-bgm="play"]', touch)
      await expect(now).not.toContainText('꺼짐')
      const first = await now.textContent()
      await press(page, '[data-mh-bgm="next"]', touch)
      await expect(now).not.toHaveText(first!)
      await press(page, '[data-mh-bgm="play"]', touch)
      await expect(now).toContainText('꺼짐')
      // The shortcuts are five plain links now (11-28): the first garage's PC and radio panels are
      // not opened from here any more, and there is no button that only says "soon".
      await expect(page.locator('[data-mh-open]')).toHaveCount(0)
      expect(await page.$$eval('.mh-quick a', (as) => as.map((a) => a.getAttribute('href')))).toEqual(['/works.html', '/arcade.html', '/stars.html', '/guestbook.html', '/radio.html'])
      // Big view fills the screen under the bar, and comes back.
      await press(page, '[data-mh-big]', touch)
      const big = await page.locator('[data-garage]').boundingBox()
      expect(big!.width).toBeGreaterThanOrEqual(opt.viewport.width - 2)
      await press(page, '[data-mh-big]', touch)
      // No server in the test build: no visitor number, the guestbook says so.
      await expect(page.locator('[data-mh-visits]')).toBeHidden()
      await expect(page.locator('[data-mh-guest]')).toContainText('준비 중')
      // Every link on it answers.
      const hrefs = await page.evaluate(() => [...new Set([...document.querySelectorAll('[data-mh] a[href]')].map((a) => a.getAttribute('href')!))].filter((h) => !h.startsWith('mailto:')))
      for (const h of hrefs) expect((await page.request.get(h.split('#')[0]!)).status(), h).toBe(200)
    })
  })
}
