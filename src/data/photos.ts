/**
 * PHOTO — the minihompy's album (EUNGARAGE 2.0, PART 15).
 *
 * Only pictures that exist and are what they say: each work's own screenshots
 * (src/data/projects.ts), the crew's own sheets, the garage as it is, the
 * workbench's record and the works' key art (src/data/publicArchive.ts).
 * Nothing is generated for the album. The admin page can add more once the
 * server is connected (src/systems/content.ts → photos); those join these.
 */
import { CHARACTERS } from '@/data/characters'
import { PROJECTS, workPicture } from '@/data/projects'
import { PUBLIC_ARCHIVE, type ArchivePicture } from '@/data/publicArchive'

export type PhotoAlbum = 'games' | 'crew' | 'garage' | 'making' | 'concept'

export interface Photo {
  readonly id: string
  readonly album: PhotoAlbum
  readonly title: string
  readonly titleEn: string
  readonly note?: string
  readonly noteEn?: string
  readonly date?: string
  readonly thumb: string
  readonly full: string
  readonly w: number
  readonly h: number
  /** A page this photo is about. */
  readonly href?: string
}

export const ALBUMS: readonly { readonly id: PhotoAlbum; readonly ko: string; readonly en: string; readonly glyph: string }[] = [
  { id: 'games', ko: '게임 스크린샷', en: 'Game screens', glyph: '🎮' },
  { id: 'crew', ko: '캐릭터', en: 'The crew', glyph: '✿' },
  { id: 'garage', ko: '차고 일상', en: 'Garage life', glyph: '🏠' },
  { id: 'making', ko: '제작 과정', en: 'Making of', glyph: '🛠' },
  { id: 'concept', ko: '콘셉트 아트', en: 'Concept art', glyph: '🎨' },
]

const SHOTS: readonly Photo[] = PROJECTS.flatMap((p) => p.gallery.map((g, i) => ({
  id: `shot-${p.id}-${g.name}`, album: 'games' as const, title: `${p.title} · ${g.caption}`, titleEn: `${p.title} · ${p.en.gallery[i] ?? g.caption}`,
  thumb: workPicture(p.id, g.name, 'thumb'), full: workPicture(p.id, g.name, 'full'), w: g.w, h: g.h, href: `/works/${p.id}.html`,
})))

const M = '/assets/images/crew-mochi'
const CREW: readonly Photo[] = [
  { id: 'crew-overview', album: 'crew', title: '은가라지 크루 여섯', titleEn: 'The six of EUNGARAGE', date: '2026.11.19', thumb: `${M}/crew_overview.webp`, full: `${M}/crew_overview.webp`, w: 1536, h: 1024, href: '/crew.html' },
  ...CHARACTERS.filter((c) => c.id !== 'reven').map((c) => ({
    id: `crew-sheet-${c.id}`, album: 'crew' as const, title: `${c.nameKo} 캐릭터 시트`, titleEn: `${c.name} character sheet`, date: '2026.11.19',
    thumb: `${M}/${c.id}/${c.id}_sheet.webp`, full: `${M}/${c.id}/${c.id}_sheet.webp`, w: 1536, h: 1024, href: `/crew.html#${c.id}`,
  })),
  { id: 'crew-sheet-reven', album: 'crew', title: '임레븐 (임시 그림)', titleEn: 'Reven (placeholder art)', note: '정본 원화는 새로 그리는 중이에요.', noteEn: 'The final art is being drawn now.', date: '2026.11.19',
    thumb: `${M}/reven/reven_sheet.webp`, full: `${M}/reven/reven_sheet.webp`, w: 514, h: 512, href: '/crew.html#reven' },
]

const GARAGE: readonly Photo[] = [
  { id: 'garage-entrance', album: 'garage', title: '밤의 차고 앞 — 핑크 셔터', titleEn: 'The garage at night — pink shutter', date: '2026.11.19',
    thumb: '/assets/images/minihompy/profile_entrance_v2.webp', full: '/assets/images/entrance/base_desktop.webp', w: 1672, h: 871, href: '/' },
  { id: 'garage-room', album: 'garage', title: '지금의 차고 안 (새 그림 준비 중)', titleEn: 'Inside the garage today (new painting on the way)', date: '2026.09.18',
    thumb: '/assets/images/garage/room_landscape_backdrop.webp', full: '/assets/images/garage/room_landscape.webp', w: 3600, h: 1200, href: '/#garage' },
  { id: 'garage-shutter', album: 'garage', title: '예전 셔터 앞', titleEn: 'The old shutter', date: '2026.09.18',
    thumb: '/assets/images/minihompy/profile_shutter.webp', full: '/assets/images/minihompy/profile_shutter.webp', w: 480, h: 423 },
]

const fromArchive = (album: PhotoAlbum, e: ArchivePicture): Photo => ({
  id: e.id, album, title: e.title, titleEn: e.titleEn ?? e.title, ...(e.note ? { note: e.note } : {}), ...(e.noteEn ? { noteEn: e.noteEn } : {}), ...(e.date ? { date: e.date } : {}),
  thumb: e.thumb, full: e.full, w: e.w, h: e.h, ...(e.projectId ? { href: `/works/${e.projectId}.html` } : {}),
})
const pictures = PUBLIC_ARCHIVE.filter((e): e is ArchivePicture => e.kind === 'picture')

export const PHOTOS: readonly Photo[] = [
  ...SHOTS,
  ...CREW,
  ...GARAGE,
  ...pictures.filter((e) => e.category === 'development').map((e) => fromArchive('making', e)),
  ...pictures.filter((e) => e.category === 'concept').map((e) => fromArchive('concept', e)),
]
