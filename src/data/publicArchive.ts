/**
 * PUBLIC ARCHIVE — the studio's official record room (SITE UPGRADE PHASE G),
 * `/archive.html`. Anyone can come in.
 *
 * Only material that exists and can be shown: every entry names where it came
 * from (a commit, a day, a file of the work itself). A category with nothing
 * in it is not shown at all — no placeholder, no "coming soon".
 *
 * SECRET STORAGE (the star-lit room behind the garage, src/data/polaroids.ts)
 * keeps what is not shown here: the drafts given up, the tries, the crew's
 * notes. The two never hold the same picture (test/archive-g.test.ts).
 *
 * Screenshots are not copied: each work's gallery stays on its own page, and
 * the archive points to it.
 */
import { PROJECTS, workPicture } from '@/data/projects'
import { WORKBENCH_ENTRIES } from '@/data/garage/workbench'
import { isEn } from '@/systems/i18n'
import { isV2 } from '@/systems/edition'
import { WORKS2_PICTURES } from '@/data/projects2'

export type ArchiveCategoryId = 'concept' | 'characters' | 'development' | 'screenshots' | 'old' | 'sound'

export interface ArchiveCategory {
  readonly id: ArchiveCategoryId
  readonly label: string
  readonly ko: string
  /** One line under the heading: what this shelf is. */
  readonly line: string
  readonly lineEn: string
}

export const ARCHIVE_CATEGORIES: readonly ArchiveCategory[] = [
  { id: 'concept', label: 'CONCEPT ART', ko: '콘셉트 아트', line: '세계가 처음 한 장의 그림이 된 모습.', lineEn: 'Each world as it first became a single picture.' },
  { id: 'characters', label: 'CHARACTERS', ko: '캐릭터', line: '2026년 9월의 도깨비 크루 다섯, 앞 · 옆 · 뒤. 지금의 모찌 크루 이전의 모습이다.', lineEn: 'The five dokkaebi crew of September 2026, front · side · back. How the crew looked before today’s mochi crew.' },
  { id: 'development', label: 'DEVELOPMENT', ko: '개발 기록', line: '만드는 중에 남은 것. 날짜와 커밋을 함께 적어 둔다.', lineEn: 'What was left over while making things, written down with its date and commit.' },
  { id: 'screenshots', label: 'SCREENSHOTS', ko: '스크린샷', line: '실제 게임 화면은 각 작품 페이지에 모여 있다.', lineEn: 'The real game screens are gathered on each work’s own page.' },
  { id: 'old', label: 'OLD DESIGNS', ko: '예전 디자인', line: '지금은 쓰지 않지만 지나온 모양들.', lineEn: 'Shapes no longer in use, but ones we came through.' },
  { id: 'sound', label: 'SOUND', ko: '사운드', line: '차고와 바깥에서 실제로 흐르는 곡들.', lineEn: 'The songs that really play in the garage and outside it.' },
]

export interface ArchivePicture {
  readonly kind: 'picture'
  readonly id: string
  readonly category: Exclude<ArchiveCategoryId, 'screenshots' | 'sound'>
  readonly title: string
  readonly titleEn?: string
  readonly note?: string
  readonly noteEn?: string
  /** As on the back of a print: `2026.09.12`. */
  readonly date?: string
  /** Where it came from: a commit, or the work's own file. */
  readonly source?: string
  readonly thumb: string
  readonly full: string
  readonly w: number
  readonly h: number
  /** The work it belongs to, if one: that work's page can show it too. */
  readonly projectId?: string
  /**
   * A label on the card and in the viewer, for what must not be mistaken for
   * the work as it is now: `EARLY PROTOTYPE` on the WORM UP! runner.
   */
  readonly badge?: string
}

/** A work's gallery, pointed at rather than copied. */
export interface ArchiveGallery {
  readonly kind: 'gallery'
  readonly id: string
  readonly category: 'screenshots'
  readonly title: string
  readonly note: string
  readonly noteEn: string
  readonly thumb: string
  readonly href: string
  readonly projectId: string
}

