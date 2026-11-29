import { describe, expect, it } from 'vitest'
import {
  baseScale, clampView, COVER_H, flyAt, flyDuration, fromUnit, HOME, inView, keyView, LOW, panBy, pinch, SKY, toScreen, toWorld,
  viewOn, visibleRect, zoomAt, ZOOM, type Box, type View,
} from '@/ui/starsView'
import {
  normalizeName, normalizeQuery, parseStarCode, photoName, queryText, readArrival, readDeepLink, sanitizeList, sanitizeStar,
  searchStars, shareUrl, starsOfDay, withStar, CODE_RE,
} from '@/ui/starsData'
import { demoStars } from '@/ui/starsDemo'
import { photoSize } from '@/ui/starsPhoto'
import { makeDecor } from '@/ui/starsWorld'
import { COLOURS, SHAPES } from '@/ui/starsStyles'
import type { SkyStar } from '@/systems/backend'

const DESK: Box = { w: 1000, h: 640 }
const PHONE: Box = { w: 358, h: 460 }
const close = (a: number, b: number, eps = 1e-6): boolean => Math.abs(a - b) < eps

/** Every corner of the window is sky. */
function allSky(v: View, box: Box): boolean {
  const r = visibleRect(v, box)
  return r.x >= -1e-6 && r.y >= -1e-6 && r.x + r.w <= SKY.w + 1e-6 && r.y + r.h <= SKY.h + 1e-6
}

