/**
 * The garage's painted plates as swappable sets (EUNGARAGE 2.0, PART 21).
 *
 * Everything the room needs from a painting lives in one record here — the
 * asset paths, the painting's own size, the hit areas, where the floor is,
 * what blocks the feet, which things a walker passes behind, the standing and
 * sitting places, the phone crop and the fallback — so a new painting is a
 * new record, measured off the picture, and nothing else in the site changes.
 * src/data/world.ts, navigation.ts and occlusion.ts ask `activeRoomV2()` and
 * hand out this set's data instead of the first garage's.
 *
 * room-v2 is the new cream studio (docs/ART_PLAN_1124.md). Its painting does
 * not exist yet: until it does, `?room=v2` shows the furniture blockout the
 * painting will be generated from (assets/brand-v2/room_layout_reference_
 * 2940x1260.png), so the whole room — clicks, walking, sitting, depth — is
 * already running on the new layout. When the painting arrives: replace
 * `plate.src`, re-measure every rect on it (`?room=v2&roomdebug=1` draws them
 * over the picture), run the tests, and switch the default.
 */
import type { WorldLayout } from '@/types/world'
import type { NavGraph } from '@/data/navigation'
import type { Occluder } from '@/data/occlusion'
import { L } from '@/systems/i18n'

export interface RoomArtSet {
  readonly id: 'room-v2'
  /** `blockout` until the painting is in; `painted` after. */
  readonly status: 'blockout' | 'painted'
  readonly plate: {
    /** The picture behind everything. */
    readonly src: string
    /** The painting's own pixels; every rect below is in these units. */
    readonly w: number
    readonly h: number
    /** Shown if `src` fails to load. */
    readonly fallback: string
  }
  /** Things in front of the crew, cut from the painting (none on the blockout). */
  readonly foreground: readonly { readonly id: string; readonly src: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly behindAbove: number }[]
  readonly world: WorldLayout
  readonly nav: NavGraph
  readonly occluders: readonly Occluder[]
  /** On a phone the room keeps this share of its width centred on `focusX`. */
  readonly mobileCrop: { readonly focusX: number; readonly minVisible: number }
  /** What the open shutter shows on the way in (src/scenes/entrance2.ts). */
  readonly doorway: string
}

const G2 = '/assets/images/garage2'

/**
 * The painted garage (11-26, ElevenLabs, assets/brand-v2/generated/room_v1.png
 * → public/assets/images/garage2/room_landscape.webp). Every rect was read off
 * the painting on a 100-unit grid in world units (2940 × 1260; the plate is
 * 3584 × 1536 and scales to it). Furniture bases end on y ≈ 870 (the fridge
 * 895); the boards run from there to the bottom edge, so the crew walk on
 * 900–1225 and stand at a thing a body's depth in front of its base.
 */
const FLOOR = { top: 900, bottom: 1225 } as const