export interface ArchiveTrack {
  readonly kind: 'track'
  readonly id: string
  readonly category: 'sound'
  readonly title: string
  readonly titleEn: string
  readonly note: string
  readonly noteEn: string
  readonly src: string
  /** Seconds. */
  readonly length: number
}

export type ArchiveEntry = ArchivePicture | ArchiveGallery | ArchiveTrack

const P = '/assets/images/public-archive'
const ART = '/assets/images/artwork'
const own = (name: string): { thumb: string; full: string } => ({ thumb: `${P}/${name}-thumb.webp`, full: `${P}/${name}-full.webp` })

/** The works' key art, at full size. The line under each is the work's own. */
const CONCEPT: readonly ArchivePicture[] = ([
  ['lunai', 'lunai-keyart', '2026.09.14', 'e13b7eb', 1024, 1536],
  ['liminal', 'liminal-keyart', '2026.09.14', 'e13b7eb', 1024, 1536],
  ['wormup', 'wormup-keyart', '2026.10.03', '25d9015', 529, 941],
  ['lumiora', 'lumiora-keyart', '2026.09.24', '36bdf81', 941, 1672],
  ['rubato', 'rubato-opera', '2026.09.14', 'e13b7eb', 1600, 900],
] as const).map(([projectId, file, date, source, w, h]) => {
  const p = PROJECTS.find((x) => x.id === projectId)
  return {
    kind: 'picture' as const, id: `concept-${projectId}`, category: 'concept' as const, projectId,
    title: p?.title ?? projectId, ...(p ? { note: p.taglineKo, noteEn: p.tagline } : {}), date, source, w, h,
    thumb: `${ART}/${file}-wall.webp`, full: `${ART}/${file}-full.webp`,
  }
})

const CHARACTERS: readonly ArchivePicture[] = ([
  ['momo', 'MOMO', '무언가를 만드는 쪽.', 'The one who makes things.', 1448, 1086],
  ['nunu', 'NUNU', '방석이 자기 자리.', 'The cushion is the usual spot.', 1448, 1086],
  ['ruki', 'RUKI', '고치는 쪽. 컵라면은 쿠션 옆에.', 'The one who fixes things. Cup noodles beside the cushion.', 1536, 1024],
  ['yomi', 'YOMI', '냉장고를 열고, 잠긴 문을 들여다본다.', 'Opens the fridge, peers at the locked door.', 1536, 1024],
  ['poko', 'POKO', '텔레비전 앞이 자리.', 'The spot in front of the TV.', 1536, 1024],
] as const).map(([id, name, note, noteEn, w, h]) => ({
  kind: 'picture' as const, id: `crew-${id}`, category: 'characters' as const,
  title: `${name} · 앞 옆 뒤`, titleEn: `${name} · front side back`, note, noteEn, date: '2026.09.12', source: '8c44174', w, h, ...own(`crew-${id}`),
}))

/** The workbench's own record: test captures and sheets, each with its commit. */
const WIP_SIZE: Readonly<Record<string, readonly [number, number]>> = {
  'wip-comparison': [662, 1340], 'wip-tail': [1100, 520], 'wip-ring': [1335, 1348],
  'wip-states': [1400, 1096], 'wip-glasses': [1400, 228], 'wip-wall': [1400, 1170],
}

/** The card's picture for a workbench sheet (scripts/archive_images.py). */
const wipThumb = (asset: string): string =>
  `${P}/wip-${(asset.split('/').pop() ?? '').replace(/\.webp$/, '').replace(/_/g, '-')}-thumb.webp`