describe('the view onto the sky', () => {
  it('covers the window with sky at zoom 1, with room to look up', () => {
    for (const box of [DESK, PHONE, { w: 1600, h: 300 }, { w: 300, h: 1600 }]) {
      const v = clampView(HOME, box)
      expect(allSky(v, box), JSON.stringify(box)).toBe(true)
      expect(visibleRect(v, box).h).toBeLessThanOrEqual(SKY.h * COVER_H + 1e-6)
    }
    expect(baseScale({ w: 0, h: 0 })).toBeGreaterThan(0)
  })

  it('maps world to screen and back', () => {
    const v = clampView({ cx: 700, cy: 380, z: 2.3 }, DESK)
    for (const [x, y] of [[0, 0], [123, 456], [DESK.w, DESK.h]] as const) {
      const w = toWorld(v, DESK, x, y)
      const s = toScreen(v, DESK, w.x, w.y)
      expect(close(s.x, x) && close(s.y, y)).toBe(true)
    }
    // The centre of the window is the view's centre.
    const c = toScreen(v, DESK, v.cx, v.cy)
    expect(close(c.x, DESK.w / 2) && close(c.y, DESK.h / 2)).toBe(true)
  })

  it('holds zoom in range and the window inside the sky', () => {
    expect(clampView({ cx: 800, cy: 400, z: 0.2 }, DESK).z).toBe(ZOOM.min)
    expect(clampView({ cx: 800, cy: 400, z: 99 }, DESK).z).toBe(ZOOM.max)
    expect(allSky(clampView({ cx: -5000, cy: 9000, z: 3 }, DESK), DESK)).toBe(true)
    expect(allSky(clampView({ cx: NaN, cy: Infinity, z: NaN }, DESK), DESK)).toBe(true)
  })

  it('pans with the finger: a drag right shows what was to the left', () => {
    const v = clampView({ cx: 800, cy: 400, z: 2 }, DESK)
    const moved = panBy(v, DESK, 100, 0)
    expect(moved.cx).toBeLessThan(v.cx)
    // The world point under the finger stays under it.
    const before = toWorld(v, DESK, 300, 300)
    const after = toScreen(moved, DESK, before.x, before.y)
    expect(close(after.x, 400) && close(after.y, 300)).toBe(true)
    // And never off the edge of the sky.
    expect(allSky(panBy(v, DESK, 1e6, -1e6), DESK)).toBe(true)
  })

  it('zooms about the pointer: the point under it stays put', () => {
    const v = clampView({ cx: 800, cy: 400, z: 1.5 }, DESK)
    const at = { x: 620, y: 260 }
    const w = toWorld(v, DESK, at.x, at.y)
    const z = zoomAt(v, DESK, 1.8, at.x, at.y)
    expect(z.z).toBeCloseTo(2.7)
    const s = toScreen(z, DESK, w.x, w.y)
    expect(close(s.x, at.x, 1e-3) && close(s.y, at.y, 1e-3)).toBe(true)
    expect(zoomAt(v, DESK, 0).z).toBe(v.z)
    expect(zoomAt(v, DESK, 1000).z).toBe(ZOOM.max)
  })

  it('pinches: spreading two fingers zooms in about their middle', () => {
    const v = clampView({ cx: 800, cy: 400, z: 1.5 }, PHONE)
    const out = pinch(v, PHONE, { x: 150, y: 200 }, { x: 210, y: 200 }, { x: 120, y: 200 }, { x: 240, y: 200 })
    expect(out.z).toBeCloseTo(3)
    const mid = toWorld(v, PHONE, 180, 200)
    const s = toScreen(out, PHONE, mid.x, mid.y)
    expect(close(s.x, 180, 1e-3)).toBe(true)
  })

  it('puts a star in the middle, close, unless the sky ends first', () => {
    const v = viewOn({ x: 0.5, y: 0.3 }, DESK)
    expect(v.z).toBe(ZOOM.focus)
    const p = fromUnit(0.5, 0.3)
    expect(close(v.cx, p.x) && close(v.cy, p.y)).toBe(true)
    // In a corner: as near the middle as the sky allows, and on screen.
    const corner = viewOn({ x: 0.01, y: 0.02 }, DESK)
    const c = fromUnit(0.01, 0.02)
    expect(inView(corner, DESK, c.x, c.y)).toBe(true)
    expect(allSky(corner, DESK)).toBe(true)
  })

  it('flies from one view to another: starts, ends, and backs out on a long flight', () => {
    const a = clampView({ cx: 300, cy: 200, z: 3 }, DESK)
    const b = clampView({ cx: 1300, cy: 500, z: 3 }, DESK)
    expect(flyAt(a, b, 0, DESK)).toEqual(a)
    expect(flyAt(a, b, 1, DESK)).toEqual(b)
    const mid = flyAt(a, b, 0.5, DESK)
    expect(mid.z).toBeLessThan(3)
    expect(mid.cx).toBeGreaterThan(a.cx)
    expect(mid.cx).toBeLessThan(b.cx)
    for (let t = 0; t <= 1; t += 0.1) expect(allSky(flyAt(a, b, t, DESK), DESK)).toBe(true)
    // A short hop does not back out.
    const hop = clampView({ cx: 320, cy: 210, z: 3 }, DESK)
    expect(flyAt(a, hop, 0.5, DESK).z).toBeGreaterThan(2.9)
    const ms = flyDuration(a, b, DESK)
    expect(ms).toBeGreaterThan(flyDuration(a, hop, DESK))
    expect(ms).toBeLessThanOrEqual(1500)
  })

  it('answers the keyboard', () => {
    const v = clampView({ cx: 800, cy: 400, z: 2 }, DESK)
    expect(keyView(v, DESK, 'ArrowLeft')!.cx).toBeLessThan(v.cx)
    expect(keyView(v, DESK, 'ArrowRight')!.cx).toBeGreaterThan(v.cx)
    expect(keyView(v, DESK, 'ArrowUp')!.cy).toBeLessThan(v.cy)
    expect(keyView(v, DESK, '+')!.z).toBeGreaterThan(v.z)
    expect(keyView(v, DESK, '-')!.z).toBeLessThan(v.z)
    expect(keyView(v, DESK, '0')).toEqual(clampView(HOME, DESK))
    expect(keyView(v, DESK, 'a')).toBeNull()
    expect(Math.abs(keyView(v, DESK, 'ArrowLeft', true)!.cx - v.cx)).toBeGreaterThan(Math.abs(keyView(v, DESK, 'ArrowLeft')!.cx - v.cx))
  })

  it('opens low (the roofs) and looks up to the sky', () => {
    const low = clampView(LOW, DESK)
    const home = clampView(HOME, DESK)
    expect(low.cy).toBeGreaterThan(home.cy + 50)
  })
})

