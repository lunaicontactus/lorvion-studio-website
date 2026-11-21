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

/** Furniture ends on this line; the crew walk below it (the brief's 960–1220). */
const FLOOR = { top: 960, bottom: 1220 } as const

export const ROOM_V2: RoomArtSet = {
  id: 'room-v2',
  status: 'blockout',
  plate: { src: `${G2}/room_blockout.webp`, w: 2940, h: 1260, fallback: '/assets/images/garage/room_landscape.webp' },
  foreground: [],
  world: {
    width: 2940,
    height: 1260,
    start: { x: 1470, y: 630 },
    floor: FLOOR,
    window: { x: 2090, y: 120, w: 430, h: 520 },
    zones: [
      { id: 'entry', label: 'Entry', rect: { x: 0, y: 500, w: 380, h: 720 }, blocks: { x: 40, y: 900, w: 200, h: 60 } },
      { id: 'shelf', label: 'Shelf', rect: { x: 360, y: 240, w: 660, h: 720 }, blocks: { x: 370, y: 900, w: 640, h: 60 } },
      { id: 'archive', label: 'Archive', rect: { x: 1040, y: 220, w: 330, h: 740 }, blocks: { x: 1060, y: 900, w: 290, h: 60 } },
      { id: 'workbench', label: 'Workbench', rect: { x: 1440, y: 600, w: 320, h: 360 }, blocks: { x: 1460, y: 900, w: 280, h: 60 } },
      { id: 'mainDesk', label: 'Main desk', rect: { x: 1760, y: 320, w: 320, h: 640 }, blocks: { x: 1770, y: 900, w: 290, h: 60 } },
      { id: 'restArea', label: 'Sofa', rect: { x: 2090, y: 520, w: 520, h: 440 }, blocks: { x: 2110, y: 900, w: 380, h: 60 } },
      { id: 'tvArea', label: 'TV', rect: { x: 2610, y: 400, w: 190, h: 560 }, blocks: { x: 2630, y: 900, w: 150, h: 60 } },
      { id: 'fridgeArea', label: 'Fridge', rect: { x: 2790, y: 320, w: 150, h: 640 }, blocks: { x: 2800, y: 900, w: 130, h: 60 } },
      { id: 'centreFloor', label: 'Floor', rect: { x: 0, y: FLOOR.top, w: 2940, h: FLOOR.bottom - FLOOR.top } },
      { id: 'posterWall', label: 'Frames', rect: { x: 990, y: 226, w: 1010, h: 224 } },
      { id: 'secretDoor', label: 'Secret door', rect: { x: 880, y: 590, w: 130, h: 370 } },
    ],
    objects: [
      { id: 'outside-door', label: 'Outside door', zone: 'entry', kind: 'door', enabled: true, action: { kind: 'panel', panelId: 'outside' }, rect: { x: 40, y: 520, w: 200, h: 440 }, outline: 'arch' },
      { id: 'parcel', label: 'Parcel', zone: 'entry', kind: 'storage', enabled: true, action: { kind: 'panel', panelId: 'parcel' }, rect: { x: 250, y: 860, w: 110, h: 100 }, outline: 'rect' },
      { id: 'arcade', label: 'Arcade', zone: 'entry', kind: 'screen', enabled: true, action: { kind: 'panel', panelId: 'arcade' }, rect: { x: 370, y: 470, w: 190, h: 490 }, outline: 'rect', inMenu: true },
      { id: 'shelf', label: 'Archive cabinet', zone: 'shelf', kind: 'storage', enabled: true, action: { kind: 'panel', panelId: 'shelf' }, rect: { x: 580, y: 250, w: 280, h: 710 }, outline: 'shelf' },
      { id: 'secret-door', label: '비밀문', zone: 'secretDoor', kind: 'door', enabled: true, action: { kind: 'panel', panelId: 'archive' }, rect: { x: 885, y: 600, w: 120, h: 360 }, outline: 'rect' },
      { id: 'poster-lunai', label: 'LUNAI', zone: 'posterWall', kind: 'paper', enabled: true, action: { kind: 'project', projectId: 'lunai' }, rect: { x: 1000, y: 236, w: 110, h: 140 }, outline: 'frame', artwork: 'lunai-keyart' },
      { id: 'poster-liminal', label: 'LIMINAL', zone: 'posterWall', kind: 'paper', enabled: true, action: { kind: 'project', projectId: 'liminal' }, rect: { x: 1118, y: 256, w: 110, h: 140 }, outline: 'frame', artwork: 'liminal-keyart' },
      { id: 'poster-wormup', label: 'WORM UP!', zone: 'posterWall', kind: 'paper', enabled: true, action: { kind: 'project', projectId: 'wormup' }, rect: { x: 1236, y: 236, w: 110, h: 140 }, outline: 'frame', artwork: 'wormup-keyart' },
      { id: 'poster-lumiora', label: 'LUMIORA', zone: 'posterWall', kind: 'paper', enabled: true, action: { kind: 'project', projectId: 'lumiora' }, rect: { x: 1354, y: 256, w: 110, h: 140 }, outline: 'frame', artwork: 'lumiora-keyart' },
      { id: 'cabinet', label: 'Records', zone: 'archive', kind: 'storage', enabled: true, action: { kind: 'panel', panelId: 'cabinet' }, rect: { x: 1060, y: 720, w: 290, h: 240 }, outline: 'cabinet', inMenu: true },
      { id: 'workbench', label: 'Work in progress', zone: 'workbench', kind: 'desk', enabled: true, action: { kind: 'panel', panelId: 'building' }, rect: { x: 1460, y: 620, w: 280, h: 340 }, outline: 'rect' },
      { id: 'pc', label: 'Works', zone: 'mainDesk', kind: 'screen', enabled: true, action: { kind: 'panel', panelId: 'pc' }, rect: { x: 1770, y: 560, w: 290, h: 400 }, outline: 'monitor', inMenu: true },
      { id: 'picture-rubato', label: 'RUBATO', zone: 'mainDesk', kind: 'paper', enabled: true, action: { kind: 'project', projectId: 'rubato' }, rect: { x: 1820, y: 330, w: 170, h: 110 }, outline: 'poster', artwork: 'rubato-opera' },
      { id: 'telescope', label: 'Telescope', zone: 'restArea', kind: 'appliance', enabled: true, action: { kind: 'link', href: '/stars.html?from=telescope' }, rect: { x: 2505, y: 520, w: 95, h: 440 }, outline: 'rect', inMenu: true },
      { id: 'tv', label: 'EUNGARAGE TV', zone: 'tvArea', kind: 'screen', enabled: true, action: { kind: 'panel', panelId: 'tv' }, rect: { x: 2620, y: 420, w: 170, h: 150 }, outline: 'tv' },
      { id: 'radio', label: 'Night radio', zone: 'tvArea', kind: 'appliance', enabled: true, action: { kind: 'panel', panelId: 'radio' }, rect: { x: 2630, y: 720, w: 150, h: 150 }, outline: 'rect' },
      { id: 'fridge', label: 'Fridge', zone: 'fridgeArea', kind: 'appliance', enabled: true, action: { kind: 'panel', panelId: 'fridge' }, rect: { x: 2800, y: 340, w: 130, h: 620 }, outline: 'fridge' },
    ],
  },
  nav: {
    // Same names as the first room where the place is the same kind of place,
    // so the routines and the interactions that look points up by name keep working.
    floor: { top: 990, bottom: 1200 },
    height: 200,
    speed: 95,
    points: [
      { id: 'secret-front', x: 140, y: 1010, objectId: 'outside-door', facing: 'back', kind: 'watch' },
      { id: 'parcel-side', x: 330, y: 1040, objectId: 'parcel', facing: 'left', kind: 'watch' },
      { id: 'arcade-front', x: 465, y: 1010, objectId: 'arcade', facing: 'back', kind: 'use' },
      { id: 'shelf-front', x: 720, y: 1010, objectId: 'shelf', facing: 'back', kind: 'watch' },
      { id: 'cabinet-front', x: 1205, y: 1010, objectId: 'cabinet', facing: 'back', kind: 'watch' },
      { id: 'workbench-a', x: 1560, y: 1012, objectId: 'workbench', facing: 'front', kind: 'work' },
      { id: 'workbench-b', x: 1660, y: 1012, objectId: 'workbench', facing: 'back', kind: 'work' },
      { id: 'pc-front', x: 1915, y: 1010, objectId: 'pc', facing: 'back', kind: 'work' },
      { id: 'mid-floor', x: 1400, y: 1110 },
      { id: 'telescope-side', x: 2470, y: 1030, objectId: 'telescope', facing: 'right', kind: 'watch' },
      { id: 'tv-left', x: 2660, y: 1030, objectId: 'tv', facing: 'back', kind: 'watch' },
      { id: 'radio-side', x: 2600, y: 1060, objectId: 'radio', facing: 'right', kind: 'watch' },
      { id: 'fridge-front', x: 2850, y: 1020, objectId: 'fridge', facing: 'front', kind: 'use' },
      { id: 'right-floor', x: 2380, y: 1150 },
      { id: 'behind-left', x: 1000, y: 1000 },
    ],
    sits: [
      { id: 'sofa-left', x: 2200, y: 1000, facing: 'front', weight: 3 },
      { id: 'sofa-right', x: 2400, y: 1000, facing: 'front', weight: 3 },
      { id: 'rug', x: 1300, y: 1140, facing: 'front', weight: 2 },
      // The cat's cushion: REVEN's home and the routines' 'big-cushion' (same name as the current room).
      { id: 'big-cushion', x: 880, y: 1080, facing: 'right', weight: 2 },
    ],
    obstacles: [],
  },
  // The sofa's back: someone sitting on it is behind its front edge.
  occluders: [],
  mobileCrop: { focusX: 0.5, minVisible: 0.42 },
  doorway: `${G2}/room_blockout.webp`,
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
