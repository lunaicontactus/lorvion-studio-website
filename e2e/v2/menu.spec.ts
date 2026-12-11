import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * The folded menu (12-11). On eungarage.com the open menu came out the top bar's height (100–110 px
 * at every width from 320 to 1240): the bar's backdrop-filter made the bar the frame of the
 * position:fixed panel inside it. HOME sat in the bar, GARAGE fell under it, the page showed
 * through, and a tap three quarters of the way down landed on the page behind.
 *
 * Here: at every width the menu folds at, the open menu is one opaque sheet over the whole window,
 * nothing behind it can be reached, its X stays at the top, every link is reachable, MORE opens
 * and closes its eight, and it shuts by X, Escape, a tap beside the links, a link, and widening.
 */

const CORE = ['HOME', 'GARAGE', 'GAMES', 'CREW', 'DIARY', 'GUESTBOOK', 'STARS']
const MORE = ['PHOTO', 'ARCADE', 'RADIO', 'CONTACT', 'SETTINGS', 'STUDIO', 'SUPPORT', 'PRESS']
const SIZES: [string, number, number][] = [
  ['320', 320, 640], ['360', 360, 740], ['375', 375, 667], ['390', 390, 844], ['430', 430, 932],
  ['768', 768, 1024], ['1024', 1024, 768], ['1240', 1240, 800], ['phone on its side', 844, 390], ['short window', 1100, 520],
]

const toggle = (page: Page) => page.locator('.menu-toggle')
const panel = (page: Page) => page.locator('.nav-links')

async function open(page: Page): Promise<void> {
  await toggle(page).click()
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(panel(page)).toHaveClass(/\bopen\b/)
  // The fade-in (0.35 s) is over: everything below is measured on the settled sheet.
  await expect.poll(() => panel(page).evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
}

/** The sheet, measured: its box against the window, its colour, and who is on top across the window. */
async function sheet(page: Page) {
  return page.evaluate(() => {
    const links = document.querySelector<HTMLElement>('.nav-links')!
    const x = document.querySelector<HTMLElement>('.menu-toggle')!
    const r = links.getBoundingClientRect()
    const bg = getComputedStyle(links).backgroundColor
    const alpha = /rgba\([^)]*,\s*([\d.]+)\)/.exec(bg)?.[1] ?? '1'
    const leaks: string[] = []
    for (let i = 1; i <= 7; i++) {
      for (let j = 1; j <= 7; j++) {
        const px = (innerWidth * i) / 8
        const py = (innerHeight * j) / 8
        const top = document.elementFromPoint(px, py)
        if (!top || links.contains(top) || x.contains(top)) continue
        leaks.push(`${Math.round(px)},${Math.round(py)} ${top.tagName.toLowerCase()}.${String(top.className).split(' ')[0]}`)
      }
    }
    const xr = x.getBoundingClientRect()
    return { box: [r.left, r.top, r.width, r.height].map(Math.round), vw: innerWidth, vh: innerHeight, alpha: Number(alpha), leaks, x: [xr.left, xr.top, xr.right, xr.bottom].map(Math.round), wide: document.documentElement.scrollWidth }
  })
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try { localStorage.setItem('eungarage:garageHinted', 'true') } catch { /* private mode */ }
  })
})

test('at every width it folds at, the open menu is one opaque sheet over the whole window, and nothing behind it can be touched', async ({ page, isMobile }) => {
  test.setTimeout(240_000)
  await page.goto('/diary.html', { waitUntil: 'load' })
  const sizes = isMobile ? SIZES.filter(([, w]) => w <= 932) : SIZES
  for (const [name, w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h })
    await page.reload({ waitUntil: 'load' })
    await expect(toggle(page), `${name}: the menu button`).toBeVisible()
    await open(page)
    const s = await sheet(page)
    expect(s.wide, `${name}: the page is no wider than the window`).toBeLessThanOrEqual(s.vw)
    expect(s.box, `${name}: the sheet is the whole window`).toEqual([0, 0, s.vw, s.vh])
    expect(s.alpha, `${name}: the sheet is opaque`).toBe(1)
    expect(s.leaks, `${name}: nothing behind the sheet is on top anywhere`).toEqual([])
    // The X: at the top, inside the window, on top of the sheet.
    expect(s.x[1], `${name}: X at the top`).toBeGreaterThanOrEqual(0)
    expect(s.x[3], `${name}: X at the top`).toBeLessThanOrEqual(90)
    expect(s.x[2], `${name}: X inside the window`).toBeLessThanOrEqual(s.vw)
    // The links: in a column, in order, each one reachable (the sheet scrolls when the window is short).
    const ys: number[] = []
    for (const label of [...CORE, 'MORE']) {
      const a = panel(page).locator(':scope > a, :scope > .nav-more > .nav-more__btn').filter({ hasText: new RegExp(`^\\s*${label}`, 'i') }).first()
      await a.scrollIntoViewIfNeeded()
      await expect(a, `${name}: ${label}`).toBeVisible()
      ys.push(await panel(page).evaluate((el, l) => {
        const t = [...el.querySelectorAll<HTMLElement>(':scope > a, :scope > .nav-more > .nav-more__btn')].find((n) => new RegExp(`^\\s*${l}`, 'i').test(n.textContent ?? ''))!
        return Math.round(t.getBoundingClientRect().top + el.scrollTop)
      }, label))
    }
    expect(ys, `${name}: one under another`).toEqual([...ys].sort((a, b) => a - b))
    expect(new Set(ys).size, `${name}: each on its own line`).toBe(ys.length)
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow), `${name}: the page behind does not scroll`).toBe('hidden')
    await toggle(page).click()
    await expect(panel(page)).not.toHaveClass(/\bopen\b/)
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow), `${name}: and scrolls again`).not.toBe('hidden')
  }
})

