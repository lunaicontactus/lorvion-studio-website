/**
 * The garage as a place, not a picture.
 *
 * The room is a painted panorama larger than the screen — 3600x1200 in
 * landscape, 1100x2619 stacked in portrait — and the camera moves inside it.
 * Every rectangle below was read off that artwork with a percentage grid, so a
 * hit area sits on the thing it belongs to rather than near it.
 *
 * Nothing is drawn twice: the PC, TV, fridge, posters and secret door are all
 * painted into the room, so the objects here are hit areas over them. The
 * keyed cut-outs of the same furniture are used inside the panels, where they
 * read as the object you just touched.
 *
 * `enabled` is the whole switch for a thing: false means it is in the room and
 * says so when touched, but has nothing behind it yet. Turning one on is a
 * one-word change here plus the interaction it names.
 */
import type { WorldLayout } from '@/types/world'
import { L } from '@/systems/i18n'
import { ROOM_V2, activeRoomV2 } from '@/data/roomArt'

/** The 2.0 room's set is in use (`?room=v2`): src/data/roomArt.ts. */
const V2 = activeRoomV2()

const ART = '/assets/images/garage'

export const DESKTOP_WORLD: WorldLayout = {
  width: 3600,
  height: 1200,
  start: { x: 1800, y: 600 },
  floor: { top: 900, bottom: 1130 },
  window: { x: 1440, y: 156, w: 576, h: 360 },
  zones: [
    { id: 'entry', label: 'Entry', rect: { x: 3100, y: 900, w: 500, h: 230 } },
    { id: 'posterWall', label: 'Poster wall', rect: { x: 430, y: 300, w: 860, h: 340 } },
    { id: 'archive', label: 'Archive', rect: { x: 660, y: 690, w: 250, h: 220 }, blocks: { x: 660, y: 699, w: 250, h: 201 } },
    { id: 'shelf', label: 'Shelf', rect: { x: 90, y: 50, w: 300, h: 600 }, blocks: { x: 90, y: 380, w: 300, h: 460 } },
    { id: 'mainDesk', label: 'Main desk', rect: { x: 1300, y: 560, w: 940, h: 340 }, blocks: { x: 1320, y: 760, w: 900, h: 140 } },
    { id: 'centreFloor', label: 'Centre floor', rect: { x: 1300, y: 930, w: 1200, h: 200 } },
    { id: 'workbench', label: 'Workbench', rect: { x: 2030, y: 270, w: 270, h: 360 } },
    { id: 'restArea', label: 'Rest area', rect: { x: 180, y: 900, w: 900, h: 230 }, blocks: { x: 300, y: 880, w: 620, h: 120 } },
    { id: 'tvArea', label: 'TV', rect: { x: 2660, y: 560, w: 320, h: 340 }, blocks: { x: 2660, y: 760, w: 320, h: 140 } },
    { id: 'fridgeArea', label: 'Fridge', rect: { x: 2330, y: 300, w: 260, h: 620 }, blocks: { x: 2330, y: 700, w: 260, h: 220 } },
    { id: 'secretDoor', label: 'Secret door', rect: { x: 3170, y: 520, w: 270, h: 400 }, blocks: { x: 3170, y: 520, w: 270, h: 400 } },
  ],
  objects: [
    // Read off the panorama with a rectangle overlay, then checked against it.
    { id: 'shelf', label: 'Archive cabinet', zone: 'shelf', kind: 'storage', enabled: true, action: { kind: 'panel', panelId: 'shelf' }, rect: { x: 244, y: 205, w: 171, h: 412 }, outline: 'shelf' },
    // The four works hang in felt frames (src/data/wallFrames.ts). `rect` is
    // the whole frame, ornament to name plate; `painted` is the painted poster
    // it hangs over, measured off the plate at 2x, which the frame's body
    // covers. One hanging line for the four: the same body top, each centred
    // on its painted poster.
    { id: 'poster-lunai', label: 'LUNAI', zone: 'posterWall', kind: 'paper', enabled: true, action: { kind: 'project', projectId: 'lunai' }, rect: { x: 435, y: 324, w: 201, h: 348 }, painted: { x: 452, y: 347, w: 178, h: 286 }, outline: 'frame', artwork: 'lunai-keyart' },
    { id: 'poster-liminal', label: 'LIMINAL', zone: 'posterWall', kind: 'paper', enabled: true, action: { kind: 'project', projectId: 'liminal' }, rect: { x: 648, y: 320, w: 195, h: 349 }, painted: { x: 650, y: 347, w: 185, h: 286 }, outline: 'frame', artwork: 'liminal-keyart' },
    { id: 'poster-wormup', label: 'WORM UP!', zone: 'posterWall', kind: 'paper', enabled: true, action: { kind: 'project', projectId: 'wormup' }, rect: { x: 856, y: 321, w: 200, h: 352 }, painted: { x: 860, y: 350, w: 191, h: 285 }, outline: 'frame', artwork: 'wormup-keyart' },
    // The fourth painted poster is tall, so it takes the tall piece: LUMIORA.
    { id: 'poster-lumiora', label: 'LUMIORA', zone: 'posterWall', kind: 'paper', enabled: true, action: { kind: 'project', projectId: 'lumiora' }, rect: { x: 1070, y: 319, w: 204, h: 357 }, painted: { x: 1075, y: 350, w: 191, h: 288 }, outline: 'frame', artwork: 'lumiora-keyart' },
    // RUBATO's opera house is 16:9, and a 16:9 picture in a tall poster's
    // place is a picture floating in paper. It hangs in the wooden landscape
    // frame painted over the television instead (measured: 2788–2962 ×
    // 410–516), which is the shape it already is.
    { id: 'picture-rubato', label: 'RUBATO', zone: 'tvArea', kind: 'paper', enabled: true, action: { kind: 'project', projectId: 'rubato' }, rect: { x: 2788, y: 410, w: 174, h: 106 }, outline: 'poster', artwork: 'rubato-opera' },
    { id: 'cabinet', label: 'Records', zone: 'archive', kind: 'storage', enabled: true, action: { kind: 'panel', panelId: 'cabinet' }, rect: { x: 850, y: 761, w: 143, h: 130 }, outline: 'cabinet', inMenu: true },
    { id: 'pc', label: 'Works', zone: 'mainDesk', kind: 'screen', enabled: true, action: { kind: 'panel', panelId: 'pc' }, rect: { x: 1462, y: 563, w: 233, h: 200 }, outline: 'monitor', inMenu: true },
    { id: 'workbench', label: 'Work in progress', zone: 'workbench', kind: 'desk', enabled: true, action: { kind: 'panel', panelId: 'building' }, rect: { x: 2048, y: 256, w: 274, h: 344 }, outline: 'rect', inMenu: true },
    { id: 'fridge', label: 'Fridge', zone: 'fridgeArea', kind: 'appliance', enabled: true, action: { kind: 'panel', panelId: 'fridge' }, rect: { x: 2344, y: 565, w: 252, h: 412 }, outline: 'fridge' },
    { id: 'tv', label: 'EUNGARAGE TV', zone: 'tvArea', kind: 'screen', enabled: true, action: { kind: 'panel', panelId: 'tv' }, rect: { x: 2680, y: 585, w: 305, h: 203 }, outline: 'tv', inMenu: true },
    { id: 'outside-door', label: 'Outside door', zone: 'secretDoor', kind: 'door', enabled: true, action: { kind: 'panel', panelId: 'outside' }, rect: { x: 3212, y: 603, w: 210, h: 372 }, outline: 'arch' },
    // Not in the painting: the radio, on the floor at the end of NUNU's rug,
    // where somebody lying on the cushion can reach the dial. The cut-out is
    // the garage's own felt radio (garage/radio.webp, 560×493); 116×102 keeps
    // that shape. Its base line is on the walkway, so passers go in front.
    { id: 'radio', label: 'Night radio', zone: 'restArea', kind: 'appliance', enabled: true, action: { kind: 'panel', panelId: 'radio' }, rect: { x: 1258, y: 978, w: 116, h: 102 }, art: `${ART}/radio.webp`, inMenu: true },
    // Not in the painting: the week's parcel, put down between the television
    // and the door mat. Its base line is below the walkway (the crew's feet
    // stop at 1075), so anyone passing goes behind it. 130 x 108 keeps the
    // cut-out's own 520:431, and both states share that canvas.
    { id: 'parcel', label: 'Parcel', zone: 'entry', kind: 'storage', enabled: true, action: { kind: 'panel', panelId: 'parcel' }, rect: { x: 3030, y: 1004, w: 130, h: 108 }, art: `${ART}/prop_parcel_closed.webp`, artOpen: `${ART}/prop_parcel_open.webp` },
    // The secret door (PHASE 11): the lower cabinet of the bookcase, under
    // the shelf. Painted as a cabinet, and it stays one until the three games
    // each have a star; then it is a door (src/systems/secret.ts). Nothing
    // new is drawn — the plate's own pixels move.
    { id: 'secret-door', label: L('비밀문', 'Secret door'), zone: 'shelf', kind: 'door', enabled: true, action: { kind: 'panel', panelId: 'archive' }, rect: { x: 246, y: 628, w: 168, h: 214 }, outline: 'rect' },
  ],
}

