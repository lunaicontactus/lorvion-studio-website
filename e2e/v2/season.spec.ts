import { test, expect, type Page } from '@playwright/test'

/**
 * The 2027 new-year dressing (12-26): snow and lights outside the garage, the
 * red sheep doll, the crew in small hats, a place to leave a wish — and none
 * of it in the way of anything. Asked for by address (`?season=newyear`,
 * `?season=off`) so these read the same on any day of the year.
 */
async function quiet(page: Page): Promise<void> {
  await page.route('**/rest/v1/**', (r) => r.abort())
  await page.addInitScript(() => { try { localStorage.setItem('eungarage:garageHinted', 'true') } catch { /* private mode */ } })
}

test('outside the garage: lights, snow that falls, the sheep — and the way in still works', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await quiet(page)
  await page.goto('/?season=newyear', { waitUntil: 'load' })
  await expect(page.locator('html')).toHaveAttribute('data-season', 'newyear')
  await expect(page.locator('.site-nav .ny-lights svg .ny-bulb').first()).toBeAttached()
  expect(await page.locator('.ny-bulb').count()).toBeGreaterThanOrEqual(5)
  await expect(page.locator('[data-alley] .ny-sheep svg')).toBeVisible()

  // snow is drawn, and it moves
  const sample = (): Promise<number[]> => page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>('.ny-snow')!
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
    const lit: number[] = []
    for (let i = 3; i < d.length; i += 4 * 97) if (d[i]! > 40) lit.push(i)
    return lit
  })
  await expect.poll(async () => (await sample()).length, { timeout: 15_000 }).toBeGreaterThan(0)
  const first = (await sample()).join()
  await expect.poll(async () => (await sample()).join(), { timeout: 15_000 }).not.toBe(first)

  // nothing of it takes a press, and nothing sits on the words or the button
  const facts = await page.evaluate(() => {
    const box = (s: string): DOMRect => document.querySelector(s)!.getBoundingClientRect()
    const hit = (r: DOMRect): boolean => !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.ny-out, .ny-lights')
    const over = (a: DOMRect, b: DOMRect): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
    const sheep = box('.ny-sheep')
    const sign = document.querySelector('.ny-sign')
    const signBox = sign && getComputedStyle(sign).display !== 'none' ? sign.getBoundingClientRect() : null
    const ui = ['[data-alley-enter]', '[data-alley-tagline]', '[data-alley-direct]'].filter((s) => document.querySelector(s)).map(box).filter((r) => r.width > 0)
    return {
      sheepTakesPress: hit(sheep), lightsTakePress: hit(box('.ny-lights')),
      sheepOnUi: ui.some((r) => over(r, sheep)), signOnUi: !!signBox && ui.some((r) => over(r, signBox)),
      sheepInView: sheep.left >= 0 && sheep.right <= innerWidth && sheep.bottom <= innerHeight + 1,
      sideways: document.documentElement.scrollWidth - innerWidth,
    }
  })
  expect(facts).toEqual({ sheepTakesPress: false, lightsTakePress: false, sheepOnUi: false, signOnUi: false, sheepInView: true, sideways: 0 })

  await page.locator('[data-alley-enter]').click()
  await expect(page.locator('[data-mh]')).toBeVisible({ timeout: 20_000 })
  expect(errors).toEqual([])
})

