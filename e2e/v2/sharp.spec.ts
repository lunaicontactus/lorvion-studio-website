import { test, expect, type Browser } from '@playwright/test'

/**
 * Pictures on dense screens (12-26): what the screen draws against what the
 * file holds. A picture with fewer file pixels than screen pixels is
 * stretched by the browser and looks soft. Measured on a 2x desktop and a 3x
 * phone, from the file itself (with `srcset` the tag's own natural size is
 * divided by the density, so it cannot be used).
 */
const FLOOR = 0.95
/** Originals shown at their own full size — there is no larger file of these drawings. They may not get worse. */
const OWN_SIZE: readonly [RegExp, number][] = [
  [/crew-mochi\/[a-z]+\/[a-z]+_sheet\.webp$/, 0.75],
  [/crew-art\/(group_studio|workspace)\.webp$/, 0.7],
  [/entrance\/sign\.webp$/, 0.9],
  // the loading picture fills the whole screen for a moment; the drawings are 1672x941 and 941x1672
  [/crew-art\/loading\.webp$/, 0.5],
  [/crew-art\/mobile\.webp$/, 0.6],
]
const PAGES = ['/crew.html', '/photo.html', '/press.html', '/studio.html', '/works.html', '/guestbook.html'] as const

interface Row { src: string; have: number; css: string; file: string }

async function measure(browser: Browser, opts: Parameters<Browser['newContext']>[0], baseURL: string): Promise<Row[]> {
  const ctx = await browser.newContext({ ...opts, baseURL })
  const page = await ctx.newPage()
  await page.route('**/rest/v1/**', (r) => r.abort())
  const rows: Row[] = []
  const read = async (): Promise<void> => {
    rows.push(...await page.evaluate(async () => {
      const imgs = [...document.querySelectorAll('img')]
      for (const i of imgs) i.loading = 'eager'
      await Promise.all(imgs.map((i) => i.decode().catch(() => undefined)))
      const real = new Map<string, [number, number]>()
      const out: { src: string; have: number; css: string; file: string }[] = []
      for (const i of imgs) {
        const src = i.currentSrc || i.src
        const r = i.getBoundingClientRect()
        const cs = getComputedStyle(i)
        if (!src || /\.svg(\?|$)/.test(src) || r.width < 24 || r.height < 24 || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue
        if (!real.has(src)) { const t = new Image(); t.src = src; await t.decode().catch(() => undefined); real.set(src, [t.naturalWidth, t.naturalHeight]) }
        const [w, h] = real.get(src)!
        if (!w || !h) continue
        const sx = r.width / w, sy = r.height / h
        const scale = cs.objectFit === 'contain' || cs.objectFit === 'scale-down' ? Math.min(sx, sy) : Math.max(sx, sy)
        out.push({ src: new URL(src).pathname, have: Math.round(100 / (scale * devicePixelRatio)) / 100, css: `${Math.round(r.width)}x${Math.round(r.height)}`, file: `${w}x${h}` })
      }
      return out
    }))
  }
  await page.goto('/?season=off', { waitUntil: 'load' })
  await read()
  await page.locator('[data-alley-enter]').click()
  await expect(page.locator('[data-mh]')).toBeVisible({ timeout: 20_000 })
  await page.waitForFunction(() => document.querySelectorAll('.npc').length >= 5)
  await read()
  for (const p of PAGES) {
    await page.goto(p, { waitUntil: 'load' })
    await read()
  }
  await ctx.close()
  return rows
}

const soft = (rows: Row[]): string[] => {
  const worst = new Map<string, Row>()
  for (const r of rows) if (!worst.has(r.src) || r.have < worst.get(r.src)!.have) worst.set(r.src, r)
  return [...worst.values()].filter((r) => r.have < (OWN_SIZE.find(([re]) => re.test(r.src))?.[1] ?? FLOOR))
    .map((r) => `${r.have} ${r.src} (${r.file} drawn at ${r.css})`).sort()
}

test('no picture is stretched on a 2x desktop', async ({ browser, baseURL }, info) => {
  test.skip(info.project.name !== 'chromium', 'makes its own 2x desktop screen; once is enough')
  test.setTimeout(150_000)
  const rows = await measure(browser, { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, baseURL!)
  expect(rows.length).toBeGreaterThan(80)
  expect(soft(rows)).toEqual([])
  // the album's cards took the bigger files, not the small ones
  const album = rows.filter((r) => /artwork\/.*-(card|wall)\.webp$|crew-icons\//.test(r.src)).map((r) => r.src)
  expect(album.some((s) => s.endsWith('-card.webp'))).toBe(true)
  expect(album.filter((s) => /crew-icons\/[a-z]+_sm\.webp$/.test(s))).toEqual([])
})

test('no picture is stretched on a 3x phone', async ({ browser, baseURL }, info) => {
  test.skip(info.project.name !== 'chromium' && info.project.name !== 'webkit', 'makes its own 3x phone screen')
  test.setTimeout(150_000)
  const rows = await measure(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: info.project.name === 'chromium', hasTouch: true }, baseURL!)
  expect(rows.length).toBeGreaterThan(60)
  expect(soft(rows)).toEqual([])
  const reven = rows.filter((r) => r.src.endsWith('reven_portrait.webp') && r.css.endsWith('x200'))
  expect(reven.length).toBeGreaterThan(0)
  for (const r of reven) expect(r.have).toBeGreaterThanOrEqual(1)
})