export const MOBILE_WORLD: WorldLayout = {
  width: 1100,
  height: 2619,
  start: { x: 550, y: 700 },
  // Two walkable strips: the middle floor and the bottom one. The wall
  // between them is blocked, so nobody strolls up the plaster.
  floor: { top: 1547, bottom: 2570 },
  window: { x: 300, y: 1720, w: 300, h: 230 },
  zones: [
    { id: 'posterWall', label: 'Poster wall', rect: { x: 330, y: 240, w: 720, h: 200 } },
    { id: 'shelf', label: 'Shelf', rect: { x: 60, y: 110, w: 240, h: 460 } },
    { id: 'archive', label: 'Archive', rect: { x: 350, y: 555, w: 220, h: 160 } },
    { id: 'restArea', label: 'Rest area', rect: { x: 150, y: 1560, w: 500, h: 130 }, blocks: { x: 150, y: 1560, w: 340, h: 90 } },
    { id: 'mainDesk', label: 'Main desk', rect: { x: 400, y: 1560, w: 500, h: 130 } },
    { id: 'workbench', label: 'Workbench', rect: { x: 820, y: 1110, w: 160, h: 270 } },
    { id: 'centreFloor', label: 'Centre floor', rect: { x: 150, y: 2460, w: 800, h: 110 } },
    { id: 'fridgeArea', label: 'Fridge', rect: { x: 260, y: 2100, w: 160, h: 360 } },
    { id: 'tvArea', label: 'TV', rect: { x: 490, y: 2160, w: 190, h: 300 } },
    { id: 'secretDoor', label: 'Secret door', rect: { x: 830, y: 2110, w: 160, h: 340 } },
    // The plaster between the two floors is not walkable.
    { id: 'entry', label: 'Wall', rect: { x: 0, y: 1700, w: 1100, h: 740 }, blocks: { x: 0, y: 1700, w: 1100, h: 740 } },
  ],
  objects: [
    // The painted bookcase runs higher than this; the spot reaches up it far
    // enough to be a fingertip tall, since the LUNAI frame beside it leaves no
    // room for padding sideways.
    { id: 'shelf', label: 'Archive cabinet', zone: 'shelf', kind: 'storage', enabled: true, action: { kind: 'panel', panelId: 'shelf' }, rect: { x: 172, y: 322, w: 128, h: 128 }, outline: 'shelf' },
    { id: 'poster-lunai', label: 'LUNAI', zone: 'posterWall', kind: 'paper', enabled: true, action: { kind: 'project', projectId: 'lunai' }, rect: { x: 305, y: 223, w: 149, h: 257 }, painted: { x: 320, y: 240, w: 127, h: 212 }, outline: 'frame', artwork: 'lunai-keyart' },
    { id: 'poster-liminal', label: 'LIMINAL', zone: 'posterWall', kind: 'paper', enabled: true, action: { kind: 'project', projectId: 'liminal' }, rect: { x: 460, y: 220, w: 144, h: 258 }, painted: { x: 462, y: 240, w: 134, h: 212 }, outline: 'frame', artwork: 'liminal-keyart' },
    { id: 'poster-wormup', label: 'WORM UP!', zone: 'posterWall', kind: 'paper', enabled: true, action: { kind: 'project', projectId: 'wormup' }, rect: { x: 611, y: 221, w: 148, h: 261 }, painted: { x: 616, y: 242, w: 139, h: 212 }, outline: 'frame', artwork: 'wormup-keyart' },
    { id: 'poster-lumiora', label: 'LUMIORA', zone: 'posterWall', kind: 'paper', enabled: true, action: { kind: 'project', projectId: 'lumiora' }, rect: { x: 772, y: 220, w: 151, h: 263 }, painted: { x: 776, y: 242, w: 140, h: 213 }, outline: 'frame', artwork: 'lumiora-keyart' },
    // The landscape frame over the portrait television (579–699 × 2020–2090),
    // taken up to its hanging hook at 2012: the television below limits the
    // hit padding, and 70 units tall is 42px on a 390 phone — short of a finger.
    { id: 'picture-rubato', label: 'RUBATO', zone: 'tvArea', kind: 'paper', enabled: true, action: { kind: 'project', projectId: 'rubato' }, rect: { x: 579, y: 2012, w: 120, h: 78 }, outline: 'poster', artwork: 'rubato-opera' },
    // The painted drawers run on below this; the spot reaches ten units further
    // down them so it is a fingertip tall with the LUNAI frame's plate above it.
    { id: 'cabinet', label: 'Records', zone: 'archive', kind: 'storage', enabled: true, action: { kind: 'panel', panelId: 'cabinet' }, rect: { x: 424, y: 522, w: 142, h: 92 }, outline: 'cabinet', inMenu: true },
    { id: 'pc', label: 'Works', zone: 'mainDesk', kind: 'screen', enabled: true, action: { kind: 'panel', panelId: 'pc' }, rect: { x: 439, y: 1251, w: 158, h: 135 }, outline: 'monitorPortrait', inMenu: true },
    { id: 'workbench', label: 'Work in progress', zone: 'workbench', kind: 'desk', enabled: true, action: { kind: 'panel', panelId: 'building' }, rect: { x: 831, y: 1152, w: 169, h: 147 }, outline: 'rect', inMenu: true },
    { id: 'fridge', label: 'Fridge', zone: 'fridgeArea', kind: 'appliance', enabled: true, action: { kind: 'panel', panelId: 'fridge' }, rect: { x: 276, y: 2121, w: 158, h: 306 }, outline: 'fridge' },
    { id: 'tv', label: 'EUNGARAGE TV', zone: 'tvArea', kind: 'screen', enabled: true, action: { kind: 'panel', panelId: 'tv' }, rect: { x: 508, y: 2138, w: 190, h: 147 }, outline: 'tv', inMenu: true },
    { id: 'outside-door', label: 'Outside door', zone: 'secretDoor', kind: 'door', enabled: true, action: { kind: 'panel', panelId: 'outside' }, rect: { x: 862, y: 2149, w: 129, h: 270 }, outline: 'arch' },
    // The radio beside the rest-area rug on the middle floor.
    { id: 'radio', label: 'Night radio', zone: 'restArea', kind: 'appliance', enabled: true, action: { kind: 'panel', panelId: 'radio' }, rect: { x: 405, y: 1566, w: 76, h: 67 }, art: `${ART}/radio.webp`, inMenu: true },
    // The lower floor has no walkway in portrait, so the parcel only has to
    // clear the television stand and the mat. 150 wide is 53px at 390.
    { id: 'parcel', label: 'Parcel', zone: 'centreFloor', kind: 'storage', enabled: true, action: { kind: 'panel', panelId: 'parcel' }, rect: { x: 655, y: 2436, w: 150, h: 124 }, art: `${ART}/prop_parcel_closed.webp`, artOpen: `${ART}/prop_parcel_open.webp` },
    // The bookcase's lower cabinet, as above.
    { id: 'secret-door', label: L('비밀문', 'Secret door'), zone: 'shelf', kind: 'door', enabled: true, action: { kind: 'panel', panelId: 'archive' }, rect: { x: 142, y: 474, w: 148, h: 118 }, outline: 'rect' },
  ],
}