/** Builds still being blocked out: not in any work's gallery. */
const GREYBOX: readonly ArchivePicture[] = ([
  ['liminal', 'case04-3d-landing', '3D 조사 · 그레이박스', '3D investigation · greybox', 1600, 900],
  ['liminal', 'case04-3d-window', '기억의 층 · 그레이박스', 'Layers of memory · greybox', 1600, 900],
  ['lumiora', 'flow-garden', '물살이 되는 셈여림 · 그레이박스', 'Dynamics that become currents · greybox', 1280, 720],
  ['lumiora', 'glass-weave', '이어지고 끊기는 다리 · 그레이박스', 'Bridges that join and break · greybox', 1280, 720],
  ['lumiora', 'pitch-cathedral', '선율의 높이 · 그레이박스', 'The height of a melody · greybox', 1280, 720],
] as const).map(([projectId, name, title, titleEn, w, h]) => ({
  kind: 'picture' as const, id: `dev-${projectId}-${name}`, category: 'development' as const, projectId, title, titleEn,
  note: PROJECTS.find((p) => p.id === projectId)?.title ?? '', date: '2026.09.19', source: '65252f4',
  thumb: workPicture(projectId, name, 'thumb'), full: workPicture(projectId, name, 'full'), w, h,
}))

const DEVELOPMENT: readonly ArchivePicture[] = [
  ...WORKBENCH_ENTRIES.flatMap((e) => {
    const size = WIP_SIZE[e.id]
    return e.asset && size
      ? [{ kind: 'picture' as const, id: e.id, category: 'development' as const, title: e.title, note: e.description,
          date: e.date, source: e.commit, thumb: wipThumb(e.asset), full: e.asset, w: size[0], h: size[1] }]
      : []
  }),
  ...GREYBOX,
]

const OLD: readonly ArchivePicture[] = [
  { id: 'crew-first-3d', title: '처음 만든 3D 크루', titleEn: 'The first 3D crew', note: '지금의 크루 이전, 처음 움직여 본 다섯. 털과 얼굴을 다시 만들었다.', noteEn: 'Before the crew of today: the first five we set moving. Their fur and faces were made again.', date: '2026.09.09', source: '96665cb', w: 1600, h: 419 },
  // WORM UP! as it began: a mobile runner, a different game from the Steam
  // narrative WORM UP! of today (the work's page, and CONCEPT ART above).
  // Every card says so, on the picture and in the viewer. Dated by when each
  // picture was made: the story cuts, icon and boss by their commit in the
  // runner's own repository (~/Projects/worm-up), the key art by its first
  // commit on this site.
  ...([
    ['wormup-runner-keyart', '모바일 러너 키아트', 'Mobile runner key art', '초기 프로토타입. 산을 오르는 모바일 러너였고, 지금의 WORM UP!(Steam 내러티브판)과는 다른 게임이다.', 'An early prototype. It was a mobile runner that climbed a mountain — a different game from today’s WORM UP! (the narrative game for Steam).', '2026.09.05', '3bb8970', 900, 1600],
    ['wormup-runner-icon', '러너 앱 아이콘', 'Runner app icon', '초기 프로토타입의 iOS 아이콘. 지금의 Steam판과는 관계없다.', 'The early prototype’s iOS icon. Unrelated to today’s Steam game.', '2026.07.12', 'ab25c5d', 1024, 1024],
    ['wormup-runner-couple', '러너 이야기 컷 · 시작', 'Runner story panel · the start', '초기 프로토타입의 이야기 컷. 지금의 Steam판에는 없다.', 'A story panel from the early prototype. Not in today’s Steam game.', '2026.07.10', '735b687', 893, 1600],
    ['wormup-runner-kidnap', '러너 이야기 컷', 'Runner story panel', '초기 프로토타입의 이야기 컷. 지금의 Steam판에는 없다.', 'A story panel from the early prototype. Not in today’s Steam game.', '2026.07.10', '735b687', 893, 1600],
    ['wormup-runner-climb', '러너 이야기 컷 · 산 아래', 'Runner story panel · at the foot of the mountain', '초기 프로토타입의 이야기 컷. 지금의 Steam판에는 없다.', 'A story panel from the early prototype. Not in today’s Steam game.', '2026.07.10', '735b687', 893, 1600],
    ['wormup-runner-crow', '러너 50번째 스테이지의 까마귀', 'The crow of the runner’s 50th stage', '초기 프로토타입의 보스. 지금의 Steam판에는 없다.', 'A boss from the early prototype. Not in today’s Steam game.', '2026.07.12', 'de47253', 768, 1344],
  ] as const).map(([id, what, whatEn, note, noteEn, date, source, w, h]) => ({
    id, projectId: 'wormup', badge: 'EARLY PROTOTYPE', title: `WORM UP! 초기 프로토타입 · ${what}`, titleEn: `WORM UP! early prototype · ${whatEn}`, note, noteEn, date, source, w, h,
  })),
  { id: 'mark-symbol-v01', title: 'EUNGARAGE 예전 심볼', titleEn: 'An old EUNGARAGE symbol', note: '차고 문 로고 이전의 별자리 행성.', noteEn: 'The constellation planet, before the garage-door logo.', date: '2026.07.25', source: 'd21112f', w: 420, h: 312 },
  { id: 'mark-saturn', title: 'EUNGARAGE 예전 마크', titleEn: 'An old EUNGARAGE mark', note: '고리 달린 행성.', noteEn: 'A planet with a ring.', date: '2026.07.25', source: 'd21112f', w: 514, h: 295 },
].map((o) => ({ ...o, kind: 'picture' as const, category: 'old' as const, ...own(o.id) }))

