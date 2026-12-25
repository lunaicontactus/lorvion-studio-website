import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

/**
 * The crew page (12-25, the user's direction): every figure whole on its card —
 * ears, horns, wings, tail, feet and what it carries — with no round frame;
 * the same height, standing on the same line, never stretched, never cut, at
 * every screen shape. The card still turns over. And the small white shape
 * that sat over four mouths is gone from the pictures.
 */
const SHAPES: readonly (readonly [string, number, number])[] = [
  ['wide', 1440, 900], ['tablet upright', 820, 1180], ['tablet on its side', 1180, 820],
  ['phone upright', 390, 844], ['phone on its side', 844, 390], ['small phone', 320, 640],
]

async function open(page: Page): Promise<void> {
  await page.route('**/rest/v1/**', (r) => r.abort())
  await page.goto('/crew.html', { waitUntil: 'load' })
  await page.evaluate(async () => {
    for (const img of document.querySelectorAll<HTMLImageElement>('.badge__pic, .crew-detail__pic')) img.loading = 'eager'
    await Promise.all([...document.querySelectorAll<HTMLImageElement>('.badge__pic, .crew-detail__pic')].map((i) => i.decode().catch(() => undefined)))
  })
}

test('each figure stands whole on its card at every screen shape', async ({ page }) => {
  for (const [name, w, h] of SHAPES) {
    await page.setViewportSize({ width: w, height: h })
    await open(page)
    const cards = await page.evaluate(() => [...document.querySelectorAll('.badge')].map((li) => {
      const img = li.querySelector<HTMLImageElement>('.badge__pic')!
      const front = li.querySelector('.badge__front')!.getBoundingClientRect()
      const name = li.querySelector('.badge__name')!.getBoundingClientRect()
      const flip = li.querySelector('.badge__flip')!.getBoundingClientRect()
      const r = img.getBoundingClientRect()
      const cs = getComputedStyle(img)
      return {
        id: li.id, w: r.width, h: r.height, natural: img.naturalWidth / img.naturalHeight,
        inside: r.left >= front.left - 0.5 && r.right <= front.right + 0.5 && r.top >= front.top - 0.5 && r.bottom <= front.bottom + 0.5,
        foot: r.bottom - front.top, clearOfName: name.top - r.bottom, top: front.top, cardH: front.height,
        radius: cs.borderTopLeftRadius, bg: cs.backgroundImage, fit: cs.objectFit,
        flipBelow: flip.top - front.bottom,
        clipped: [...(function* up(e: Element | null): Generator<Element> { for (let p = e; p && !p.classList.contains('badge__side'); p = p.parentElement) yield p })(img.parentElement)]
          .some((p) => getComputedStyle(p).overflow !== 'visible'),
      }
    }))
    expect(cards, name).toHaveLength(6)
    for (const c of cards) {
      const at = `${name} ${c.id}`
      expect(c.radius, at).toBe('0px')                       // no round frame
      expect(c.bg, at).toBe('none')
      expect(c.fit, at).toBe('contain')
      expect(c.clipped, at).toBe(false)                      // nothing between the picture and the card cuts it
      expect(c.inside, at).toBe(true)                        // the whole picture is on the card
      expect(Math.abs(c.w / c.h - c.natural), at).toBeLessThan(0.02)   // its own proportions
      expect(c.clearOfName, at).toBeGreaterThanOrEqual(0)    // the name does not sit on the feet
      expect(c.flipBelow, at).toBeGreaterThanOrEqual(0)      // nor the button on the card
    }
    // the same height, standing on the same line
    const heights = cards.map((c) => c.h)
    expect(Math.max(...heights) - Math.min(...heights), name).toBeLessThan(1)
    const feet = cards.map((c) => c.foot)
    expect(Math.max(...feet) - Math.min(...feet), name).toBeLessThan(1)
    // cards that share a row are the same height
    const rows = new Map<number, number[]>()
    for (const c of cards) rows.set(Math.round(c.top), [...(rows.get(Math.round(c.top)) ?? []), c.cardH])
    for (const [, hs] of rows) expect(Math.max(...hs) - Math.min(...hs), name).toBeLessThan(1)
    // and the page does not scroll sideways
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), name).toBeLessThanOrEqual(0)
    // the detail picture keeps its proportions too
    const detail = await page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('.crew-detail__pic')].map((i) => {
      const r = i.getBoundingClientRect(); const box = i.closest('.crew-detail')!.getBoundingClientRect()
      return { ok: Math.abs(r.width / r.height - i.naturalWidth / i.naturalHeight) < 0.02, inside: r.left >= box.left && r.right <= box.right }
    }))
    expect(detail.every((d) => d.ok && d.inside), name).toBe(true)
  }
})

