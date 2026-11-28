import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { WORKS_V2 } from '@/data/projects2'

/**
 * EUNGARAGE 2.0 (11-28): the four main works. Every Korean line has its English, every picture
 * exists, a promotional key visual is never captioned as a screen, and nothing a work keeps
 * secret is said.
 */
describe('the four main works (2.0)', () => {
  it('are LUNAI, WORM UP!, CODETTA and LIMINAL 3D, in that order', () => {
    expect(WORKS_V2.map((p) => p.title)).toEqual(['LUNAI', 'WORM UP!', 'CODETTA', 'LIMINAL 3D'])
  })

  for (const p of WORKS_V2) {
    it(`${p.title}: English for every line, a file for every picture`, () => {
      expect(p.en.about).toHaveLength(p.about.length)
      expect(p.en.core).toHaveLength(p.core.length)
      expect(p.en.features).toHaveLength(p.features.length)
      expect(p.en.gallery).toHaveLength(p.gallery.length)
      expect(p.en.links).toHaveLength(p.links.length)
      expect(!!p.en.galleryNote).toBe(!!p.galleryNote)
      expect(existsSync(`public${p.keyArt}`), p.keyArt ?? '').toBe(true)
      expect(existsSync(`public/assets/images/social/v2/${p.id}.jpg`)).toBe(true)
      for (const g of p.gallery) for (const size of ['thumb', 'full']) {
        expect(existsSync(`public/assets/images/works2/${p.id}/${g.name}-${size}.webp`), `${p.id}/${g.name}-${size}`).toBe(true)
      }
    })

    it(`${p.title}: the key visual comes first and is not called a screen`, () => {
      expect(p.gallery[0]?.name).toBe('keyvisual')
      expect(p.gallery[0]?.caption).toMatch(/^키 비주얼/)
      expect(p.en.gallery[0]).toMatch(/^Key visual/)
      for (const g of p.gallery.slice(1)) expect(g.caption).toMatch(/^(게임|앱) 화면 · /)
    })
  }

  it('says nothing about endings, twists or late scenes (CODETTA, LIMINAL 3D)', () => {
    const text = JSON.stringify(WORKS_V2.filter((p) => p.id === 'codetta' || p.id === 'liminal'))
    for (const w of ['병원', '고시원', '미연', '엔딩', '결말', '화장장', '고아원', '범인', '진짜 이름', 'ending', 'hospital']) expect(text).not.toContain(w)
  })
})