/** Each work's gallery, by its first picture and the way to it. */
const SCREENSHOTS: readonly ArchiveGallery[] = PROJECTS.flatMap((p) => {
  // 2.0: a work's first gallery picture is its key visual; the card shows a real screen.
  const first = p.gallery.find((g) => g.name !== 'keyvisual') ?? p.gallery[0]
  return first
    ? [{
        kind: 'gallery' as const, id: `gallery-${p.id}`, category: 'screenshots' as const, projectId: p.id,
        title: p.title, note: `게임 화면 ${p.gallery.length}장`, noteEn: `${p.gallery.length} game screens`, thumb: workPicture(p.id, first.name, 'thumb'),
        href: `/works/${p.id}.html#gallery-h`,
      }]
    : []
})

/**
 * The songs the site plays, as they are. The secret storage's own two (its
 * song and the music box) stay in the secret storage.
 */
const M = '/assets/audio/music'
const SOUND: readonly ArchiveTrack[] = [
  { id: 'track-garage', title: '차고', titleEn: 'Garage', note: '차고 안에서 흐르는 곡. 라디오 GARAGE 88.1.', noteEn: 'The song that plays inside the garage. Radio GARAGE 88.1.', src: `${M}/garage.m4a`, length: 133 },
  { id: 'track-night', title: 'NIGHT', titleEn: 'NIGHT', note: '라디오 NIGHT 91.7.', noteEn: 'Radio NIGHT 91.7.', src: '/assets/audio/ambient.m4a', length: 122 },
  // 11-30: each arcade game has its own song now — the notes say where each one plays.
  { id: 'track-office', title: 'Tiny Office Tumbles', titleEn: 'Tiny Office Tumbles', note: '모모의 아이디어 모으기.', noteEn: 'Momo’s Idea Catch.', src: `${M}/tiny_office_tumbles.m4a`, length: 42 },
  { id: 'track-parcel', title: '택배 정리', titleEn: 'Parcel Sorting', note: '김로드의 버그 잡기.', noteEn: 'Kim Rod’s Bug Hunt.', src: `${M}/parcel.m4a`, length: 114 },
  { id: 'track-moon', title: 'Moon Lantern Drift', titleEn: 'Moon Lantern Drift', note: '별똥별 받기.', noteEn: 'Starfall Catch.', src: `${M}/moon_lantern_drift.m4a`, length: 83 },
  { id: 'track-snack', title: '도깨비 야식 심부름', titleEn: 'Midnight Snack Run', note: '루키의 짝 맞추기.', noteEn: 'Ruki’s Memory Match.', src: `${M}/snack.m4a`, length: 30 },
  { id: 'track-desk', title: 'Dokkaebi Desk Morning', titleEn: 'Dokkaebi Desk Morning', note: '모모의 차고 정리 대작전.', noteEn: 'Momo’s Big Garage Tidy-Up.', src: `${M}/desk_morning.m4a`, length: 59 },
  { id: 'track-poko', title: 'POKO 부장님 몰래 딴짓', titleEn: 'POKO, Slacking Off', note: '포코의 이야기 퍼즐.', noteEn: 'Poko’s Story Puzzle.', src: `${M}/poko.m4a`, length: 115 },
  { id: 'track-drawer', title: 'Little Drawer Clue', titleEn: 'Little Drawer Clue', note: '임레븐의 간식 찾기.', noteEn: 'Reven’s Snack Hunt.', src: `${M}/little_drawer_clue.m4a`, length: 71 },
  { id: 'track-playground', title: '바깥', titleEn: 'Outside', note: '차고 문 밖 놀이터 (첫 판).', noteEn: 'The playground outside the garage door (first edition).', src: `${M}/playground.m4a`, length: 113 },
].map((t) => ({ ...t, kind: 'track' as const, category: 'sound' as const }))

