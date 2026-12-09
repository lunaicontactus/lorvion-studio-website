import { test, expect } from '@playwright/test'

/**
 * 12-09: the 2.0 room on a phone has the whole crew in it (six). On eungarage.com on an iPhone somebody
 * stood 30–40 s without a step in five loads of six, and once not at all in 40 s: every hello handed
 * out a fresh spell of standing about, and the walking budget (two at a time) was a lottery the same
 * one could lose for 15–25 s. Each one in the room takes its first walk well inside 40 s.
 */
test('a phone: everybody in the room sets off somewhere within 40 s', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'the phone room')
  test.setTimeout(120_000)
  await page.addInitScript(() => {
    try {
      localStorage.clear()
      localStorage.setItem('eungarage:garageHinted', 'true')
    } catch { /* private mode */ }
  })
  await page.goto('/', { waitUntil: 'load' })
  await page.locator('[data-alley-enter]').click()
  await expect(page.locator('[data-garage]')).toBeVisible({ timeout: 20_000 })
  await page.waitForFunction(() => document.querySelectorAll('[data-npc]').length > 0)
  const w = await page.evaluate(() => new Promise<{ here: string[]; walked: Record<string, number> }>((done) => {
    const here = [...document.querySelectorAll<HTMLElement>('[data-npc]')].filter((e) => e.dataset['state'] !== 'AWAY')
    const walked: Record<string, number> = {}
    const t0 = performance.now()
    const iv = setInterval(() => {
      const t = (performance.now() - t0) / 1000
      for (const e of here) if (e.dataset['state'] === 'WALK' && !(e.dataset['npc']! in walked)) walked[e.dataset['npc']!] = Math.round(t * 10) / 10
      if (Object.keys(walked).length === here.length || t > 40) {
        clearInterval(iv)
        done({ here: here.map((e) => e.dataset['npc']!), walked })
      }
    }, 100)
  }))
  console.log(`crew first walks (s): ${JSON.stringify(w.walked)}`)
  expect(w.here.length, 'the crew is in the room').toBeGreaterThanOrEqual(2)
  expect(Object.keys(w.walked).sort()).toEqual([...w.here].sort())
})