test('the card still turns over, by the button and by the keyboard', async ({ page }) => {
  await open(page)
  const card = page.locator('#badge-nunu [data-badge]')
  const flip = page.locator('#badge-nunu [data-badge-flip]')
  await expect(page.locator('#badge-nunu .badge__back')).toHaveCSS('visibility', 'hidden')
  await flip.click()
  await expect(card).toHaveClass(/is-flipped/)
  await expect(flip).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#badge-nunu .badge__back')).toHaveCSS('visibility', 'visible')
  await expect(page.locator('#badge-nunu .badge__more a')).toHaveAttribute('href', '#nunu')
  await flip.focus()
  await page.keyboard.press('Enter')
  await expect(card).not.toHaveClass(/is-flipped/)
  await expect(page.locator('#badge-nunu .badge__pic')).toBeVisible()
})

/**
 * Pure white over the mouth. Before 12-25 the mouth box of each of these held
 * several hundred pixels brighter than 244 on every channel (momo 411, nunu
 * 397, ruki 812, yomi 650 on the standing frame; 1,228–2,504 on the portraits);
 * now none. The boxes are the ones the pictures were fixed with
 * (scripts/muzzle_fill.py ANCHORS, scripts/muzzle_art.json).
 */
const STANDING: Readonly<Record<string, readonly [number, number, number, number]>> = {
  momo: [204, 184, 274, 232], nunu: [230, 186, 304, 234], ruki: [182, 194, 258, 254], yomi: [192, 182, 268, 234],
}

test('no white patch over the mouth — the standing frames and the portraits', async ({ page }) => {
  await open(page)
  const art = JSON.parse(readFileSync('scripts/muzzle_art.json', 'utf8')) as Record<string, { box: [number, number, number, number] }[]>
  const jobs: { src: string; box: readonly number[] }[] = []
  for (const [id, box] of Object.entries(STANDING)) {
    jobs.push({ src: `/assets/images/crew-mochi/${id}/idle/front/${id}_idle_front_01.webp`, box })
    for (const c of art[`crew-mochi/${id}/${id}_portrait.webp`] ?? []) jobs.push({ src: `/assets/images/crew-mochi/${id}/${id}_portrait.webp`, box: c.box })
  }
  expect(jobs.length).toBe(8)
  const counts = await page.evaluate(async (list) => {
    const out: { src: string; white: number; seen: number }[] = []
    for (const { src, box } of list) {
      const img = new Image()
      img.src = src
      await img.decode()
      const [x0, y0, x1, y1] = box as [number, number, number, number]
      const canvas = document.createElement('canvas')
      canvas.width = x1 - x0
      canvas.height = y1 - y0
      const g = canvas.getContext('2d')!
      g.drawImage(img, -x0, -y0)
      const d = g.getImageData(0, 0, canvas.width, canvas.height).data
      let white = 0
      let seen = 0
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3]! <= 200) continue
        seen++
        if (Math.min(d[i]!, d[i + 1]!, d[i + 2]!) > 244) white++
      }
      out.push({ src, white, seen })
    }
    return out
  }, jobs)
  for (const c of counts) {
    expect(c.seen, c.src).toBeGreaterThan(1000)   // the box is on the face, not on nothing
    expect(c.white, c.src).toBeLessThan(12)
  }
})