describe('star codes, search and links', () => {
  it('reads a code however it is typed, and only a real one', () => {
    expect(parseStarCode('STAR-ABC234')).toBe('STAR-ABC234')
    expect(parseStarCode('star-abc234')).toBe('STAR-ABC234')
    expect(parseStarCode(' Star_ABC 234 ')).toBe('STAR-ABC234')
    expect(parseStarCode('abc234')).toBe('STAR-ABC234')
    expect(parseStarCode('ＳＴＡＲ－ＡＢＣ２３４')).toBe('STAR-ABC234')
    // I, O, 0 and 1 are never in a code; nor is anything too short or long.
    for (const bad of ['STAR-ABC10O', 'STAR-ABCI23', 'STAR-ABC23', 'STAR-ABC2345', '', null, undefined, 'STAR-', '별']) expect(parseStarCode(bad)).toBeNull()
    expect(CODE_RE.test('STAR-TESTAB')).toBe(true)
  })

  it('normalises a query like the server: no wildcards, at most 24, codes as codes', () => {
    expect(normalizeQuery('   ')).toEqual({ kind: 'empty' })
    expect(normalizeQuery('%_\\')).toEqual({ kind: 'empty' })
    expect(normalizeQuery('star abc234')).toEqual({ kind: 'code', code: 'STAR-ABC234' })
    expect(normalizeQuery('  모모의   별 ')).toEqual({ kind: 'name', text: '모모의 별' })
    expect(normalizeQuery('a%b_c')).toEqual({ kind: 'name', text: 'abc' })
    const long = normalizeQuery('가'.repeat(40))
    expect(long.kind === 'name' && long.text.length).toBe(24)
    expect(queryText(normalizeQuery('star-abc234'))).toBe('STAR-ABC234')
    expect(normalizeName('ＡＢ  c')).toBe('ab c')
  })

  it('searches by the start of a name (any case) or the exact code', () => {
    const stars = demoStars(new Date('2026-11-20T12:00:00Z'))
    expect(searchStars(stars, '테스트 별 0').length).toBe(9)
    expect(searchStars(stars, '테스트 별 1').map((s) => s.name)).toEqual(['테스트 별 10', '테스트 별 11', '테스트 별 12', '테스트 별 13', '테스트 별 14', '테스트 별 15', '테스트 별 16'])
    expect(searchStars(stars, 'star-testab').map((s) => s.code)).toEqual(['STAR-TESTAB'])
    expect(searchStars(stars, 'testcd').map((s) => s.code)).toEqual(['STAR-TESTCD'])
    expect(searchStars(stars, '별')).toEqual([])
    expect(searchStars(stars, '%')).toEqual([])
    expect(searchStars(stars, '테스트', 5)).toHaveLength(5)
  })

  it('opens the star a link asks for', () => {
    expect(readDeepLink('?star=STAR-ABC234')).toBe('STAR-ABC234')
    expect(readDeepLink('?star=star-abc234&lang=en')).toBe('STAR-ABC234')
    expect(readDeepLink('?star=nonsense')).toBeNull()
    expect(readDeepLink('', '#STAR-ABC234')).toBe('STAR-ABC234')
    expect(readDeepLink('', '#archive')).toBeNull()
    expect(readDeepLink('', '#%E0%A4%A')).toBeNull()
    expect(readDeepLink('')).toBeNull()
    expect(readArrival('?from=telescope')).toBe('telescope')
    expect(readArrival('?from=archive&star=STAR-ABC234')).toBe('archive')
    expect(readArrival('?from=elsewhere')).toBe('menu')
  })

  it('shares and keeps the address tidy', () => {
    expect(shareUrl('https://eungarage.com/', 'STAR-ABC234')).toBe('https://eungarage.com/stars.html?star=STAR-ABC234')
    expect(withStar('http://x.test/stars.html?stardemo=1&from=telescope', 'STAR-ABC234')).toBe('/stars.html?stardemo=1&star=STAR-ABC234')
    expect(withStar('http://x.test/stars.html?star=STAR-ABC234&lang=en', null)).toBe('/stars.html?lang=en')
    expect(withStar('http://x.test/stars.html#STAR-ABC234', 'STAR-DEF567')).toBe('/stars.html?star=STAR-DEF567')
  })
})

