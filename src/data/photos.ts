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
import { MAIN_PROJECTS, PROJECTS, workPicture } from '@/data/projects'
import { PUBLIC_ARCHIVE, type ArchivePicture } from '@/data/publicArchive'
import { isV2 } from '@/systems/edition'

export type PhotoAlbum = 'posters' | 'games' | 'crew' | 'garage' | 'making' | 'concept'

export interface Photo {
  readonly id: string
  readonly album: PhotoAlbum
  readonly title: string
  readonly titleEn: string
  readonly note?: string
  readonly noteEn?: string
  readonly date?: string
  readonly thumb: string
  /** The same picture with more pixels, for a card on a dense (2x, 3x) screen. */
  readonly thumb2x?: string
  readonly full: string
  readonly w: number
  readonly h: number
  /** A page this photo is about. */
  readonly href?: string
}

const ALBUMS_ALL: readonly { readonly id: PhotoAlbum; readonly ko: string; readonly en: string; readonly glyph: string }[] = [
  // 2.0 (11-28): the official posters and key visuals have a shelf of their own, apart from real screens.
  { id: 'posters', ko: '공식 포스터', en: 'Official posters', glyph: '🖼' },
  { id: 'games', ko: '게임 스크린샷', en: 'Game screens', glyph: '🎮' },
  { id: 'crew', ko: '캐릭터', en: 'The crew', glyph: '✿' },
  { id: 'garage', ko: '차고 일상', en: 'Garage life', glyph: '🏠' },
  { id: 'making', ko: '제작 과정', en: 'Making of', glyph: '🛠' },
  { id: 'concept', ko: '콘셉트 아트', en: 'Concept art', glyph: '🎨' },
]
export const ALBUMS = ALBUMS_ALL.filter((a) => a.id !== 'posters' || isV2())

const SHOTS: readonly Photo[] = PROJECTS.flatMap((p) => p.gallery.map((g, i) => ({
  // a key visual is a promotional picture, not a screen: it goes with the posters
  id: `shot-${p.id}-${g.name}`, album: g.name === 'keyvisual' ? 'posters' as const : 'games' as const, title: `${p.title} · ${g.caption}`, titleEn: `${p.title} · ${p.en.gallery[i] ?? g.caption}`,
  thumb: workPicture(p.id, g.name, 'thumb'), full: workPicture(p.id, g.name, 'full'), w: g.w, h: g.h, href: `/works/${p.id}.html`,
})))

const M = '/assets/images/crew-mochi'
const CREW: readonly Photo[] = [
  { id: 'crew-overview', album: 'crew', title: '은가라지 크루 여섯', titleEn: 'The six of EUNGARAGE', date: '2026.11.19', thumb: `${M}/crew_overview.webp`, full: `${M}/crew_overview.webp`, w: 1536, h: 1024, href: '/crew.html' },
  ...CHARACTERS.filter((c) => c.id !== 'reven').map((c) => ({
    id: `crew-sheet-${c.id}`, album: 'crew' as const, title: `${c.nameKo} 캐릭터 시트`, titleEn: `${c.name} character sheet`, date: '2026.11.19',
    thumb: `${M}/${c.id}/${c.id}_sheet.webp`, full: `${M}/${c.id}/${c.id}_sheet.webp`, w: 1536, h: 1024, href: `/crew.html#${c.id}`,
  })),
  { id: 'crew-sheet-reven', album: 'crew', title: '임레븐 캐릭터 시트', titleEn: 'Reven character sheet', date: '2026.11.20',
    thumb: `${M}/reven/reven_sheet.webp`, full: `${M}/reven/reven_sheet.webp`, w: 1448, h: 1086, href: '/crew.html#reven' },
]

const GARAGE: readonly Photo[] = [
  { id: 'garage-entrance', album: 'garage', title: '밤의 차고 앞 — 핑크 셔터', titleEn: 'The garage at night — pink shutter', date: '2026.11.19',
    thumb: '/assets/images/minihompy/profile_entrance_v2.webp', full: '/assets/images/entrance/base_desktop.webp', w: 3344, h: 1742, href: '/' },
  { id: 'garage-room', album: 'garage', title: '지금의 차고 안 (새 그림 준비 중)', titleEn: 'Inside the garage today (new painting on the way)', date: '2026.09.18',
    thumb: '/assets/images/garage/room_landscape_backdrop.webp', full: '/assets/images/garage/room_landscape.webp', w: 3600, h: 1200, href: '/#garage' },
  { id: 'garage-shutter', album: 'garage', title: '예전 셔터 앞', titleEn: 'The old shutter', date: '2026.09.18',
    thumb: '/assets/images/minihompy/profile_shutter.webp', full: '/assets/images/minihompy/profile_shutter.webp', w: 480, h: 423 },
]

const fromArchive = (album: PhotoAlbum, e: ArchivePicture): Photo => ({
  id: e.id, album, title: e.title, titleEn: e.titleEn ?? e.title, ...(e.note ? { note: e.note } : {}), ...(e.noteEn ? { noteEn: e.noteEn } : {}), ...(e.date ? { date: e.date } : {}),
  thumb: e.thumb, ...(e.thumb.endsWith('-wall.webp') ? { thumb2x: e.thumb.replace(/-wall\.webp$/, '-card.webp') } : {}), full: e.full, w: e.w, h: e.h, ...(e.projectId ? { href: `/works/${e.projectId}.html` } : {}),
})
const pictures = PUBLIC_ARCHIVE.filter((e): e is ArchivePicture => e.kind === 'picture')

