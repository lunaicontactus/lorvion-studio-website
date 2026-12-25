import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { NEW_YEAR_FROM, NEW_YEAR_UNTIL, newYearActive } from '@/season/season'
import { headTopFor } from '@/season/anchor'
import { HEAD_TOPS } from '@/season/headTops'
import { garlandSvg, HAT_SVG, SHEEP_SVG } from '@/season/art'

/** The 2027 new-year dressing (12-26): when it is on, and that its pieces are the page's own drawings. */
const at = (iso: string): number => Date.parse(iso)

describe('when the new-year dressing is on', () => {
  it('from 12-26 through the lunar new year and the day after, Korean time', () => {
    expect(newYearActive(at('2026-12-25T23:59:59+09:00'), '')).toBe(false)
    expect(newYearActive(at('2026-12-26T00:00:00+09:00'), '')).toBe(true)
    expect(newYearActive(at('2027-01-01T00:00:00+09:00'), '')).toBe(true)
    expect(newYearActive(at('2027-02-06T12:00:00+09:00'), '')).toBe(true)   // 설날
    expect(newYearActive(at('2027-02-07T23:59:59+09:00'), '')).toBe(true)
    expect(newYearActive(at('2027-02-08T00:00:00+09:00'), '')).toBe(false)
    expect(newYearActive(at('2027-12-31T12:00:00+09:00'), '')).toBe(false)  // not every winter: this one
    expect(NEW_YEAR_UNTIL).toBeGreaterThan(NEW_YEAR_FROM)
  })

  it('a page can be asked to show it or hide it, for looking and for tests', () => {
    expect(newYearActive(at('2027-06-01T00:00:00+09:00'), '?season=newyear')).toBe(true)
    expect(newYearActive(at('2027-01-01T00:00:00+09:00'), '?season=off')).toBe(false)
    expect(newYearActive(at('2027-01-01T00:00:00+09:00'), '?season=something')).toBe(true)
    expect(newYearActive(at('2027-06-01T00:00:00+09:00'), '?x=1')).toBe(false)
  })

  it('pages load only the switch; the dressing is fetched when it is on', () => {
    const boot = readFileSync('src/app/boot.ts', 'utf8')
    expect(boot).toContain("import { newYearActive } from '@/season/season'")
    expect(boot).toMatch(/if \(newYearActive\(\) && !document\.querySelector\('\[data-admin\]'\)\) \{\s*void import\('@\/season\/newyear'\)/)
    expect(boot).not.toMatch(/^import .*season\/newyear/m)
    const sw = readFileSync('src/season/season.ts', 'utf8')
    expect(sw).not.toMatch(/^import /m)
  })
})

describe('the hat knows where each head is', () => {
  const root = 'public/assets/images/crew-mochi'
  const poses: string[] = []
  for (const id of readdirSync(root)) {
    if (!statSync(join(root, id)).isDirectory()) continue
    for (const action of readdirSync(join(root, id))) {
      if (action === 'rig' || !statSync(join(root, id, action)).isDirectory()) continue
      for (const dir of readdirSync(join(root, id, action))) {
        const frames = readdirSync(join(root, id, action, dir)).filter((f) => f.endsWith('.webp'))
        if (frames.length) poses.push(`${id}/${action}/${dir}:${frames.length}`)
      }
    }
  }

  it('every frame of every pose of all six has a place for it', () => {
    expect(poses.length).toBeGreaterThan(80)
    for (const p of poses) {
      const [key, n] = p.split(':') as [string, string]
      expect(HEAD_TOPS[key], key).toHaveLength(Number(n))
    }
    expect(Object.keys(HEAD_TOPS).sort()).toEqual(poses.map((p) => p.split(':')[0]!).sort())
    expect(new Set(Object.keys(HEAD_TOPS).map((k) => k.split('/')[0]))).toEqual(new Set(['momo', 'nunu', 'ruki', 'poko', 'yomi', 'reven']))
  })

  it('on the head: near the middle across, in the upper half, never off the frame', () => {
    for (const [key, frames] of Object.entries(HEAD_TOPS)) {
      const lying = /\/(sleep|loaf|stretch)\//.test(key)
      for (const [x, y] of frames) {
        expect(x, key).toBeGreaterThan(200)
        expect(x, key).toBeLessThan(800)
        expect(y, key).toBeGreaterThanOrEqual(0)
        expect(y, key).toBeLessThan(lying ? 800 : 520)
      }
    }
  })

  it('reads the pose and the frame from the picture\'s address', () => {
    expect(headTopFor('/assets/images/crew-mochi/momo/walk/front/momo_walk_front_03.webp')).toEqual(HEAD_TOPS['momo/walk/front']![2])
    expect(headTopFor('https://eungarage.com/assets/images/crew-mochi/poko/sit/left/poko_sit_left_01.webp?v=2')).toEqual(HEAD_TOPS['poko/sit/left']![0])
    expect(headTopFor('/assets/images/crew-mochi/momo/walk/front/momo_walk_front_99.webp')).toBeNull()
    expect(headTopFor('/assets/images/dokkaebi/momo/idle/front/momo_idle_front_01.webp')).toBeNull()
    expect(headTopFor('')).toBeNull()
  })
})

describe('the drawings are the page\'s own', () => {
  it('plain SVG: no picture file, no script, no outside address', () => {
    for (const svg of [HAT_SVG, SHEEP_SVG, garlandSvg(1440), garlandSvg(320)]) {
      expect(svg.startsWith('<svg')).toBe(true)
      expect(svg).toContain('aria-hidden="true"')
      expect(svg).not.toMatch(/<image|<script|href=|url\(|https?:\/\/(?!www\.w3\.org)/)
    }
    expect(SHEEP_SVG).toContain('2027')
  })

  it('the string of lights fits its strip at any width', () => {
    for (const w of [280, 390, 820, 1440, 2560]) {
      const svg = garlandSvg(w)
      const bulbs = [...svg.matchAll(/<ellipse cx="([\d.]+)" cy="([\d.]+)" rx="4\.6" ry="5\.8"/g)]
      expect(bulbs.length, String(w)).toBeGreaterThanOrEqual(Math.floor(w / 60))
      for (const b of bulbs) {
        expect(Number(b[1]), String(w)).toBeGreaterThan(0)
        expect(Number(b[1]), String(w)).toBeLessThan(w)
        expect(Number(b[2]) + 5.8, String(w)).toBeLessThanOrEqual(30)
      }
    }
  })

  it('nothing in the dressing takes the pointer or moves the layout, except the two notes in words', () => {
    const css = readFileSync('src/styles/season.css', 'utf8')
    for (const layer of ['.ny-lights', '.ny-out', '.ny-wear']) {
      const rule = css.match(new RegExp(`\\${layer}\\{[^}]*\\}`))?.[0] ?? ''
      expect(rule, layer).toContain('position:absolute')
      expect(rule, layer).toContain('pointer-events:none')
    }
    expect(css).toContain('@media (prefers-reduced-motion:reduce)')
  })
})