/**
 * Placed on the floor, not in the painting, and not a hit area: the cup of
 * noodles beside the rug. `y` is the base line, which is what sorts it
 * against the crew — somebody sitting on the rug is behind it, somebody
 * walking along the front of the room is in front of it.
 */
export const DECOR: Readonly<Record<'landscape' | 'portrait', readonly { readonly art: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number }[]>> = V2 ? { landscape: [], portrait: [] } : {
  landscape: [
    { art: `${ART}/prop_cup_ramen_open.webp`, x: 1384, y: 1078, w: 44, h: 55 },
  ],
  portrait: [
    { art: `${ART}/prop_cup_ramen_open.webp`, x: 462, y: 1672, w: 40, h: 50 },
  ],
}

/**
 * What the label under the pointer says. Korean, because the visitor is: the
 * aria-labels above stay as they are for the tests and the screen readers
 * that already know them. One line per thing, naming what it opens.
 */
export const CAPTIONS: Readonly<Record<string, string>> = V2 ? {} /* the 2.0 room's labels are its objects' own (src/data/roomArt.ts) */ : {
  pc: L('PC · 작품 라이브러리', 'PC · the works library'),
  workbench: L('작업대 · 만드는 중', 'Workbench · in the making'),
  tv: L('TV · 채널 돌리기', 'TV · flip the channels'),
  radio: L('라디오 · 소리', 'Radio · sound'),
  fridge: L('냉장고 · 오늘의 냉장고', 'Fridge · today’s fridge'),
  cabinet: L('캐비닛 · 기록', 'Cabinet · records'),
  shelf: L('진열장 · 작업 기록', 'Display shelf · work records'),
  'outside-door': L('바깥문', 'Outside door'),
  'secret-door': L('비밀문', 'Secret door'),
  parcel: L('택배 · 열어 보기', 'Parcel · open it'),
  'poster-lunai': 'LUNAI',
  'poster-liminal': 'LIMINAL',
  'poster-wormup': 'WORM UP!',
  'poster-lumiora': 'LUMIORA',
  'picture-rubato': 'RUBATO',
  arcade: L('아케이드 · 미니게임룸', 'Arcade · mini games'),
  telescope: L('망원경 · 별빛 서버', 'Telescope · starlight server'),
}

