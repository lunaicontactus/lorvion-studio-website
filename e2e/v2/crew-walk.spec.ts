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

/**
 * 12-11: getting by somebody. A walker that met somebody standing on its line walked into their back
 * and shuffled there (the push apart shoved the two along the boards) until it gave its errand up —
 * about nine times in a minute and a half — and two could stand in each other for seconds. Now it goes
 * round, a lane in front or behind; with no room for that, the one standing steps aside and comes
 * back. Over a long watch of the whole room nobody is ever inside anybody for half a second.
 */
test('the whole room: nobody walks through, or stands in, anybody', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the whole room, on a big screen')
  test.setTimeout(120_000)
  await page.route('**/rest/v1/rpc/visit_hit', (r) => r.abort())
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
  const r = await page.evaluate(() => new Promise<{ n: number; worst: string; worstS: number }>((done) => {
    // A body width at the 2.0 room's scale (crowd.ts: personal space, 0.8 × crew height 170). Inside
    // each other: closer than half that along the boards and less than 0.4 of it in depth — one plainly
    // in front of the other (a passing lane) is not inside.
    const P = 136
    const since = new Map<string, number>()
    let worst = ''
    let worstS = 0
    let n = 0
    const t0 = performance.now()
    const iv = setInterval(() => {
      const t = (performance.now() - t0) / 1000
      const c = [...document.querySelectorAll<HTMLElement>('[data-npc]')]
        .filter((e) => e.dataset['state'] !== 'AWAY')
        .map((e) => {
          const m = /translate3d\(([-\d.]+)px, ([-\d.]+)px/.exec(e.style.transform) ?? []
          return { id: e.dataset['npc']!, x: Number(m[1]), y: Number(m[2]), st: e.dataset['state'] }
        })
        .filter((m) => Number.isFinite(m.x) && Number.isFinite(m.y))
      n = c.length
      const now = new Set<string>()
      for (let i = 0; i < c.length; i++) {
        for (let j = i + 1; j < c.length; j++) {
          const a = c[i]!
          const b = c[j]!
          if (Math.abs(a.x - b.x) >= P * 0.45 || Math.abs(a.y - b.y) >= P * 0.4) continue
          const k = `${a.id}+${b.id}`
          now.add(k)
          if (!since.has(k)) since.set(k, t)
          const s = t - since.get(k)!
          if (s > worstS) {
            worstS = s
            worst = `${k} ${a.st}/${b.st} at ${Math.round(a.x)},${Math.round(a.y)} ${Math.round(b.x)},${Math.round(b.y)} from ${since.get(k)!.toFixed(1)} s`
          }
        }
      }
      for (const k of [...since.keys()]) if (!now.has(k)) since.delete(k)
      if (t > 45) {
        clearInterval(iv)
        done({ n, worst, worstS })
      }
    }, 100)
  }))
  console.log(`crew in the room: ${r.n}; longest inside each other: ${r.worstS.toFixed(1)} s ${r.worst}`)
  expect(r.n, 'the crew is in the room').toBeGreaterThanOrEqual(2)
  expect(r.worstS, r.worst).toBeLessThan(0.5)
})
