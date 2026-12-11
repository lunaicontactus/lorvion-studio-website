import { test, expect } from '@playwright/test'

/**
 * ADMIN on the first screen (12-11). The home page is the full-screen garage door and has no
 * footer, so the footer's ADMIN link never showed there — the page the admin opens most.
 *
 * Here: at phone, tablet and desktop sizes the small lock "ADMIN" pill sits inside the window,
 * is the thing a tap at its centre reaches, is 44 px tall, does not touch the door's button,
 * the "straight to the games" link or the top bar, adds no sideways scroll, and opens /admin.html.
 */

const SIZES: [string, number, number][] = [
  ['320', 320, 640], ['390', 390, 844], ['phone on its side', 844, 390],
  ['768', 768, 1024], ['1440', 1440, 900], ['short window', 1100, 520],
]

for (const [name, width, height] of SIZES) {
  test(`home ADMIN pill at ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    const admin = page.locator('.home-admin')
    await expect(admin).toBeVisible()
    await expect(admin).toHaveAttribute('href', '/admin.html')
    const r = await admin.evaluate((a) => {
      const q = a.getBoundingClientRect()
      const hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)
      const clash = ['.alley__enter', '.alley__direct', '.site-nav']
        .map((s) => document.querySelector(s)?.getBoundingClientRect())
        .filter((o): o is DOMRect => !!o && o.width > 0)
        .some((o) => !(o.right <= q.left || o.left >= q.right || o.bottom <= q.top || o.top >= q.bottom))
      return {
        inside: q.left >= 0 && q.top >= 0 && q.right <= innerWidth && q.bottom <= innerHeight,
        reached: hit === a || a.contains(hit),
        clash, h: q.height,
        sideways: document.documentElement.scrollWidth - innerWidth,
      }
    })
    expect(r).toEqual({ inside: true, reached: true, clash: false, h: 44, sideways: 0 })
  })
}

test('home ADMIN pill opens the admin page', async ({ page }) => {
  await page.goto('/')
  await page.locator('.home-admin').click()
  await expect(page).toHaveURL(/\/admin\.html$/)
})
