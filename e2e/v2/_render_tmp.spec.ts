// TEMPORARY (12-06): CI experiment, deleted after — how long each frame's main-thread turn is during
// a rhythm round on the iPhone, as the page is, and with the crew behind the (opaque) game removed.
import { test, expect } from '@playwright/test'

test('rhythm round frame turns: as is, then without the crew behind the game', async ({ page, isMobile, browserName }) => {
  test.skip(browserName !== 'webkit' || !isMobile, 'the iPhone')
  test.setTimeout(120_000)
  await page.goto('/?play=rhythm&rhythmseed=7#garage', { waitUntil: 'load' })
  await expect(page.locator('[data-game-start]')).toBeVisible({ timeout: 30_000 })
  await page.waitForTimeout(800)
  await page.locator('[data-game-start]').click()
  await expect(page.locator('.game-layer')).toHaveAttribute('data-state', 'PLAYING', { timeout: 20_000 })
  const measure = (): Promise<string> => page.evaluate(() => new Promise<string>((done) => {
    const turns: number[] = []
    let held = 0
    let last = performance.now()
    let stop = false
    const beat = (): void => { const now = performance.now(); if (now - last > 25) held += now - last; last = now; if (!stop) setTimeout(beat, 10) }
    setTimeout(beat, 10)
    const ch = new MessageChannel()
    let a = 0
    ch.port1.onmessage = () => turns.push(performance.now() - a)
    const f = (): void => { a = performance.now(); ch.port2.postMessage(0); if (!stop) requestAnimationFrame(f) }
    requestAnimationFrame(f)
    setTimeout(() => {
      stop = true
      const s = [...turns].sort((x, y) => x - y)
      done(`frames ${turns.length} in 5 s, turn median ${s[s.length >> 1]?.toFixed(1)} ms p95 ${s[Math.floor(s.length * 0.95)]?.toFixed(1)} ms, main thread held >25 ms for ${(held / 1000).toFixed(2)} s`)
    }, 5000)
  }))
  const asIs = await measure()
  const removed = await page.evaluate(() => { const xs = [...document.querySelectorAll('.npc, .e2-reven, [class*="npc"]')].filter((e) => !e.closest('.game-layer')); xs.forEach((e) => e.remove()); return xs.length })
  const without = await measure()
  console.log(`RENDER EXPERIMENT ${test.info().project.name}: as is — ${asIs} | without the ${removed} crew elements behind — ${without}`)
})