test('in the garage: every one of the crew wears the hat on its head, and can still be pressed', async ({ page }) => {
  await quiet(page)
  await page.goto('/?season=newyear', { waitUntil: 'load' })
  await page.locator('[data-alley-enter]').click()
  await expect(page.locator('[data-mh]')).toBeVisible({ timeout: 20_000 })
  await page.waitForFunction(() => document.querySelectorAll('.npc').length >= 5)
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('.npc')].every((n) => n.querySelector(':scope > .ny-wear'))), { timeout: 15_000 }).toBe(true)
  // sampled over a few seconds of walking, sitting and working
  const worst = await page.evaluate(() => new Promise<{ n: number; off: string[] }>((done) => {
    const off: string[] = []
    let n = 0
    const t0 = performance.now()
    const look = (): void => {
      for (const npc of document.querySelectorAll<HTMLElement>('.npc')) {
        if (npc.dataset['state'] === 'AWAY' || Number(npc.style.opacity || '1') < 0.9) continue
        const art = npc.querySelector<HTMLElement>(':scope > .npc__art')!.getBoundingClientRect()
        const wear = npc.querySelector<HTMLElement>(':scope > .ny-wear')!
        const hat = wear.querySelector<HTMLElement>('.ny-hat')!.getBoundingClientRect()
        if (wear.hidden || !art.width || !hat.width) { off.push(`${npc.dataset['npc']} has no hat`); continue }
        n++
        const w = wear.getBoundingClientRect()
        const cx = hat.left + hat.width / 2
        // the hat's box is the picture's box, and the hat is over the upper part of the figure
        if (Math.abs(w.left - art.left) > 2 || Math.abs(w.width - art.width) > 3 || Math.abs(w.bottom - art.bottom) > 3) off.push(`${npc.dataset['npc']} box ${Math.round(w.left - art.left)} ${Math.round(w.width - art.width)}`)
        if (cx < art.left + art.width * 0.2 || cx > art.right - art.width * 0.2 || hat.bottom > art.top + art.height * 0.7 || hat.bottom < art.top) off.push(`${npc.dataset['npc']} hat at ${Math.round(cx - art.left)}/${Math.round(art.width)}, ${Math.round(hat.bottom - art.top)}/${Math.round(art.height)}`)
        if (hat.width > art.height * 0.4) off.push(`${npc.dataset['npc']} hat too big`)
      }
      if (performance.now() - t0 > 6000) done({ n, off: [...new Set(off)].slice(0, 6) })
      else setTimeout(look, 200)
    }
    look()
  }))
  expect(worst.off).toEqual([])
  expect(worst.n).toBeGreaterThan(60)
  // the hat does not take the press meant for the one wearing it
  expect(await page.evaluate(() => [...document.querySelectorAll('.ny-wear')].every((w) => getComputedStyle(w).pointerEvents === 'none'))).toBe(true)
  // the wish, in words, on the home page
  const wish = page.locator('.mh-profile .ny-wish')
  await expect(wish.locator('h3')).toHaveText(/2027/)
  await expect(wish.locator('a')).toHaveAttribute('href', '/guestbook.html')
})

test('the guestbook says what the wishes are for; other pages get the lights and nothing else', async ({ page }) => {
  await quiet(page)
  await page.goto('/guestbook.html?season=newyear', { waitUntil: 'load' })
  await expect(page.locator('.ny-book')).toContainText('2027')
  await expect(page.locator('.site-nav .ny-lights svg')).toBeAttached()
  await page.goto('/crew.html?season=newyear', { waitUntil: 'load' })
  await expect(page.locator('.site-nav .ny-lights svg')).toBeAttached()
  await expect(page.locator('.ny-out, .ny-book, .ny-wish')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

test('off: not a trace — by address, and on a day outside it', async ({ page }) => {
  await quiet(page)
  await page.goto('/?season=off', { waitUntil: 'load' })
  await page.locator('[data-alley-enter]').click()
  await expect(page.locator('[data-mh]')).toBeVisible({ timeout: 20_000 })
  await page.waitForFunction(() => document.querySelectorAll('.npc').length > 0)
  await expect(page.locator('[class^="ny-"], [class*=" ny-"]')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.dataset['season'])).toBeUndefined()

  // a spring day: the same page with no address asking for it
  await page.clock.setFixedTime(new Date('2027-03-02T12:00:00+09:00'))
  await page.goto('/crew.html', { waitUntil: 'load' })
  await expect(page.locator('.badge').first()).toBeVisible()
  await expect(page.locator('[class^="ny-"], [class*=" ny-"]')).toHaveCount(0)
  // new year's day: on, with nothing asked
  await page.clock.setFixedTime(new Date('2027-01-01T09:00:00+09:00'))
  await page.goto('/crew.html', { waitUntil: 'load' })
  await expect(page.locator('.site-nav .ny-lights svg')).toBeAttached()
})