test('MORE opens its eight and closes; a link goes there; X, Escape, a tap beside the links and widening all close it', async ({ page, isMobile, browserName }) => {
  test.setTimeout(150_000)
  await page.setViewportSize(isMobile ? page.viewportSize()! : { width: 390, height: 844 })
  await page.goto('/diary.html', { waitUntil: 'load' })

  // MORE: shut at first, then its eight under it, then shut again.
  await open(page)
  const btn = panel(page).locator('.nav-more__btn')
  const sub = panel(page).locator('.nav-more__menu')
  await expect(btn).toBeVisible()
  await expect(sub).toBeHidden()
  await btn.click()
  await expect(btn).toHaveAttribute('aria-expanded', 'true')
  const labels = (await sub.locator('a').allTextContents()).map((t) => t.trim().toUpperCase())
  expect(labels).toEqual(MORE)
  for (const a of await sub.locator('a').all()) {
    await a.scrollIntoViewIfNeeded()
    await expect(a).toBeVisible()
    const r = (await a.boundingBox())!
    expect(r.height, 'a fingertip tall').toBeGreaterThanOrEqual(44)
  }
  await btn.click()
  await expect(sub).toBeHidden()

  // Escape.
  await page.keyboard.press('Escape')
  await expect(panel(page)).not.toHaveClass(/\bopen\b/)
  await expect(toggle(page)).toBeFocused()

  // A tap on the sheet beside the links.
  await open(page)
  const vp = page.viewportSize()!
  await page.mouse.click(14, vp.height - 14)
  await expect(panel(page)).not.toHaveClass(/\bopen\b/)

  // Tab goes round the menu and its X, never into the page behind.
  await open(page)
  for (let i = 0; i < 24; i++) {
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => {
      const a = document.activeElement
      return !!a && (!!a.closest('.nav-links') || !!a.closest('.menu-toggle'))
    }), `Tab ${i + 1} stays in the menu`).toBe(true)
  }
  // MORE shuts again with the menu.
  await btn.click()
  await expect(sub).toBeVisible()
  await toggle(page).click()
  await open(page)
  await expect(sub).toBeHidden()

  // A link in MORE goes to its page, and the menu there starts shut.
  await btn.click()
  await sub.locator('a', { hasText: /^\s*photo/i }).click()
  await expect(page).toHaveURL(/\/photo\.html$/)
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
  // A core link too.
  await open(page)
  await panel(page).locator(':scope > a', { hasText: /^\s*crew/i }).click()
  await expect(page).toHaveURL(/\/crew\.html$/)

  // English: the same menu, its button named in English.
  await page.locator('[data-lang-toggle]').click()
  await expect(toggle(page)).toHaveAttribute('aria-label', /menu/i)
  await open(page)
  await expect(toggle(page)).toHaveAttribute('aria-label', 'Close menu')
  expect((await sheet(page)).leaks).toEqual([])
  await page.keyboard.press('Escape')

  // Widened past the fold with the menu open: the wide bar, and the page scrolls again.
  if (!isMobile || browserName === 'chromium') {
    await open(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(toggle(page)).toBeHidden()
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).overflow)).not.toBe('hidden')
    await expect(panel(page).locator(':scope > a', { hasText: /^\s*diary/i })).toBeVisible()
  }
})