const CA = '/assets/images/crew-art'
/** 2.0 (11-28): the studio's own pictures — the user's crew art — in place of the first garage's room and shutter. */
const STUDIO: readonly Photo[] = [
  { id: 'studio-hero', album: 'garage', title: '차고 앞에 모인 크루 — 가운데 모모', titleEn: 'The crew in front of the garage — MOMO in the middle', date: '2026.11.27', thumb: `${CA}/hero_sign_sm.webp`, full: `${CA}/hero_sign.webp`, w: 1672, h: 941, href: '/crew.html' },
  { id: 'studio-workspace', album: 'garage', title: '밤의 작업실', titleEn: 'The workshop at night', date: '2026.11.27', thumb: `${CA}/workspace_sm.webp`, full: `${CA}/workspace_xl.webp`, w: 2000, h: 1126, href: '/studio.html' },
  { id: 'studio-group', album: 'garage', title: '크루 단체 사진', titleEn: 'The crew, all six', date: '2026.11.27', thumb: `${CA}/group_studio_sm.webp`, full: `${CA}/group_studio_xl.webp`, w: 2000, h: 1500, href: '/crew.html' },
  { id: 'studio-night', album: 'garage', title: '작업 끝, 밤의 휴식', titleEn: 'After work, a night off', date: '2026.11.27', thumb: `${CA}/night_rest_sm.webp`, full: `${CA}/night_rest.webp`, w: 1672, h: 941 },
  { id: 'studio-garage', album: 'garage', title: '밤하늘 아래 분홍 차고', titleEn: 'The pink garage under the night sky', date: '2026.11.27', thumb: `${CA}/garage_wide_sm.webp`, full: `${CA}/garage_wide.webp`, w: 1672, h: 941 },
  { id: 'studio-square', album: 'garage', title: '차고 문 앞에서', titleEn: 'At the garage door', date: '2026.11.27', thumb: `${CA}/group_square_sm.webp`, full: `${CA}/group_square.webp`, w: 1254, h: 1254 },
  { id: 'studio-plush', album: 'garage', title: '크루 인형 (콘셉트 그림 — 판매 상품 아님)', titleEn: 'Crew plush (a concept picture — not for sale)', date: '2026.11.27', thumb: `${CA}/plush_sm.webp`, full: `${CA}/plush.webp`, w: 1448, h: 1086 },
  GARAGE[0]!,
]

const K = '/assets/images/key'
const A = '/assets/images/artwork'
const I = '/assets/images/crew-icons'
/** 2.0 (11-28): the official posters, the banner and the crew's profile icons (scripts/final_art_1128.py). */
const OFFICIAL: readonly Photo[] = [
  { id: 'official-poster', album: 'posters', title: 'EUNGARAGE 공식 포스터', titleEn: 'EUNGARAGE official poster', date: '2026.11.28', thumb: `${K}/eungarage_poster_sm.webp`, full: `${K}/eungarage_poster.webp`, w: 1400, h: 2095, href: '/studio.html' },
  { id: 'official-banner', album: 'posters', title: 'EUNGARAGE 공식 배너 — 가운데 모모', titleEn: 'EUNGARAGE official banner — MOMO in the middle', date: '2026.11.28', thumb: `${K}/eungarage_banner_sm.webp`, full: `${K}/eungarage_banner.webp`, w: 2400, h: 800, href: '/crew.html' },
  ...MAIN_PROJECTS.filter((p) => p.keyArt?.includes('-poster-')).map((p) => ({
    id: `official-${p.id}`, album: 'posters' as const, title: `${p.title} 공식 포스터`, titleEn: `${p.title} official poster`, date: '2026.11.28',
    thumb: `${A}/${p.id}-poster-wall.webp`, thumb2x: `${A}/${p.id}-poster-card.webp`, full: `${A}/${p.id}-poster-full.webp`, w: 1200, h: 1800, href: `/works/${p.id}.html`,
  })),
]
const ICONS: readonly Photo[] = CHARACTERS.map((c) => ({
  id: `crew-icon-${c.id}`, album: 'crew' as const, title: `${c.nameKo} 프로필`, titleEn: `${c.name} profile`, date: '2026.11.28',
  thumb: `${I}/${c.id}_sm.webp`, thumb2x: `${I}/${c.id}.webp`, full: `${I}/${c.id}.webp`, w: 512, h: 512, href: `/crew.html#${c.id}`,
}))

export const PHOTOS: readonly Photo[] = [
  ...(isV2() ? OFFICIAL : []),
  ...SHOTS,
  ...(isV2() ? ICONS : []),
  ...CREW,
  ...(isV2() ? STUDIO : GARAGE),
  ...pictures.filter((e) => e.category === 'development').map((e) => fromArchive('making', e)),
  ...pictures.filter((e) => e.category === 'concept').map((e) => fromArchive('concept', e)),
]