const ALL: readonly ArchiveEntry[] = [...CONCEPT, ...CHARACTERS, ...DEVELOPMENT, ...SCREENSHOTS, ...OLD, ...SOUND]
/**
 * EUNGARAGE 2.0 (11-28) keeps the games' own records and drops the first
 * edition's own look, so the old crew, the old room and the old marks never
 * turn up in the new site: the dokkaebi crew (characters, and the making-of
 * pictures that are theirs — the ones with no game), the first 3D crew and the
 * two old EUNGARAGE marks. They stay in the repository and in the first edition.
 */
const RETIRED_IN_V2 = new Set(['crew-first-3d', 'mark-symbol-v01', 'mark-saturn'])
// …and (11-28) the four main works' summer pictures: LUNAI's and LIMINAL's old key art, LIMINAL's
// Three.js greyboxes and WORM UP!'s mobile-runner prototype are not what those works are now.
const keptInV2 = (e: ArchiveEntry): boolean =>
  e.category !== 'characters' &&
  !(e.kind === 'picture' && !!e.projectId && WORKS2_PICTURES.has(e.projectId)) &&
  !(e.kind === 'picture' && e.category === 'development' && !e.projectId) &&
  !RETIRED_IN_V2.has(e.id)
export const PUBLIC_ARCHIVE: readonly ArchiveEntry[] = isV2() ? ALL.filter(keptInV2) : ALL

/** The shelves that have something on them, in order. */
export function shelves(entries: readonly ArchiveEntry[] = PUBLIC_ARCHIVE): readonly { category: ArchiveCategory; entries: readonly ArchiveEntry[] }[] {
  return ARCHIVE_CATEGORIES
    .map((category) => ({ category, entries: entries.filter((e) => e.category === category.id) }))
    .filter((s) => s.entries.length > 0)
}

/** A work's development pictures, for its own page ("작업 흔적"). */
export function developmentOf(projectId: string): readonly ArchivePicture[] {
  return PUBLIC_ARCHIVE.filter((e): e is ArchivePicture => e.kind === 'picture' && e.category === 'development' && e.projectId === projectId)
}

/** An entry's title and note in the visitor's language. */
export function entryText(e: ArchiveEntry, en: boolean = isEn): { title: string; note: string } {
  const title = en && 'titleEn' in e && e.titleEn ? e.titleEn : e.title
  const note = en && 'noteEn' in e && e.noteEn ? e.noteEn : e.note ?? ''
  return { title, note }
}