/** The painted room behind everything, one plate per orientation. */
export const ROOM_ART: { readonly landscape: { readonly src: string; readonly w: number; readonly h: number }; readonly portrait: { readonly src: string; readonly w: number; readonly h: number } } = V2
  // One wide painting for the 2.0 room: a phone pans across it.
  ? { landscape: { src: ROOM_V2.plate.src, w: ROOM_V2.plate.w, h: ROOM_V2.plate.h }, portrait: { src: ROOM_V2.plate.src, w: ROOM_V2.plate.w, h: ROOM_V2.plate.h } }
  : {
    landscape: { src: `${ART}/room_landscape.webp`, w: 3600, h: 1200 },
    portrait: { src: `${ART}/room_portrait.webp`, w: 1100, h: 2619 },
  }

/** Keyed cut-outs of the same furniture, shown inside the panel it opens. */
export const OBJECT_ART: Record<string, string> = {
  pc: `${ART}/pc.webp`,
  workbench: `${ART}/workbench.webp`,
  cabinet: `${ART}/cabinet.webp`,
  tv: `${ART}/tv.webp`,
  'outside-door': `${ART}/secret_door.webp`,
  radio: `${ART}/radio.webp`,
  fridge: `${ART}/fridge.webp`,
  shelf: `${ART}/archive_cabinet.webp`,
}

export function worldFor(portrait: boolean): WorldLayout {
  if (V2) return ROOM_V2.world
  return portrait ? MOBILE_WORLD : DESKTOP_WORLD
}
