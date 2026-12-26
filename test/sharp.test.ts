import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { PHOTOS } from '@/data/photos'
import { CREW_PORTRAITS } from '@/data/crewProfiles'

/**
 * Pictures on dense screens (12-26). A picture in a card must have at least
 * as many pixels as the screen draws; where a bigger file exists the card
 * asks for it, and 임레븐's small original is resampled once, by a script.
 */
const size = (file: string): { w: number; h: number } => {
  // WebP: VP8X canvas, or the VP8 / VP8L frame header
  const b = readFileSync(file)
  const tag = b.toString('ascii', 12, 16)
  if (tag === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) }
  if (tag === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff }
  const bits = b.readUInt32LE(21)
  return { w: 1 + (bits & 0x3fff), h: 1 + ((bits >> 14) & 0x3fff) }
}
const pub = (url: string): string => `public${url}`

describe('cards on dense screens', () => {
  const ART = 'public/assets/images/artwork'
  const fulls = readdirSync(ART).filter((f) => f.endsWith('-full.webp'))

  it('every work picture has a card size: its full picture scaled down, never up', () => {
    expect(fulls.length).toBeGreaterThanOrEqual(11)
    for (const f of fulls) {
      const full = size(`${ART}/${f}`)
      const card = size(`${ART}/${f.replace('-full.webp', '-card.webp')}`)
      const wall = size(`${ART}/${f.replace('-full.webp', '-wall.webp')}`)
      expect(Math.max(card.w, card.h), f).toBe(Math.min(1080, Math.max(full.w, full.h)))
      expect(Math.abs(card.w / card.h - full.w / full.h), f).toBeLessThan(0.01)
      expect(card.w, f).toBeGreaterThan(wall.w)
      expect(card.w, f).toBeLessThanOrEqual(full.w)
    }
  })

  it('the album asks for the bigger file on a dense screen, and the file is there and is the same picture', () => {
    const dense = PHOTOS.filter((p) => p.thumb2x)
    expect(dense.length).toBeGreaterThanOrEqual(5)   // the concept pictures; this build is the first edition
    // the 2.0 album's own entries (posters, crew icons) are written with one too
    const data = readFileSync('src/data/photos.ts', 'utf8')
    expect(data).toContain('thumb: `${A}/${p.id}-poster-wall.webp`, thumb2x: `${A}/${p.id}-poster-card.webp`')
    expect(data).toContain('thumb: `${I}/${c.id}_sm.webp`, thumb2x: `${I}/${c.id}.webp`')
    for (const id of ['momo', 'nunu', 'ruki', 'poko', 'yomi', 'reven']) {
      expect(size(`public/assets/images/crew-icons/${id}.webp`).w, id).toBeGreaterThanOrEqual(2 * 215)   // the card is 215 px across on a desktop
    }
    for (const p of dense) {
      expect(existsSync(pub(p.thumb2x!)), p.id).toBe(true)
      const a = size(pub(p.thumb)), b = size(pub(p.thumb2x!))
      expect(b.w, p.id).toBeGreaterThanOrEqual(a.w * 1.4)
      expect(Math.abs(a.w / a.h - b.w / b.h), p.id).toBeLessThan(0.02)
    }
    // no work print or crew icon is left with only its small file
    for (const p of PHOTOS) if (/-wall\.webp$|crew-icons\/[a-z]+_sm\.webp$/.test(p.thumb)) expect(p.thumb2x, p.id).toBeTruthy()
    const grid = readFileSync('src/ui/photo.ts', 'utf8')
    expect(grid).toContain('srcset="${esc(p.thumb)} 1x, ${esc(p.thumb2x)} 2x"')
    const press = readFileSync('src/render/pages.ts', 'utf8')
    expect(press).toContain('srcset="${wallSrc(art)} 1x, ${cardSrc(art)} 2x"')
  })
})

describe('the six front pictures are one size class', () => {
  it('each is 640 px tall or more, so a 200 px card at 3x is not stretched', () => {
    for (const [id, p] of Object.entries(CREW_PORTRAITS)) {
      expect(size(`public/assets/images/crew-mochi/${id}/${id}_portrait.webp`), id).toEqual({ w: p.w, h: p.h })
      expect(p.h, id).toBeGreaterThanOrEqual(640)
    }
  })

  it('임레븐: twice its one original (283 x 324), the drawing\'s own shape, with its transparency', () => {
    // made by scripts/portrait_resample.py from assets/crew-mochi/cut/reven_portrait.png (`--check` compares the bytes)
    const file = 'public/assets/images/crew-mochi/reven/reven_portrait.webp'
    expect(size(file)).toEqual({ w: 566, h: 648 })
    const b = readFileSync(file)
    expect(b.toString('ascii', 12, 16)).toBe('VP8X')
    expect(b[20]! & 0x10).toBe(0x10)   // alpha
    const src = readFileSync('scripts/portrait_resample.py', 'utf8')
    expect(src).toContain('np.clip(sharp, lo, hi)')   // the sharpening cannot leave what the original holds nearby
  })
})
