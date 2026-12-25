import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { CHARACTERS } from '@/data/characters'
import { CREW_PORTRAITS, CREW_PROFILES } from '@/data/crewProfiles'
import { crewHtml } from '@/render/pages2'

/**
 * The crew page's figures (12-25): the whole cut-out on the card, no round
 * frame, each picture's own size in the markup so nothing is stretched and the
 * page does not jump when a picture arrives.
 */

/** Width and height of a WebP, from its header (VP8X, VP8L or VP8). */
function webpSize(file: string): { w: number; h: number } {
  const b = readFileSync(file)
  expect(b.toString('ascii', 0, 4), file).toBe('RIFF')
  expect(b.toString('ascii', 8, 12), file).toBe('WEBP')
  const kind = b.toString('ascii', 12, 16)
  if (kind === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) }
  if (kind === 'VP8L') {
    const n = b.readUInt32LE(21)
    return { w: 1 + (n & 0x3fff), h: 1 + ((n >> 14) & 0x3fff) }
  }
  return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff }
}

describe('the crew page shows each figure whole (12-25)', () => {
  const html = crewHtml()

  it('all six have a portrait, and its size in the data is the file\'s own', () => {
    expect(CHARACTERS.map((c) => c.id).sort()).toEqual(Object.keys(CREW_PORTRAITS).sort())
    for (const c of CHARACTERS) {
      const size = webpSize(`public/assets/images/crew-mochi/${c.id}/${c.id}_portrait.webp`)
      expect(CREW_PORTRAITS[c.id], c.id).toEqual(size)
    }
  })

  it('the portraits are cut-outs: they carry transparency', () => {
    for (const c of CHARACTERS) {
      const b = readFileSync(`public/assets/images/crew-mochi/${c.id}/${c.id}_portrait.webp`)
      expect(b.toString('ascii', 12, 16), c.id).toBe('VP8X')
      // VP8X flags, bit 4: the picture has an alpha channel
      expect(b[20]! & 0x10, c.id).toBe(0x10)
    }
  })

  it('a badge puts the figure on a stage with its real size — no 200×200 box', () => {
    for (const c of CHARACTERS) {
      const size = CREW_PORTRAITS[c.id]!
      const img = html.match(new RegExp(`<div class="badge__stage"><img class="badge__pic" src="/assets/images/crew-mochi/${c.id}/${c.id}_portrait\\.webp"[^>]*>`))
      expect(img, c.id).not.toBeNull()
      expect(img![0]).toContain(`width="${size.w}" height="${size.h}"`)
    }
    expect(html).not.toContain('width="200" height="200"')
    expect(html).not.toContain('width="320" height="320"')
  })

  it('the detail section uses the same cut-out at its real size', () => {
    for (const c of CHARACTERS) {
      const size = CREW_PORTRAITS[c.id]!
      const img = html.match(new RegExp(`<img class="crew-detail__pic" src="/assets/images/crew-mochi/${c.id}/${c.id}_portrait\\.webp"[^>]*>`))
      expect(img, c.id).not.toBeNull()
      expect(img![0]).toContain(`width="${size.w}" height="${size.h}"`)
    }
  })

  it('no round frame and no stretching in the styles', () => {
    const css = readFileSync('src/styles/crew.css', 'utf8')
    const pic = css.match(/\.badge__pic\{[^}]*\}/)?.[0] ?? ''
    expect(pic).toContain('object-fit:contain')
    expect(pic).toContain('width:auto')
    expect(pic).not.toMatch(/border-radius|background|padding/)
    const detail = css.match(/\.crew-detail__pic\{[^}]*\}/)?.[0] ?? ''
    expect(detail).toContain('object-fit:contain')
  })

  it('the card still turns over and still leads to the detail section', () => {
    for (const c of CREW_PROFILES) {
      expect(html).toContain(`id="badge-${c.id}"`)
      expect(html).toContain(`aria-controls="badge-${c.id}"`)
      expect(html).toContain(`<a href="#${c.id}">`)
      expect(html).toContain(`<section class="crew-detail" id="${c.id}"`)
    }
    expect(html.match(/data-badge-flip/g)).toHaveLength(CREW_PROFILES.length)
    expect(html.match(/class="badge__side badge__back"/g)).toHaveLength(CREW_PROFILES.length)
  })
})