describe('what the server sends', () => {
  const good = { code: 'star-abc234', kind: 'supporter', name: ' 별 ', message: '', color: 'pink', grade: 2, x: 0.4, y: 0.2, created_at: '2026-11-20T01:00:00Z' }

  it('keeps a good row and holds a bad one to what can be shown', () => {
    expect(sanitizeStar(good)).toEqual({ ...good, code: 'STAR-ABC234', name: '별', message: null })
    expect(sanitizeStar({ ...good, x: 7, y: -2 })).toMatchObject({ x: 1, y: 0 })
    expect(sanitizeStar({ ...good, color: 'black', grade: 9, kind: 'admin' })).toMatchObject({ color: 'gold', grade: 1, kind: 'supporter' })
    expect(sanitizeStar({ ...good, name: 'x'.repeat(40) })!.name).toHaveLength(24)
    expect(sanitizeStar({ ...good, created_at: 'never' })!.created_at).toBe(new Date(0).toISOString())
    for (const bad of [null, 3, 'star', { ...good, code: 'NOPE' }, { ...good, name: '  ' }, { ...good, x: 'a' }]) expect(sanitizeStar(bad)).toBeNull()
  })

  it('takes each code once and ignores what is not a list', () => {
    expect(sanitizeList([good, good, { ...good, code: 'STAR-DEF567' }, null])).toHaveLength(2)
    expect(sanitizeList({ rows: [good] })).toEqual([])
  })

  it('finds today’s stars, or the recent ones on a quiet day', () => {
    const now = new Date(2026, 10, 20, 15, 0, 0)
    const mk = (code: string, at: Date): SkyStar => ({ ...sanitizeStar({ ...good, code })!, created_at: at.toISOString() })
    const stars = [mk('STAR-AAAAAA', new Date(2026, 10, 18)), mk('STAR-BBBBBB', new Date(2026, 10, 20, 9)), mk('STAR-CCCCCC', new Date(2026, 10, 20, 11))]
    const d = starsOfDay(stars, now)
    expect(d.today.map((s) => s.code)).toEqual(['STAR-CCCCCC', 'STAR-BBBBBB'])
    expect(d.recent).toEqual([])
    const quiet = starsOfDay(stars, new Date(2026, 10, 25))
    expect(quiet.today).toEqual([])
    expect(quiet.recent[0]!.code).toBe('STAR-CCCCCC')
  })
})

describe('the test stars (development only)', () => {
  it('are clearly test stars with real-shaped codes, in the server’s band of the sky', () => {
    const stars = demoStars()
    expect(stars).toHaveLength(16)
    expect(sanitizeList(stars)).toHaveLength(16)
    for (const s of stars) {
      expect(s.name.startsWith('테스트 별')).toBe(true)
      expect(CODE_RE.test(s.code)).toBe(true)
      expect(s.y).toBeGreaterThanOrEqual(0.05)
      expect(s.y).toBeLessThanOrEqual(0.6)
    }
  })

  it('are only reachable from the development server', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync(new URL('../src/ui/starsSource.ts', import.meta.url), 'utf8')
    expect(src).toMatch(/if \(import\.meta\.env\.DEV\) \{[\s\S]*import\('@\/ui\/starsDemo'\)/)
    // Nothing else imports the demo.
    const { readdirSync } = await import('node:fs')
    for (const f of readdirSync(new URL('../src/ui/', import.meta.url))) {
      if (f === 'starsSource.ts' || f === 'starsDemo.ts') continue
      expect(readFileSync(new URL(`../src/ui/${f}`, import.meta.url), 'utf8'), f).not.toMatch(/starsDemo/)
    }
  })
})

describe('the sky and the photo', () => {
  it('paints the same decoration for everyone, above the hills', () => {
    const a = makeDecor()
    const b = makeDecor()
    expect(a.stars.length).toBeGreaterThan(500)
    expect(a.stars.slice(0, 20)).toEqual(b.stars.slice(0, 20))
    for (const s of a.stars) expect(s.y).toBeLessThanOrEqual(SKY.h * 0.83)
  })

  it('sizes the photo like the window, about 1600 wide and never taller than 2000', () => {
    const d = photoSize(DESK)
    expect(d.w).toBe(1600)
    expect(d.h / d.w).toBeCloseTo(DESK.h / DESK.w, 2)
    const p = photoSize(PHONE)
    expect(p.h).toBeLessThanOrEqual(2000)
    expect(p.w / p.h).toBeCloseTo(PHONE.w / PHONE.h, 2)
    expect(photoName('STAR-ABC234', new Date(2026, 10, 20))).toBe('eungarage-star-abc234.png')
    expect(photoName(null, new Date(2026, 10, 20))).toBe('eungarage-night-sky-20261120.png')
  })

  it('offers the server’s colours, and marks shapes the server does not keep yet', () => {
    expect(COLOURS.map((c) => c.id)).toEqual(['gold', 'pink', 'mint', 'sky', 'lavender', 'white'])
    expect(SHAPES.filter((s) => s.server).map((s) => s.id)).toEqual(['round'])
  })
})
