/**
 * KO/EN (EUNGARAGE 2.0): the works and the diary carry their own English,
 * complete — a line can never exist in Korean only on a page a visitor reads
 * in English (src/systems/i18n.ts).
 */
import { describe, expect, it } from 'vitest'
import { PROJECTS, localize } from '@/data/projects'
import { DIARY } from '@/data/diary'
import { ARCHIVE_CATEGORIES, PUBLIC_ARCHIVE } from '@/data/publicArchive'

const HANGUL = /[ㄱ-ㆎ가-힣]/
const english = (s: string | undefined, where: string): void => {
  expect(typeof s, where).toBe('string')
  expect(s!.trim().length, where).toBeGreaterThan(0)
  expect(s, where).not.toMatch(HANGUL)
}

describe('every work has complete English', () => {
  for (const p of PROJECTS) {
    it(p.id, () => {
      const e = p.en
      english(e.genre, `${p.id} genre`)
      english(p.kind, `${p.id} kind`)
      english(p.tagline, `${p.id} tagline`)
      for (const x of e.platforms ?? p.platforms) english(x, `${p.id} platform`)

      expect(e.about.length, `${p.id} about`).toBe(p.about.length)
      e.about.forEach((l, i) => english(l, `${p.id} about ${i}`))
      expect(e.core.length, `${p.id} core`).toBe(p.core.length)
      e.core.forEach((c, i) => { english(c.title, `${p.id} core ${i}`); english(c.text, `${p.id} core ${i}`) })
      expect(e.features.length, `${p.id} features`).toBe(p.features.length)
      e.features.forEach((f, i) => english(f, `${p.id} feature ${i}`))
      expect(e.gallery.length, `${p.id} gallery`).toBe(p.gallery.length)
      e.gallery.forEach((g, i) => english(g, `${p.id} gallery ${i}`))
      expect(e.links.length, `${p.id} links`).toBe(p.links.length)
      e.links.forEach((l, i) => english(l, `${p.id} link ${i}`))

      if (p.perspective) english(e.perspective, `${p.id} perspective`)
      if (p.line) english(e.line, `${p.id} line`)
      if (p.statusNote) english(e.statusNote, `${p.id} statusNote`)
      if (p.hero) english(e.heroCaption, `${p.id} hero caption`)
      expect(e.lists?.length ?? 0, `${p.id} lists`).toBe(p.lists?.length ?? 0)
      p.lists?.forEach((list, n) => {
        const en = e.lists![n]!
        english(en.title, `${p.id} list ${n}`)
        expect(en.rows.length, `${p.id} list ${n} rows`).toBe(list.rows.length)
        en.rows.forEach((r, k) => { english(r.name, `${p.id} list ${n}.${k}`); english(r.text, `${p.id} list ${n}.${k}`) })
      })
      expect(e.characters?.length ?? 0, `${p.id} characters`).toBe(p.characters?.length ?? 0)
      p.characters?.forEach((c, i) => {
        english(e.characters![i]!.name, `${p.id} character ${i}`)
        if (c.role) english(e.characters![i]!.role, `${p.id} character ${i} role`)
      })
    })
  }

  it('localize() lays the English over the record, and leaves Korean as it is', () => {
    for (const p of PROJECTS) {
      expect(localize(p, false)).toBe(p)
      const en = localize(p, true)
      expect(en.id).toBe(p.id)
      expect(en.taglineKo).toBe(p.tagline)
      expect(en.gallery.map((g) => g.name)).toEqual(p.gallery.map((g) => g.name))
      expect(en.links.map((l) => l.href)).toEqual(p.links.map((l) => l.href))
      const text = JSON.stringify({ ...en, en: undefined, title: undefined })
      expect(text, p.id).not.toMatch(HANGUL)
    }
  })
})

describe('every diary entry has English', () => {
  for (const d of DIARY) {
    it(d.id, () => {
      english(d.titleEn, `${d.id} titleEn`)
      expect(d.bodyEn?.length, `${d.id} bodyEn`).toBeGreaterThan(0)
      d.bodyEn!.forEach((b, i) => english(b, `${d.id} bodyEn ${i}`))
      if (d.image) english(d.image.altEn, `${d.id} image alt`)
      if (d.link) english(d.link.labelEn, `${d.id} link label`)
    })
  }
})

describe('the public archive says its shelves and songs in English too', () => {
  it('every shelf line, every song, every picture of its own', () => {
    for (const c of ARCHIVE_CATEGORIES) { english(c.label, c.id); english(c.lineEn, c.id) }
    for (const e of PUBLIC_ARCHIVE) {
      if (e.kind === 'track') { english(e.titleEn, e.id); english(e.noteEn, e.id) }
      if (e.kind === 'gallery') english(e.noteEn, e.id)
      if (e.kind === 'picture' && e.category !== 'development') {
        if (HANGUL.test(e.title)) english(e.titleEn, e.id)
        if (e.note) english(e.noteEn, e.id)
      }
    }
  })
})