export const ROOM_V2: RoomArtSet = {
  id: 'room-v2',
  status: 'painted',
  plate: { src: `${G2}/room_landscape.webp`, w: 2940, h: 1260, fallback: `${G2}/room_landscape_sm.webp` },
  foreground: [],
  world: {
    width: 2940,
    height: 1260,
    start: { x: 1470, y: 630 },
    floor: FLOOR,
    window: { x: 2010, y: 250, w: 390, h: 390 },
    zones: [
      { id: 'entry', label: 'Entry', rect: { x: 0, y: 440, w: 320, h: 460 }, blocks: { x: 20, y: 830, w: 290, h: 55 } },
      { id: 'shelf', label: 'Shelf', rect: { x: 300, y: 240, w: 520, h: 660 }, blocks: { x: 305, y: 830, w: 510, h: 50 } },
      { id: 'secretDoor', label: 'Secret door', rect: { x: 815, y: 515, w: 160, h: 380 }, blocks: { x: 815, y: 840, w: 160, h: 35 } },
      { id: 'archive', label: 'Archive', rect: { x: 965, y: 550, w: 325, h: 340 }, blocks: { x: 970, y: 830, w: 315, h: 50 } },
      { id: 'workbench', label: 'Workbench', rect: { x: 1290, y: 440, w: 295, h: 450 }, blocks: { x: 1295, y: 830, w: 285, h: 45 } },
      { id: 'mainDesk', label: 'Main desk', rect: { x: 1580, y: 330, w: 320, h: 560 }, blocks: { x: 1580, y: 830, w: 315, h: 45 } },
      { id: 'restArea', label: 'Sofa', rect: { x: 1900, y: 240, w: 560, h: 650 }, blocks: { x: 1905, y: 830, w: 430, h: 50 } },
      { id: 'tvArea', label: 'TV', rect: { x: 2455, y: 380, w: 230, h: 510 }, blocks: { x: 2460, y: 830, w: 220, h: 45 } },
      { id: 'fridgeArea', label: 'Fridge', rect: { x: 2685, y: 360, w: 255, h: 540 }, blocks: { x: 2690, y: 840, w: 240, h: 60 } },
      { id: 'centreFloor', label: 'Floor', rect: { x: 0, y: FLOOR.top, w: 2940, h: FLOOR.bottom - FLOOR.top } },
      { id: 'posterWall', label: 'Frames', rect: { x: 890, y: 280, w: 520, h: 220 } },
    ],
    // 11-28 — what a visitor can open, and why (docs/DESIGN_AUDIT_1128.md):
    //   arcade → the mini games · telescope → the stars · the posters → that game's page ·
    //   the computer → the works · the bookshelf → the studio's records · the workbench → the dev diary ·
    //   the radio → the radio page.
    // Everything else is the painted room: the crew still use it (passive), nobody opens it.
    // No object here opens one of the first garage's furniture panels any more.
    objects: [
      { id: 'outside-door', label: 'Door', zone: 'entry', kind: 'door', enabled: true, passive: true, action: { kind: 'panel', panelId: 'none' }, rect: { x: 20, y: 445, w: 190, h: 440 } },
      { id: 'parcel', label: 'Parcel', zone: 'entry', kind: 'storage', enabled: true, passive: true, action: { kind: 'panel', panelId: 'none' }, rect: { x: 205, y: 770, w: 110, h: 100 } },
      { id: 'arcade', label: L('아케이드 · 미니게임', 'Arcade · mini games'), zone: 'entry', kind: 'screen', enabled: true, action: { kind: 'panel', panelId: 'arcade' }, rect: { x: 305, y: 505, w: 200, h: 365 }, outline: 'rect', inMenu: true },
      { id: 'shelf', label: L('책장 · 사진첩과 기록', 'Bookshelf · album & records'), zone: 'shelf', kind: 'storage', enabled: true, action: { kind: 'link', href: '/photo.html' }, rect: { x: 525, y: 245, w: 290, h: 625 }, outline: 'shelf', inMenu: true },
      // The studio's real key art hangs on the ribbon over the painted frames,
      // a little larger than them so each is a proper target on a phone too.
      // 11-28: the four main works' official posters (2:3), in the studio's order.
      { id: 'poster-lunai', label: 'LUNAI', zone: 'posterWall', kind: 'paper', enabled: true, action: { kind: 'link', href: '/works/lunai.html' }, rect: { x: 902, y: 300, w: 110, h: 140 }, outline: 'frame', artwork: 'lunai-poster' },
      { id: 'poster-wormup', label: 'WORM UP!', zone: 'posterWall', kind: 'paper', enabled: true, action: { kind: 'link', href: '/works/wormup.html' }, rect: { x: 1020, y: 318, w: 110, h: 140 }, outline: 'frame', artwork: 'wormup-poster' },
      { id: 'poster-codetta', label: 'CODETTA', zone: 'posterWall', kind: 'paper', enabled: true, action: { kind: 'link', href: '/works/codetta.html' }, rect: { x: 1138, y: 300, w: 110, h: 140 }, outline: 'frame', artwork: 'codetta-poster' },
      { id: 'poster-liminal', label: 'LIMINAL 3D', zone: 'posterWall', kind: 'paper', enabled: true, action: { kind: 'link', href: '/works/liminal.html' }, rect: { x: 1256, y: 318, w: 110, h: 140 }, outline: 'frame', artwork: 'liminal-poster' },
      { id: 'cabinet', label: 'Drawers', zone: 'archive', kind: 'storage', enabled: true, passive: true, action: { kind: 'panel', panelId: 'none' }, rect: { x: 970, y: 600, w: 315, h: 270 } },
      { id: 'workbench', label: L('작업대 · 개발일지', 'Workbench · dev diary'), zone: 'workbench', kind: 'desk', enabled: true, action: { kind: 'link', href: '/diary.html' }, rect: { x: 1295, y: 445, w: 285, h: 425 }, outline: 'rect', inMenu: true },
      { id: 'pc', label: L('컴퓨터 · 만드는 게임', 'Computer · our games'), zone: 'mainDesk', kind: 'screen', enabled: true, action: { kind: 'link', href: '/works.html' }, rect: { x: 1580, y: 545, w: 315, h: 325 }, outline: 'monitor', inMenu: true },
      { id: 'picture-crew', label: L('크루 사진 · 크루 소개', 'Crew photo · meet the crew'), zone: 'mainDesk', kind: 'paper', enabled: true, action: { kind: 'link', href: '/crew.html' }, rect: { x: 1630, y: 355, w: 200, h: 150 }, outline: 'poster', artwork: 'eungarage-crew' },
      { id: 'telescope', label: L('망원경 · 별 보기', 'Telescope · the stars'), zone: 'restArea', kind: 'appliance', enabled: true, action: { kind: 'link', href: '/stars.html?from=telescope' }, rect: { x: 2300, y: 565, w: 160, h: 300 }, outline: 'rect', inMenu: true },
      { id: 'tv', label: 'TV', zone: 'tvArea', kind: 'screen', enabled: true, passive: true, action: { kind: 'panel', panelId: 'none' }, rect: { x: 2480, y: 385, w: 165, h: 170 } },
      { id: 'radio', label: L('라디오 · 차고 라디오', 'Radio · garage radio'), zone: 'tvArea', kind: 'appliance', enabled: true, action: { kind: 'link', href: '/radio.html' }, rect: { x: 2465, y: 595, w: 185, h: 110 }, outline: 'rect', inMenu: true },
      { id: 'fridge', label: 'Fridge', zone: 'fridgeArea', kind: 'appliance', enabled: true, passive: true, action: { kind: 'panel', panelId: 'none' }, rect: { x: 2690, y: 365, w: 240, h: 530 } },
    ],
  },
  nav: {
    // Same names as the first room where the place is the same kind of place,
    // so the routines and the interactions that look points up by name keep working.
    floor: { top: 915, bottom: 1200 },
    // A mochi stands about as tall as the chairs' backs: 170 (200 had NUNU
    // as tall as the desk, 11-26 on screen).
    height: 170,
    speed: 95,
    points: [
      { id: 'secret-front', x: 115, y: 925, objectId: 'outside-door', facing: 'back', kind: 'watch' },
      { id: 'parcel-side', x: 262, y: 950, objectId: 'parcel', facing: 'back', kind: 'watch' },
      { id: 'arcade-front', x: 405, y: 925, objectId: 'arcade', facing: 'back', kind: 'use' },
      { id: 'shelf-front', x: 670, y: 925, objectId: 'shelf', facing: 'back', kind: 'watch' },
      { id: 'behind-left', x: 895, y: 925 },
      { id: 'cabinet-front', x: 1100, y: 928, objectId: 'cabinet', facing: 'back', kind: 'watch' },
      { id: 'workbench-a', x: 1345, y: 930, objectId: 'workbench', facing: 'front', kind: 'work' },
      { id: 'workbench-b', x: 1530, y: 930, objectId: 'workbench', facing: 'back', kind: 'work' },
      { id: 'pc-front', x: 1740, y: 925, objectId: 'pc', facing: 'back', kind: 'work' },
      { id: 'mid-floor', x: 1450, y: 1090 },
      { id: 'telescope-side', x: 2390, y: 940, objectId: 'telescope', facing: 'back', kind: 'watch' },
      { id: 'tv-left', x: 2565, y: 925, objectId: 'tv', facing: 'back', kind: 'watch' },
      { id: 'radio-side', x: 2660, y: 965, objectId: 'radio', facing: 'left', kind: 'watch' },
      { id: 'fridge-front', x: 2810, y: 940, objectId: 'fridge', facing: 'front', kind: 'use' },
      { id: 'right-floor', x: 2250, y: 1140 },
    ],
    sits: [
      // On the rug in front of the sofa, leaning back on it.
      { id: 'sofa-left', x: 2010, y: 935, facing: 'front', weight: 3 },
      { id: 'sofa-right', x: 2230, y: 935, facing: 'front', weight: 3 },
      { id: 'rug', x: 1250, y: 975, facing: 'front', weight: 2 },
      // The cat's spot: REVEN's home and the routines' 'big-cushion' (same name as the current room),
      // on the boards below the bookshelf's own beanbag.
      { id: 'big-cushion', x: 720, y: 965, facing: 'right', weight: 2 },
    ],
    obstacles: [],
  },
  occluders: [],
  mobileCrop: { focusX: 0.5, minVisible: 0.42 },
  doorway: `${G2}/room_landscape.webp`,
}

/** Is the new room in use? `?room=v2` (or the 2.0 build's VITE_ROOM=v2). */
export function activeRoomV2(): boolean {
  if (typeof location !== 'undefined') {
    const q = new URLSearchParams(location.search).get('room')
    if (q === 'v2') return true
    if (q === 'v1') return false
  }
  return (import.meta.env?.['VITE_ROOM'] as string | undefined) === 'v2'
}
