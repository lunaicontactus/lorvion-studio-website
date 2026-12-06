/**
 * The garage: a room larger than the window you look at it through.
 *
 * The world is a fixed coordinate space (see src/data/world.ts). The camera
 * moves inside it — drag, arrows, WASD, wheel — and everything in the room is
 * positioned from the same coordinates, so a hit area can never drift off the
 * thing it belongs to, whatever the window does.
 *
 * The room itself is one painted plate per orientation (src/data/world.ts).
 * The objects below are hit regions over furniture that is already in that
 * painting — they draw no furniture of their own, and the only thing they show
 * is an outline tracing the object under the pointer.
 */
import { readSettings } from '@/systems/settings'
import { Camera } from '@/systems/camera'
import { worldFor, ROOM_ART, CAPTIONS, DECOR } from '@/data/world'
import { loadImage } from '@/systems/assets'
import { depthOf, occludersFor } from '@/data/occlusion'
import { BITS, BROOM_ZONES, BROOM_ZONES_PORTRAIT, LIGHTS, LIGHTS_PORTRAIT, SKY, STARS, STEAM, STEAM_PORTRAIT, TV_SCREEN, TV_SCREEN_PORTRAIT } from '@/data/ambience'
import { ATTENTION, Ambient } from '@/systems/ambient'
import { Broom, BROOM_EVERY, BROOM_MS, BROOM_NOT_BEFORE } from '@/systems/broom'
import { Footsteps } from '@/systems/footsteps'
import { OUTLINE_PATHS, HIT_PADDING } from '@/data/outlines'
import { ticker } from '@/systems/tick'
import { motion } from '@/systems/motion'
import { audio } from '@/systems/audio'
import { save } from '@/systems/storage'
import { log } from '@/systems/log'
import { artworkById, wallSrc, aspectOf } from '@/data/artwork'
import { activeRoomV2 } from '@/data/roomArt'
import type { Artwork } from '@/data/artwork'
import { wallFrameFor } from '@/data/wallFrames'
import type { WallFrame } from '@/data/wallFrames'
import { getProject } from '@/data/projects'
import { mountNpc, npcAllowed, seededRandom, type NpcHandle } from '@/scenes/npc'
import { Crowd, type CrowdMember } from '@/systems/crowd'
import { Stage, OPENING_CAST } from '@/systems/stage'
import { Faces } from '@/systems/faces'
import { CrewInteractions } from '@/systems/interactions'
import { DialogueDirector } from '@/systems/dialogue'
import { pointNamed, navFor } from '@/data/navigation'

/** The wooden frame's own edge, in world units. */
const WOOD_EDGE = 6

/**
 * Hang a real piece of the studio's work over the painted thing in its place.
 *
 * The four main works go in felt frames (hangFrame); RUBATO's wide opera
 * house goes in the wooden frame painted over the television (hangWood).
 * Either way the picture is its own shape, never cropped, and whatever holds
 * it covers the painted picture underneath so nothing painted peeks out.
 *
 * Everything is in world units; the camera scales the room.
 */
function hangPrint(obj: { rect: { w: number; h: number }; artwork?: string }, padL: number, padT: number): HTMLElement | null {
  const piece = obj.artwork ? artworkById(obj.artwork) : undefined
  if (!piece) return null
  // The painted pastel garage (room-v2): every piece in a cream print with a
  // pink edge, pinned to the ribbon — the felt and wood frames were cut for
  // the first room and read as dark brown boxes on the pastel wall (11-26).
  if (activeRoomV2()) return hangWood(piece, obj.rect, padL, padT, 'pastel')
  if (piece.mount === 'frame') {
    const frame = wallFrameFor(piece.id)
    return frame ? hangFrame(piece, frame, obj.rect, padL, padT) : null
  }
  return hangWood(piece, obj.rect, padL, padT)
}

/** Show a sheet only once every picture in it has arrived. */
function whenLoaded(sheet: HTMLElement, imgs: readonly HTMLImageElement[]): void {
  // Before that, a frame alone would show as an empty box on the wall for the
  // first moment of a visit — the painted poster underneath is the right thing
  // to show until the real one is here.
  let waiting = imgs.length
  const one = (): void => {
    waiting -= 1
    if (waiting <= 0) sheet.classList.add('is-in')
  }
  for (const img of imgs) {
    if (img.complete && img.naturalWidth > 0) one()
    else {
      img.addEventListener('load', one, { once: true })
      img.addEventListener('error', one, { once: true })
    }
  }
}

/**
 * A felt frame, as the studio's own painting of this wall hangs it: the
 * frame cut-out on top, its window open, and the key art behind the window
 * at its own shape. Where the picture is narrower than the window, the rest
 * is felt (the mount); the picture is never stretched or cut to fill it.
 * `rect` is the whole frame, ornament to name plate.
 */
function hangFrame(piece: Artwork, frame: WallFrame, rect: { w: number; h: number }, padL: number, padT: number): HTMLElement {
  const sheet = document.createElement('span')
  sheet.className = 'frame'
  sheet.dataset['artwork'] = piece.id
  sheet.dataset['mount'] = piece.mount
  if (frame.fill) sheet.dataset['fill'] = String(frame.fill.y)
  sheet.setAttribute('aria-hidden', 'true')
  // The felt below the ornament, as fractions of the frame: what has to cover
  // the painted poster underneath (checked in e2e/gallery.spec.ts).
  sheet.dataset['body'] = [frame.body.x, frame.body.y, frame.body.w, frame.body.h].join(' ')
  Object.assign(sheet.style, { left: `${padL}px`, top: `${padT}px`, width: `${rect.w}px`, height: `${rect.h}px` })

  // The window, a unit bigger all round than the hole so the felt's lip
  // laps over the mount's edge rather than leaving a hairline of wall.
  const lip = 1
  const win = {
    x: frame.win.x * rect.w - lip, y: frame.win.y * rect.h - lip,
    w: frame.win.w * rect.w + lip * 2, h: frame.win.h * rect.h + lip * 2,
  }
  const mount = document.createElement('span')
  mount.className = 'frame__mount'
  Object.assign(mount.style, {
    left: `${win.x}px`, top: `${win.y}px`, width: `${win.w}px`, height: `${win.h}px`, background: frame.mat,
  })
  // Contain: the largest box at the picture's own shape that fits the window
  // — or, for a frame that asks to be filled, the smallest that covers it.
  const aspect = aspectOf(piece)
  let w = win.w
  let h = w / aspect
  if (frame.fill ? h < win.h : h > win.h) {
    h = win.h
    w = h * aspect
  }
  if (frame.fill?.max !== undefined && h > win.h / (1 - frame.fill.max)) {
    h = win.h / (1 - frame.fill.max)
    w = h * aspect
  }
  const img = document.createElement('img')
  img.className = 'frame__img'
  img.src = wallSrc(piece)
  img.alt = ''
  img.decoding = 'async'
  Object.assign(img.style, {
    left: `${(win.w - w) / 2}px`,
    top: `${frame.fill ? (win.h - h) * frame.fill.y : (win.h - h) / 2}px`,
    width: `${w}px`, height: `${h}px`,
  })
  mount.append(img)

  const felt = document.createElement('img')
  felt.className = 'frame__felt'
  felt.src = frame.src
  felt.alt = ''
  felt.decoding = 'async'
  sheet.append(mount, felt)
  whenLoaded(sheet, [img, felt])
  return sheet
}

/**
 * The wooden landscape frame: the picture plus an even wooden edge, sized to
 * cover the painted frame underneath — the smallest box at the picture's own
 * aspect at least as big as the painted one both ways. The name goes on a
 * small memo pinned over its corner.
 */
function hangWood(piece: Artwork, rect: { w: number; h: number }, padL: number, padT: number, look?: 'pastel'): HTMLElement {
  const project = getProject(piece.projectId)
  const edge = WOOD_EDGE
  const bleed = 4
  const needW = rect.w + bleed * 2
  const needH = rect.h + bleed * 2
  const aspect = aspectOf(piece)
  let imgH = needH - edge * 2
  let imgW = imgH * aspect
  if (imgW + edge * 2 < needW) {
    imgW = needW - edge * 2
    imgH = imgW / aspect
  }
  imgW = Math.round(imgW)
  imgH = Math.round(imgH)
  const w = imgW + edge * 2
  const h = imgH + edge * 2

  const sheet = document.createElement('span')
  sheet.className = `print print--${look ?? piece.mount}`
  sheet.dataset['artwork'] = piece.id
  sheet.dataset['mount'] = piece.mount
  sheet.dataset['aspect'] = aspect.toFixed(4)
  sheet.setAttribute('aria-hidden', 'true')
  Object.assign(sheet.style, {
    left: `${padL + Math.round((rect.w - w) / 2)}px`,
    top: `${padT + Math.round((rect.h - h) / 2)}px`,
    width: `${w}px`, height: `${h}px`,
    transform: `rotate(${piece.tilt}deg)`,
  })
  // A custom property: Object.assign on style silently drops these.
  sheet.style.setProperty('--edge', `${edge}px`)

  const img = document.createElement('img')
  img.className = 'print__img'
  img.src = wallSrc(piece)
  img.alt = ''
  img.decoding = 'async'
  Object.assign(img.style, { left: `${edge}px`, top: `${edge}px`, width: `${imgW}px`, height: `${imgH}px` })
  sheet.append(img)
  whenLoaded(sheet, [img])

  const memo = document.createElement('span')
  memo.className = 'print__memo'
  memo.textContent = project?.title ?? ''
  Object.assign(memo.style, {
    fontSize: `${Math.max(8, Math.min(15, Math.round(Math.min(w, h * 0.7) * 0.075)))}px`,
  })
  sheet.append(memo)
  return sheet
}

/** How many of them live in the portrait room. See the note where it is used. */
const PHONE_CREW = 3
/**
 * How many are on the floor at once. The rest are off the edge of the plate
 * and take turns coming in (src/systems/stage.ts). Five on a desk (2.0: the
 * six small mochi all open the room, then one at a time is out on an errand);
 * two on a phone held upright, where the whole strip is in view.
 */
const ON_STAGE = { landscape: 5, portrait: 2 }

/** Which light comes on in the room while the visitor has a thing open. */
const REACT_LIGHT: Readonly<Record<string, string>> = {
  pc: 'pc', tv: 'tv', fridge: 'fridge', radio: 'radio', cabinet: 'cabinet', 'outside-door': 'moon',
}

/**
 * Depth (PHASE 6). The plate is the middle distance and moves with the
 * camera; the sky through the window is behind it and moves a little less,
 * the things standing on the boards are in front and move a little more.
 * Fractions of the camera's distance from the middle of the room, so at
 * the far wall of a desk-sized view they come to about a dozen pixels and
 * nowhere near a lurch. Halved on a phone held upright, where the room is
 * a strip; nearly off on one held sideways, where the view is already most
 * of the room; off entirely for anyone who asked for less motion.
 */
const PARALLAX = { bg: 0.022, fg: 0.012 }

/** How tall the broom stands, in world units: a little over a dokkaebi. */
// Smaller than a dokkaebi standing up, so it never reads as one of the cast.
const BROOM_HEIGHT = { landscape: 148, portrait: 136 }
import { CHARACTERS } from '@/data/characters'
import { closeCrewMenu, openCrewMenu } from '@/ui/crewMenu'
import { mountCarry, nearestOk, placeOk } from '@/scenes/carry'
import { loadLines, loadedTalks } from '@/data/lineBook'
import type { StickerId } from '@/systems/stickers'

/** Which sticker talking to (or, for the cat, petting) each of the crew gives. */
const CREW_STICKER: Readonly<Record<string, StickerId>> = {
  momo: 'momo-pin', nunu: 'nunu-goggles', ruki: 'ruki-note', poko: 'poko-ribbon', yomi: 'yomi-cassette', reven: 'reven-paw',
}
import { spritesFor } from '@/data/sprites'
import type { WorldLayout, WorldObject } from '@/types/world'
import { L } from '@/systems/i18n'

export interface GarageHandle {
  /** Everybody in the room. */
  readonly crew: readonly NpcHandle[]
  /** The first of them. Kept for the callers and tests that only ever needed
   *  one, from when there only was one. */
  readonly npc: NpcHandle | null
  /** Stop reacting while a panel is open, so the room does not slide behind it. */
  setPaused(v: boolean): void
  /**
   * A game covers the whole screen: nobody in the room is in shot. The crew go on living (they
   * think, walk and keep their places, as when the camera is elsewhere); only their drawing waits,
   * and catches up in one write when the room is uncovered.
   */
  setCovered(v: boolean): void
  /** Fast travel: put an object in the middle of the view. */
  focusObject(id: string): void
  /** Put the camera back where the visitor had left it. */
  restoreCamera(): void
  /**
   * Which game the monitor is showing, or null. The room takes that game's
   * light while it is up: a wash over the whole plate, and for LIMINAL the
   * glow under the locked door. Nothing moves; only the light changes.
   */
  setWorld(world: string | null): void
  /** Open or shut a two-state thing (the parcel) from outside the room. */
  setThingOpen(id: string, open: boolean): void
  /**
   * The thing is being used by the visitor: it lights up in the room (the
   * monitor's spill, the tube's flicker, the fridge's inside, the radio's
   * dial) and stays lit until they are done. Separate from the room's own
   * ambient flickers, which may come and go underneath.
   */
  reactObject(id: string, on: boolean): void
  /** The visitor opened this: somebody near may look over (PHASE E). */
  crewNotice(id: string): string | null
  /** Where a thing is on screen right now, for whatever grows out of it. */
  screenRectOf(id: string): DOMRect | null
  /**
   * The door in the bookcase (PHASE 11): how far the three games have got,
   * whether it is open, and — once — the moment it opens: starlight through
   * the seam, the cabinet's face giving a little, the sound.
   */
  setSecret(state: { readonly have: number; readonly need: number; readonly unlocked: boolean }, celebrate: boolean): void
  /** Touched while locked: the seam shows for a moment. No message. */
  hintSecret(): void
  /** A star just earned: a look at the door, the new socket lighting, back. */
  glanceSecret(): void
  readonly world: WorldLayout
  destroy(): void
}

export interface GarageOptions {
  /** Asked to leave by the door. */
  readonly onExit?: () => void
  /** A thing was touched; the host decides what panel that means. */
  readonly onObject?: (object: WorldObject) => void
  /**
   * Something in the room moved by itself. The room says what, and whoever
   * is listening decides whether it is worth anybody walking over to look.
   */
  readonly onAmbient?: (eventId: string) => void
}

/** World units per second under the keyboard. */
const KEY_PAN = 620

/** How long a tapped object stays outlined, in milliseconds. */
const MIN_PRESS = 150

/** The smallest a thing may be on screen before its hit area is grown, in CSS px. */
const MIN_TOUCH = 44

/** However small a thing is, its hit area stops growing here, in world units. */
const MAX_HIT_PADDING = 90

export function mountGarage(root: ParentNode = document, opts: GarageOptions = {}): GarageHandle | null {
  const scene = root.querySelector<HTMLElement>('[data-garage]')
  if (!scene) return null

  const stage = scene.querySelector<HTMLElement>('[data-garage-stage]')
  const roomEl = scene.querySelector<HTMLElement>('[data-garage-room]')
  // Styles that belong to the painted pastel room only (src/styles/garage.css).
  if (roomEl && activeRoomV2()) roomEl.dataset['roomArt'] = 'room-v2'
  if (!stage || !roomEl) return null

  // The crew are off. Not hidden — never constructed: no spawn, no wander, no
  // timers, no listeners, and none of their collision boxes in the room. The
  // renderer that drew them was deleted; git history is where it lives now.

  const off: (() => void)[] = []
  const timers = new Set<ReturnType<typeof setTimeout>>()
  const later = (fn: () => void, ms: number): void => {
    const t = setTimeout(() => {
      timers.delete(t)
      fn()
    }, ms)
    timers.add(t)
  }
  const camera = new Camera(motion.reduced ? 1 : 0.16)
  let crew: NpcHandle[] = []
  /** Stops the camera's drag; set once the drag code below exists. */
  let cancelPan: () => void = () => undefined
  // Carrying one of the crew somewhere else (src/scenes/carry.ts).
  const carry = mountCarry({
    scene, room: roomEl,
    world: () => world,
    nav: () => navFor(world.height > world.width),
    crew: () => crew,
    cancelPan: () => cancelPan(),
    paused: () => paused,
    view: () => ({ x0: camera.viewX, x1: camera.viewX + viewW }),
  })
  let crowd: Crowd | null = null
  let cast: Stage | null = null
  let faces: Faces | null = null
  let scenes: CrewInteractions | null = null
  /** Which line each of them says, and the conversations between them. */
  let dialogue: DialogueDirector | null = null
  /** The last scene written onto the room, so it is written only on change. */
  let shownScene = ''
  /** Where the visitor was looking before an object took the camera. */
  let parked: { x: number; y: number } | null = null
  /** Things with two states that have been opened. Kept across a rebuild on rotation. */
  const opened = new Set<string>()
  /**
   * A thing with two states (the parcel), set open or shut — from its own
   * toggle, or from the panel that shows what is in it. Opening the parcel
   * brings whoever is nearest and free over to see.
   */
  const setOpen = (id: string, now: boolean): void => {
    const obj = world.objects.find((o) => o.id === id)
    if (!obj) return
    if (now) opened.add(id)
    else opened.delete(id)
    const el = roomEl.querySelector<HTMLElement>(`[data-object="${id}"]`)
    el?.classList.toggle('is-open', now)
    // A pressed state only where the thing is a switch; the parcel opens a
    // panel now, and a dialog button is not a toggle.
    if (obj.action.kind === 'toggle') el?.setAttribute('aria-pressed', String(now))
    if (now && id === 'parcel') {
      const spot = navFor(world.height > world.width).points.find((p) => p.objectId === 'parcel')
      if (spot) {
        const cx = obj.rect.x + obj.rect.w / 2
        const free = crew
          .filter((c) => !c.away && (c.state === 'IDLE' || c.state === 'LOOK' || c.state === 'CHOOSE_TARGET' || c.state === 'INTERACT'))
          .sort((a, b) => Math.abs(a.at.x - cx) - Math.abs(b.at.x - cx))
        for (const one of free) if (Math.abs(one.at.x - cx) < 1100 && one.summon(spot, true)) break
      }
    }
  }
  let world: WorldLayout = worldFor(false)
  let scale = 1
  /** The visible window, in world units. Kept so the crew can be culled. */
  let viewW = 0
  let viewH = 0
  let lights = new Map<string, HTMLElement>()
  /** The moving pieces of the plate, by id, for the handle. */
  let roomBits = new Map<string, HTMLElement>()
  let ambient: Ambient | null = null
  let broom: Broom | null = null
  let footsteps: Footsteps | null = null
  /** The thing the visitor has lit up, so the broom keeps away from it. */
  let activeObject: string | null = null
  /** How much depth the room gets, by layout. See PARALLAX. */
  let parallax = 1
  let built = false
  let paused = false
  const keys = new Set<string>()


  // ── Room construction ────────────────────────────────────────────────────
  // One pass builds every zone and object as an element sized in world units;
  // after that only transforms change, so panning never touches layout.
  const build = (): void => {
    roomEl.textContent = ''
    roomEl.style.width = `${world.width}px`
    roomEl.style.height = `${world.height}px`
    const plate = world.width > world.height ? ROOM_ART.landscape : ROOM_ART.portrait
    roomEl.style.backgroundImage = `url('${plate.src}')`
    // The crew wait for this before fetching anything beyond the frame they
    // are standing in. Shares the browser's own request with the background,
    // so it costs no second download.
    const plateReady = loadImage(plate.src)
    // ?roomdebug=1: the room's data over its painting (src/scenes/roomDebug.ts).
    if (new URLSearchParams(location.search).has('roomdebug')) {
      const portraitNow = world.height > world.width
      void import('@/scenes/roomDebug').then((m) => m.drawRoomDebug(roomEl, world, navFor(portraitNow), occludersFor(portraitNow)))
    }

    // The foreground: the same plate, redrawn over the top in the shape of the
    // things that stand on the floor, so somebody walking behind one of them
    // goes behind it. No second image — this is the painting, twice.
    for (const o of occludersFor(world.height > world.width)) {
      const front = document.createElement('div')
      front.className = 'garage__front'
      front.dataset['front'] = o.id
      front.style.left = `${o.x}px`
      front.style.top = `${o.y}px`
      front.style.width = `${o.w}px`
      front.style.height = `${o.h}px`
      front.style.backgroundImage = `url('${plate.src}')`
      front.style.backgroundSize = `${world.width}px ${world.height}px`
      front.style.backgroundPosition = `${-o.x}px ${-o.y}px`
      // Its own base line, through the same formula the crew use.
      front.style.zIndex = String(depthOf(o.behindAbove))
      roomEl.append(front)
    }

    // ── Light, and what moves in it ──────────────────────────────────────
    // Both layouts, because a phone held upright used to get a photograph:
    // every light, every flicker and every wisp of steam was measured off the
    // landscape plate and skipped entirely on the other one, so the room a
    // phone visitor saw never moved at all.
    const wide = world.width > world.height
    const lit = new Map<string, HTMLElement>()
    {
      for (const l of (wide ? LIGHTS : LIGHTS_PORTRAIT)) {
        const g = document.createElement('div')
        g.className = 'garage__light'
        g.dataset['light'] = l.id
        g.style.left = `${l.x - l.r}px`
        g.style.top = `${l.y - l.r}px`
        g.style.width = `${l.r * 2}px`
        g.style.height = `${l.r * 2}px`
        g.style.background = `radial-gradient(closest-side, ${l.colour}, transparent)`
        roomEl.append(g)
        lit.set(l.id, g)
      }
    }
    // The sky is the one thing that does not carry over: the window in the
    // portrait plate is a different window in a different place, and stars
    // measured off this one would be scattered across the plaster.
    if (wide) {
      const sky = document.createElement('div')
      sky.className = 'garage__sky'
      sky.style.left = `${SKY.x}px`
      sky.style.top = `${SKY.y}px`
      sky.style.width = `${SKY.w}px`
      sky.style.height = `${SKY.h}px`
      for (const st of STARS) {
        const dot = document.createElement('span')
        dot.className = 'garage__star'
        dot.style.left = `${st.x * SKY.w}px`
        dot.style.top = `${st.y * SKY.h}px`
        dot.style.width = `${st.s}px`
        dot.style.height = `${st.s}px`
        sky.append(dot)
      }
      const shooting = document.createElement('span')
      shooting.className = 'garage__shooting'
      sky.append(shooting)
      roomEl.append(sky)
      lit.set('sky', sky)
      lit.set('shooting', shooting)
    }
    lights = lit

    // The small movements in the painting itself (src/data/ambience.ts):
    // pieces of the plate over the plate, each with its own little motion.
    const bits = new Map<string, HTMLElement>()
    roomBits = bits
    // The pieces of plate that move — the pencils, the magnet, the note — are
    // cut out of the landscape plate by rect and have no portrait twin.
    if (wide) {
      for (const b of BITS) {
        const bit = document.createElement('div')
        bit.className = 'garage__bit'
        bit.dataset['bit'] = b.id
        bit.dataset['motion'] = b.motion
        Object.assign(bit.style, {
          left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px`,
          backgroundImage: `url('${plate.src}')`,
          backgroundSize: `${world.width}px ${world.height}px`,
          backgroundPosition: `${-b.x}px ${-b.y}px`,
          transformOrigin: b.origin,
        })
        roomEl.append(bit)
        bits.set(b.id, bit)
      }
    }
    {
      // The mug and the television are in both layouts, so these are too.
      const kettle = wide ? STEAM : STEAM_PORTRAIT
      const steam = document.createElement('div')
      steam.className = 'garage__steam'
      steam.style.left = `${kettle.x - 30}px`
      steam.style.top = `${kettle.y - 80}px`
      steam.innerHTML = '<span></span><span></span><span></span>'
      roomEl.append(steam)
      bits.set('steam', steam)
      const glass = wide ? TV_SCREEN : TV_SCREEN_PORTRAIT
      const flicker = document.createElement('div')
      flicker.className = 'garage__tvflicker'
      Object.assign(flicker.style, {
        left: `${glass.x}px`, top: `${glass.y}px`, width: `${glass.w}px`, height: `${glass.h}px`,
      })
      roomEl.append(flicker)
      bits.set('tvflicker', flicker)
    }

    // Small things on the floor that the painting does not have and nobody
    // can touch: the cup of noodles beside the rug, for whoever sits there.
    for (const d of DECOR[world.width > world.height ? 'landscape' : 'portrait']) {
      const img = document.createElement('img')
      img.className = 'garage__decor'
      img.src = d.art
      img.alt = ''
      img.decoding = 'async'
      Object.assign(img.style, {
        left: `${d.x}px`, top: `${d.y - d.h}px`, width: `${d.w}px`, height: `${d.h}px`,
        zIndex: String(depthOf(d.y)),
      })
      roomEl.append(img)
    }

    // One game's light over the whole room, on only while the monitor shows
    // that game (see setWorld). Above the crew as well as the plate: a wash
    // that stopped at the floor would leave five unlit figures standing in a
    // lit room. Under the bubbles, which are text.
    const wash = document.createElement('div')
    wash.className = 'garage__wash'
    wash.setAttribute('aria-hidden', 'true')
    roomEl.append(wash)
    const door = world.objects.find((o) => o.id === 'outside-door')
    if (door) {
      const spill = document.createElement('div')
      spill.className = 'garage__doorlight'
      spill.setAttribute('aria-hidden', 'true')
      Object.assign(spill.style, {
        left: `${door.rect.x - 55}px`,
        top: `${door.rect.y + door.rect.h - 30}px`,
        width: `${door.rect.w + 110}px`,
        height: '110px',
      })
      roomEl.append(spill)
    }

    // A dokkaebi on the boards is drawn over the painted room, so a touch on
    // one must not go to the furniture it is standing in front of. A thing
    // whose base reaches into the boards (the fridge's feet, the door's
    // step) takes its place in the stack from the back of the boards, under
    // anybody standing on them; the boxes on the walkway keep their own
    // base, because the crew really do pass behind those.
    const nav = navFor(world.height > world.width)
    const stackBase = (obj: (typeof world.objects)[number]): number => {
      const base = obj.rect.y + obj.rect.h
      if (nav.obstacles.some((b) => b.id === obj.id)) return base
      return base > nav.floor.top && base <= nav.floor.bottom ? nav.floor.top - 8 : base
    }

    // Zones are grouping in the data (src/data/world.ts), not elements: they
    // carry no pixels and no hit area, so nothing is built for them here.
    for (const obj of world.objects) {
      // Part of the painting and of the crew's day, not something to open (src/types/world.ts).
      if (obj.passive) continue
      const el = document.createElement('button')
      el.type = 'button'
      el.className = `thing thing--${obj.id}`
      el.dataset['object'] = obj.id
      el.setAttribute('aria-label', obj.label)
      // What it opens, said under the pointer. Sized against the camera's
      // scale like the bubbles, so it is 13px on every screen.
      const caption = document.createElement('span')
      caption.className = 'thing__label'
      caption.setAttribute('aria-hidden', 'true')
      caption.textContent = CAPTIONS[obj.id] ?? obj.label
      el.append(caption)
      // The hit region is looser than the object so it is comfortable to click;
      // the outline inside it is not, so it can trace the real thing.
      // The world is scaled to fit, so a hit area measured in world pixels can
      // land well under a fingertip on a phone. Grow it until it is at least
      // MIN_TOUCH on screen, and never let two things reach into each other.
      // Placed art gets the same fingertip guarantee: the hit area grows,
      // the picture inside it stays the size the data says.
      const pad = hitPadding(obj)
      Object.assign(el.style, {
        left: `${obj.rect.x - pad.l}px`,
        top: `${obj.rect.y - pad.t}px`,
        width: `${obj.rect.w + pad.l + pad.r}px`,
        height: `${obj.rect.h + pad.t + pad.b}px`,
        zIndex: String(depthOf(stackBase(obj))),
      })

      if (obj.outline) {
        // The object's silhouette, as a clip for its own pixels below. The
        // path is never drawn: nothing traces a thing, the thing moves.
        const d = OUTLINE_PATHS[obj.outline]
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        svg.setAttribute('class', 'thing__clip')
        svg.setAttribute('viewBox', '0 0 1 1')
        svg.setAttribute('aria-hidden', 'true')
        svg.innerHTML = `<clipPath id="clip-${obj.id}" clipPathUnits="objectBoundingBox"><path d="${d}"/></clipPath>`
        el.append(svg)
      }
      if (!obj.art) {
        // The thing itself, as the painting: the same plate again, cut to
        // the object's own silhouette, so that under the pointer it is the
        // object that comes forward, brightens and throws a little shadow —
        // not a box drawn round where it roughly is. Nothing shows at rest:
        // the painting underneath is identical pixel for pixel.
        const self = document.createElement('span')
        self.className = 'thing__self'
        self.setAttribute('aria-hidden', 'true')
        Object.assign(self.style, {
          left: `${pad.l}px`, top: `${pad.t}px`, width: `${obj.rect.w}px`, height: `${obj.rect.h}px`,
        })
        // How far it comes forward: a few world units whatever its size, so a
        // fridge moves as little as a radio and its edge never smears.
        self.style.setProperty('--lift', (1 + Math.min(0.035, 5 / Math.max(obj.rect.w, obj.rect.h))).toFixed(4))
        const paint = document.createElement('span')
        paint.className = 'thing__paint'
        paint.style.backgroundImage = `url('${plate.src}')`
        paint.style.backgroundSize = `${world.width}px ${world.height}px`
        paint.style.backgroundPosition = `${-obj.rect.x}px ${-obj.rect.y}px`
        if (obj.outline) paint.style.clipPath = `url(#clip-${obj.id})`
        self.append(paint)
        el.append(self)
      }

      if (obj.id === 'secret-door') {
        // The seam the starlight comes through, and the plank of three star
        // sockets across the lower face: the lock, visible as a lock.
        const seam = document.createElement('span')
        seam.className = 'thing__seam'
        Object.assign(seam.style, { left: `${pad.l}px`, top: `${pad.t}px`, width: `${obj.rect.w}px`, height: `${obj.rect.h}px` })
        if (obj.outline) seam.style.clipPath = `url(#clip-${obj.id})`
        el.append(seam)
        const plank = document.createElement('span')
        plank.className = 'thing__stars'
        plank.setAttribute('aria-hidden', 'true')
        // Sized on screen, like the labels, so the three sockets are read on
        // a phone's small cabinet as well as a desktop's; placed on the lower
        // face of the door, centred.
        Object.assign(plank.style, {
          left: `${pad.l + obj.rect.w / 2}px`, top: `${pad.t + Math.round(obj.rect.h * 0.8)}px`,
        })
        for (let k = 0; k < 3; k++) {
          const star = document.createElement('i')
          star.className = 'thing__star'
          star.dataset['star'] = String(k)
          plank.append(star)
        }
        el.append(plank)
      }

      // A real piece of work, hung over the painted poster it replaces.
      const print = hangPrint(obj, pad.l, pad.t)
      if (print) el.append(print)
      if (obj.painted) {
        // Where the painted poster is, in the thing's own units.
        const p = obj.painted
        el.dataset['painted'] = [p.x - obj.rect.x + pad.l, p.y - obj.rect.y + pad.t, p.w, p.h].join(' ')
      }

      if (obj.art) {
        // Not in the painting; this one is placed into the room.
        const art = document.createElement('img')
        art.className = 'thing__art thing__art--closed'
        art.src = obj.art
        art.alt = ''
        art.decoding = 'async'
        const fit = (img: HTMLImageElement): void => {
          Object.assign(img.style, {
            left: `${pad.l}px`, top: `${pad.t}px`, width: `${obj.rect.w}px`, height: `${obj.rect.h}px`,
          })
        }
        fit(art)
        el.append(art)
        if (obj.artOpen) {
          // Its open state, on the same canvas, so the swap moves nothing.
          const open = document.createElement('img')
          open.className = 'thing__art thing__art--open'
          open.src = obj.artOpen
          open.alt = ''
          open.decoding = 'async'
          fit(open)
          el.append(open)
          if (obj.action.kind === 'toggle') el.setAttribute('aria-pressed', String(opened.has(obj.id)))
          el.classList.toggle('is-open', opened.has(obj.id))
        }
      }

      el.addEventListener('click', (e) => {
        e.stopPropagation()
        if (obj.action.kind === 'toggle') {
          // Nothing opens. The thing itself changes, and stays changed —
          // through a rebuild on rotation as well.
          setOpen(obj.id, !opened.has(obj.id))
          return
        }
        opts.onObject?.(obj)
      })
      // Touch has no hover, so the outline is shown while the finger is down.
      // A tap can be shorter than a frame or two, so the outline is held for a
      // moment: long enough to see what was chosen, short enough not to delay
      // the panel behind it.
      let pressedAt = 0
      el.addEventListener('pointerdown', () => {
        pressedAt = performance.now()
        el.classList.add('is-pressed')
      })
      const release = (): void => {
        if (!el.classList.contains('is-pressed')) return
        const left = MIN_PRESS - (performance.now() - pressedAt)
        if (left <= 0) el.classList.remove('is-pressed')
        else later(() => el.classList.remove('is-pressed'), left)
      }
      el.addEventListener('pointerup', release)
      el.addEventListener('pointercancel', release)
      el.addEventListener('pointerleave', release)
      roomEl.append(el)
    }

    // The painted window already has its own night sky and moon; a canvas over
    // it only added drifting light where the artwork wanted none.
    // One dokkaebi, built with the room so it lives in world space and the
    // camera carries it. Rebuilt with the room, so turning the phone cannot
    // leave a second one behind.
    for (const one of crew) one.destroy()
    crew = []
    faces = null
    crowd = null
    dialogue = null
    cast = null
    ambient?.destroy()
    ambient = null
    broom?.stop()
    broom = null
    footsteps = null
    if (npcAllowed()) {
      // Whoever has rendered frames walks; the rest are still turnarounds and
      // would stand about instead. As their frames land they join the crew
      // without this line changing.
      // The portrait plate is the upper half of the workshop with a wall
      // below it, so its floor is a 710-unit strip against the landscape
      // room's 1,400. Five dokkaebi fit in it the way five people fit in a
      // lift. Three is the same room with room to move, and the ones left out
      // are not missing from a phone — the phone is a different composition.
      const portrait = world.height > world.width
      const all = CHARACTERS.filter((c) => spritesFor(c.id))
      const here = portrait ? all.slice(0, PHONE_CREW) : all
      const who = here[0] ?? CHARACTERS.find((c) => c.id === 'poko') ?? CHARACTERS[0]
      if (who) {
        // ?npc=debug draws the waypoints; ?npcseed=N pins the route so a test
        // can assert on it. Neither does anything unless it is asked for.
        const params = new URLSearchParams(location.search)
        const seed = Number(params.get('npcseed'))
        // The room's own small movements. Started after the crew, because the
        // priority floor is set from what they are doing.
        // A phone shows a third of the room at a time, so the same number of
        // events a minute lands in a much smaller picture. Everything waits
        // longer there rather than the room being busier where there is less
        // of it to be busy in.
        ambient = new Ambient({ slow: portrait ? 1.7 : 1 })
        const stars = [...(lights.get('sky')?.querySelectorAll('.garage__star') ?? [])]
        const shooting = lights.get('shooting')
        const toggle = (id: string) => (on: boolean) =>
          lights.get(id)?.classList.toggle('is-lit', on)
        if (lights.size) {
          ambient.add({
            id: 'pcGlow', every: { min: 5000, max: 13000 }, duration: 2600,
            priority: ATTENTION.object, run: toggle('pc'),
          })
          ambient.add({
            id: 'tvStatic', every: { min: 18000, max: 46000 }, duration: 1400,
            priority: ATTENTION.object, restless: true,
            run: (on) => {
              toggle('tv')(on)
              bits.get('tvflicker')?.classList.toggle('is-live', on)
              // POKO, mostly, glances at it (src/systems/interactions.ts).
              if (on) scenes?.notice('tvStatic')
            },
          })
          for (const b of BITS) {
            ambient.add({
              id: b.id, every: b.every, duration: b.duration,
              priority: ATTENTION.background, restless: true,
              run: (on) => {
                bits.get(b.id)?.classList.toggle('is-live', on)
                // The lantern on the shelf swinging is worth going to see.
                if (on && b.id === 'shelfLantern') scenes?.notice('shelfLantern')
              },
            })
          }
          // The fridge's compressor kicks in: its light lifts for a moment
          // and whoever is near hears it. No sound of its own — none was
          // delivered, and nothing here is invented.
          if (lights.has('fridge')) ambient.add({
            id: 'fridgeClick', every: { min: 50000, max: 120000 }, duration: 700,
            priority: ATTENTION.object, notBefore: 20000,
            run: (on) => {
              toggle('fridge')(on)
              if (on) scenes?.notice('fridgeClick')
            },
          })
          // The monitor beeps: a short lift of its light, the small click the
          // user delivered for it, and MOMO looks round.
          ambient.add({
            id: 'pcBeep', every: { min: 45000, max: 110000 }, duration: 500,
            priority: ATTENTION.object, notBefore: 16000,
            run: (on) => {
              lights.get('pc')?.classList.toggle('is-beep', on)
              if (!on) return
              audio.play('pc_click', 0.12)
              scenes?.notice('pcBeep')
            },
          })
          ambient.add({
            id: 'steam', every: { min: 16000, max: 40000 }, duration: 6500,
            priority: ATTENTION.background, restless: true,
            run: (on) => bits.get('steam')?.classList.toggle('is-live', on),
          })
          ambient.add({
            id: 'secretGlow', every: { min: 70000, max: 190000 }, duration: 2200,
            priority: ATTENTION.object, restless: true, run: toggle('secret'),
          })
          // Whichever star was lit has to be the one put out again, or they
          // accumulate and the window ends up fully lit.
          let twinkling: Element | undefined
          if (stars.length) ambient.add({
            id: 'starTwinkle', every: { min: 6000, max: 15000 }, duration: 3000,
            priority: ATTENTION.background,
            run: (on) => {
              if (on) twinkling = stars[Math.floor(Math.random() * stars.length)]
              twinkling?.classList.toggle('is-bright', on)
              if (!on) twinkling = undefined
            },
          })
          if (shooting) ambient.add({
            // Rare on purpose. Two a minute is a screensaver, and one in the
            // first few seconds is an opening title.
            id: 'shootingStar', every: { min: 40000, max: 90000 }, duration: 1500,
            priority: ATTENTION.background, restless: true, notBefore: 45000,
            run: (on) => shooting?.classList.toggle('is-falling', on),
          })
          // The week's parcel, settling. One small knock, no more: a box that
          // rocks is a box with something alive in it, which is a different
          // room than this one.
          const parcel = roomEl.querySelector('.thing--parcel')
          if (parcel) {
            ambient.add({
              id: 'parcelWiggle', every: { min: 24000, max: 60000 }, duration: 900,
              priority: ATTENTION.object, restless: true, notBefore: 12000,
              run: (on) => {
                parcel.classList.toggle('is-knocked', on)
                if (!on) return
                opts.onAmbient?.('parcelWiggle')
                // One of them, at most, and only if the room is otherwise
                // quiet. A box that shifts is not an emergency.
                scenes?.notice('parcelWiggle')
              },
            })
          }
          ambient.start()
        }
        // One crowd for the whole room: it holds the things that only make
        // sense between them — the walking budget, who has booked the fridge
        // door, how close two may stand, who may speak.
        const navNow = navFor(portrait)
        crowd = new Crowd({ narrow: portrait, crewHeight: navNow.height, places: [...navNow.points, ...navNow.sits] })
        // What they say and the conversations between them. Never while one
        // of the scenes below is going on: one thing between them at a time.
        const talk = new DialogueDirector({
          slow: portrait ? 1.8 : 1,
          overlap: !portrait,
          busy: () => scenes?.running != null,
          // About one and a half body widths, centre to centre (11-22).
          talkGap: Math.round(navNow.height * 0.95),
          spotFor: (sx, sy, except) => {
            const others = crew.filter((c) => !c.away && !except.includes(c.id)).map((c) => c.at)
            const p = nearestOk(sx, sy, world, navNow, others)
            return placeOk(p.x, p.y, world, navNow, others) ? p : null
          },
        })
        dialogue = talk
        // The lines and the conversations are their own chunk (src/data/lineBook.ts).
        void loadLines().then(() => talk.setTalks(loadedTalks())).catch(() => undefined)
        // SETTINGS → 그래픽 품질 낮게: three on the floor instead of five.
        const onStage = portrait ? ON_STAGE.portrait : readSettings().quality === 'low' ? 3 : ON_STAGE.landscape
        // Feet on boards. One gate for the whole crew, so two of them
        // walking is a little more sound than one and never a drum roll.
        footsteps = new Footsteps({ play: (v) => audio.play('crew_step', v) })
        const steps = footsteps
        // The middle of every thing, which a dokkaebi in front of it must not
        // take a touch from (PHASE E): the central three fifths of each.
        const keepClear = world.objects.map((o) => ({
          x0: o.rect.x + o.rect.w * 0.2, x1: o.rect.x + o.rect.w * 0.8,
          y0: o.rect.y + o.rect.h * 0.2, y1: o.rect.y + o.rect.h * 0.8,
        }))
        let lastLifeSound = -Infinity
        crew = here.map((c, i) =>
          mountNpc(roomEl, c, portrait, {
            debug: params.get('npc') === 'debug',
            scale,
            crowd: crowd!,
            ready: plateReady,
            // The opening cast is in the room; the rest come in later. On a
            // phone the strip is short, so simply the first two.
            away: portrait ? i >= onStage : !OPENING_CAST.includes(c.id),
            // Spread round the cycle so five of them do not breathe in unison.
            phase: i / Math.max(here.length, 1),
            order: i,
            // Not while a panel or a game is up (PHASE F): the room is
            // paused behind it, and a dokkaebi finishing its walk back there
            // is not something to hear over the game.
            onStep: (on) => steps.stride(on && !paused),
            // The room's small working sounds (11-26): the keyboard at the
            // PC, tools at the workbench, a chair, the cat on its cushion.
            // Quiet, and never more than one every six seconds for the room.
            onSettle: (kind, objectId) => {
              if (paused) return
              const now = performance.now()
              if (now - lastLifeSound < 6000) return
              const clip = kind === 'work'
                ? objectId === 'pc' ? 'keyboard_typing' : objectId === 'workbench' ? 'tools_clink' : null
                : c.id === 'reven' ? 'cat_cushion' : objectId?.startsWith('sofa') ? 'cup_set' : 'chair_scoot'
              if (!clip) return
              lastLifeSound = now
              audio.play(clip, 0.22)
            },
            // Touching one stops it and makes it look up; the room's part is
            // to acknowledge that quietly. No bubble, no name tag, no panel —
            // the dokkaebi are not another menu.
            onTouch: (touched, anchor) => {
              if (touched.id === 'reven') audio.play('cat_meow', 0.4)
              save.update((d) => {
                if (!d.discoveredCharacters.includes(touched.id)) {
                  d.discoveredCharacters.push(touched.id)
                }
              })
              // EUNGARAGE 2.0: a small offer beside it — talk, pet, pick up,
              // or see its badge. The reaction above has already happened.
              openCrewMenu(touched, anchor, {
                act: (kind) => {
                  const done = kind === 'lift' ? carry.start(touched.id) : crew[i]?.act(kind) ?? false
                  // Petted: the cat purrs, the others give a happy little squeak.
                  if (done && kind === 'pet') audio.play(touched.id === 'reven' ? 'cat_purr' : 'pet_happy', touched.id === 'reven' ? 0.4 : 0.35)
                  // Carrying: the menu goes, so the press that puts them down lands on the floor.
                  if (kind === 'lift' && done) closeCrewMenu()
                  // The sticker book (src/systems/stickers.ts): each crew member's own sticker.
                  if (done && kind !== 'lift') {
                    const sticker = CREW_STICKER[touched.id]
                    if (sticker && (touched.id !== 'reven' || kind === 'pet')) void import('@/systems/stickers').then((m) => m.stickers.award(sticker))
                  }
                  return done
                },
                badgeHref: `/crew.html#${touched.id}`,
              })
            },
            keepClear,
            dialogue: talk,
            // The seed pins the routes. The first of the crew keeps the seed
            // itself, so the route the older tests watch is unchanged; the
            // others get their own from it (PHASE E), so a watched room
            // plays the same way twice.
            ...(Number.isFinite(seed) && seed > 0
              ? { random: seededRandom(i === 0 ? seed : seed * 31 + i) }
              : {}),
          }))
        for (const one of crew) talk.join(one)
        cast = new Stage(crew, {
          present: onStage,
          // A pinned route (?npcseed) is worthless if the stage walks it off.
          ...(Number.isFinite(seed) && seed > 0 ? { keep: here[0]?.id } : {}),
        })
        faces = new Faces(crew)
        // What happens *between* them: somebody looking up from the bench,
        // one of them going to the fridge while another watches, exactly one
        // of them noticing the parcel. One scene at a time, arranged in one
        // place, because no dokkaebi can see what the other four are doing.
        {
          const nav = navFor(portrait)
          const spotFor = (objectId: string) => nav.points.find((q) => q.objectId === objectId)
          const centreOf = (objectId: string) => {
            const o = world.objects.find((q) => q.id === objectId)
            return o ? { x: o.rect.x + o.rect.w / 2, y: o.rect.y + o.rect.h / 2 } : undefined
          }
          const place = (objectId: string) => {
            const at = centreOf(objectId)
            if (!at) return undefined
            const spot = spotFor(objectId)
            return { at, objectId, ...(spot ? { spot } : {}) }
          }
          const places: Record<string, ReturnType<typeof place>> = {}
          for (const key of ['parcel', 'fridge', 'pc', 'tv', 'shelf', 'cabinet', 'radio']) {
            const p = place(key)
            if (p) places[key] = p
          }
          scenes = new CrewInteractions({
            // Two of them in a third of the room: the same rate of scenes
            // would read as pestering rather than as a workshop.
            slow: portrait ? 1.8 : 1,
            places,
          })
          for (const one of crew) scenes.join(one)
        }
        // The first look at the room is the one that decides whether anybody
        // lives here, and it is over in a second. Two faces for it, not one,
        // and not left to whichever way the seeded homes happened to point.
        faces.ensure(Math.min(2, onStage))
        // Somebody notices the visitor coming in: MOMO, who is the one at
        // the door in the entrance and the one whose desk faces it (PHASE 7);
        // failing MOMO, whoever is nearest the middle of the room.
        const centre = world.start.x
        const welcome = crew.find((c) => c.id === 'momo' && !c.away)
          ?? [...crew]
            .filter((c) => !c.away)
            .sort((a, b) => Math.abs(a.at.x - centre) - Math.abs(b.at.x - centre))[0]
        if (welcome) later(() => welcome.greetVisitor(), 700)
        // The broom that sweeps on its own (PHASE 6, src/systems/broom.ts).
        // One of the room's events, on the same schedule as the rest; where
        // it sweeps is chosen when it fires, from where the crew are, and if
        // nowhere is clear it stays put. While it is out it is a body in the
        // crowd, so anyone walking that way goes round it.
        // (First garage only: the broom and the gear are its knitted props — 11-28.)
        if (ambient && !activeRoomV2()) {
          const h = portrait ? BROOM_HEIGHT.portrait : BROOM_HEIGHT.landscape
          const w = Math.round(h * (260 / 622))
          const el = document.createElement('img')
          el.className = 'garage__broom'
          el.src = '/assets/images/garage/prop_broom.webp'
          el.alt = ''
          el.decoding = 'async'
          el.setAttribute('aria-hidden', 'true')
          el.style.height = `${h}px`
          el.style.width = `${w}px`
          roomEl.append(el)
          let at = { x: 0, y: 0 }
          const body: CrowdMember = {
            id: 'broom', social: 0, radius: 0.9, seated: false, passing: false, busy: true,
            get at() { return at },
            greet() { /* a broom does not */ },
          }
          const sweeper = new Broom({
            zones: portrait ? BROOM_ZONES_PORTRAIT : BROOM_ZONES,
            onSweep: () => audio.play('broom', 0.12),
            paint: (s) => {
              if (!s) {
                el.classList.remove('is-live')
                delete el.dataset['phase']
                el.style.opacity = '0'
                crowd?.leave('broom')
                return
              }
              at = { x: s.x, y: s.y }
              if (!el.classList.contains('is-live')) {
                el.classList.add('is-live')
                crowd?.join(body)
              }
              if (el.dataset['phase'] !== s.phase) el.dataset['phase'] = s.phase
              el.style.transform = `translate3d(${Math.round(s.x - w / 2)}px, ${Math.round(s.y - h)}px, 0)`
              el.style.opacity = s.opacity.toFixed(2)
              el.style.zIndex = String(depthOf(s.y))
            },
          })
          broom = sweeper
          const bodies = (): { x: number; y: number; headingX: number | null }[] =>
            crew.filter((c) => !c.away).map((c) => ({
              x: c.at.x, y: c.at.y,
              headingX: c.target ? (pointNamed(navFor(portrait), c.target)?.x ?? null) : null,
            }))
          const avoidRect = (): { x: number; y: number; w: number; h: number } | null => {
            const o = activeObject ? world.objects.find((q) => q.id === activeObject) : undefined
            return o ? o.rect : null
          }
          let zone = sweeper.pickZone([], null)
          ambient.add({
            // ?broom=now brings it out early, so its routine can be watched
            // without waiting out the minutes it keeps between visits.
            id: 'broom', every: BROOM_EVERY, duration: BROOM_MS,
            priority: ATTENTION.object, restless: true,
            notBefore: new URLSearchParams(location.search).get('broom') === 'now' ? 3000 : BROOM_NOT_BEFORE,
            ready: () => {
              zone = sweeper.pickZone(bodies(), avoidRect(), h)
              return zone !== null
            },
            run: (on) => {
              if (on && zone) sweeper.start(zone)
              else sweeper.stop()
            },
          })
        }
        // The bench drops something now and then, and whoever is near jumps.
        if (!portrait && ambient && !activeRoomV2()) {
          const bench = pointNamed(navFor(false), 'workbench-a') ?? { x: 2116, y: 1006 }
          const gear = document.createElement('img')
          gear.className = 'garage__gear'
          gear.src = '/assets/images/garage/prop_gear.webp'
          gear.alt = ''
          gear.decoding = 'async'
          // Lands on the boards in front of the bench, having fallen from it.
          gear.style.left = `${bench.x + 70}px`
          gear.style.top = `${bench.y - 30}px`
          gear.style.zIndex = String(depthOf(bench.y + 4))
          roomEl.append(gear)
          ambient.add({
            id: 'gearDrop', every: { min: 45000, max: 95000 }, duration: 4200,
            priority: ATTENTION.object, restless: true, notBefore: 15000,
            run: (on) => {
              gear.classList.toggle('is-falling', on)
              if (!on) return
              later(() => {
                for (const one of crew) {
                  if (Math.abs(one.at.x - bench.x) <= 330) one.startle({ x: bench.x, y: bench.y - 200 })
                }
              }, 520)
            },
          })
        }
      }
    }

    built = true
  }

  /**
   * Padding around a thing's artwork, in world units, side by side. Starts at
   * HIT_PADDING all round and grows if the object would otherwise be smaller
   * than a fingertip, but never so far that it reaches a neighbour: a target
   * that steals its neighbour's taps is worse than a small one.
   *
   * The same on every side, as far as the nearest neighbour allows. Where one
   * side is hemmed in and the thing is still under a fingertip that way, the
   * free side gives the rest (PHASE I): at 320 px wide the archive cabinet
   * was 38×38 because the secret door 5 px under it held all four sides back.
   */
  const hitPadding = (obj: WorldObject): { l: number; t: number; r: number; b: number } => {
    const shortest = Math.min(obj.rect.w, obj.rect.h)
    const fingertip = MIN_TOUCH / Math.max(scale, 0.01)
    // Ceil, not round: half a pixel short of a fingertip is still short.
    const needed = Math.ceil((fingertip - shortest) / 2)
    let want = Math.min(Math.max(HIT_PADDING, needed), MAX_HIT_PADDING)
    // How far each side may reach before it meets a neighbour halfway.
    const room = { l: MAX_HIT_PADDING, t: MAX_HIT_PADDING, r: MAX_HIT_PADDING, b: MAX_HIT_PADDING }
    for (const other of world.objects) {
      if (other === obj) continue
      const gapX =
        Math.max(obj.rect.x, other.rect.x) -
        Math.min(obj.rect.x + obj.rect.w, other.rect.x + other.rect.w)
      const gapY =
        Math.max(obj.rect.y, other.rect.y) -
        Math.min(obj.rect.y + obj.rect.h, other.rect.y + other.rect.h)
      // Only a neighbour that overlaps on the other axis can actually collide.
      if (gapX < 0 && gapY >= 0) {
        want = Math.min(want, Math.floor(gapY / 2))
        if (other.rect.y >= obj.rect.y + obj.rect.h) room.b = Math.min(room.b, Math.floor(gapY / 2))
        else room.t = Math.min(room.t, Math.floor(gapY / 2))
      }
      if (gapY < 0 && gapX >= 0) {
        want = Math.min(want, Math.floor(gapX / 2))
        if (other.rect.x >= obj.rect.x + obj.rect.w) room.r = Math.min(room.r, Math.floor(gapX / 2))
        else room.l = Math.min(room.l, Math.floor(gapX / 2))
      }
    }
    const base = Math.max(0, want)
    // One axis: both sides at the shared padding, then, if that is still
    // short of a fingertip, the rest from whichever side has room for it.
    const axis = (size: number, a: number, b: number): [number, number] => {
      let pa = base
      let pb = base
      let short = Math.ceil(fingertip - size - pa - pb)
      if (short <= 0) return [pa, pb]
      const moreB = Math.max(0, Math.min(short, b - pb))
      pb += moreB
      short -= moreB
      pa += Math.max(0, Math.min(short, a - pa))
      return [pa, pb]
    }
    const [l, r] = axis(obj.rect.w, room.l, room.r)
    const [t, b] = axis(obj.rect.h, room.t, room.b)
    return { l, t, r, b }
  }

  // ── Layout ───────────────────────────────────────────────────────────────
  const layout = (): void => {
    const r = scene.getBoundingClientRect()
    if (!r.width || !r.height) return
    // The 2.0 minihompy frames the room in a box that can be taller than it
    // is wide on a phone; it asks for the wide room, panned sideways, so the
    // crew are on the first screen (data-orientation-lock, src/ui/minihompy.ts).
    const portrait = scene.dataset['orientationLock'] === 'landscape' ? false : r.height > r.width
    const next = worldFor(portrait)
    // The first layout must build even when the starting world happens to be
    // the one it computes, or the room stays empty.
    const changed = next !== world || !built
    world = next
    scene.dataset['orientation'] = portrait ? 'portrait' : 'landscape'

    // Fit the short axis: a wide room fills the height, a tall room the width,
    // so there is never an empty margin to look at.
    scale = portrait ? r.width / world.width : r.height / world.height
    viewW = r.width / scale
    viewH = r.height / scale
    stage.style.setProperty('--scale', String(scale))
    parallax = portrait ? 0.5 : r.height < 500 ? 0.35 : 1

    if (changed) {
      build()
      camera.resize({
        worldWidth: world.width,
        worldHeight: world.height,
        viewWidth: r.width / scale,
        viewHeight: r.height / scale,
      })
      camera.snapTo(world.start.x, world.start.y)
    } else {
      camera.resize({
        worldWidth: world.width,
        worldHeight: world.height,
        viewWidth: r.width / scale,
        viewHeight: r.height / scale,
      })
    }
    draw()
  }

  const draw = (): void => {
    const x = -camera.viewX * scale
    const y = -camera.viewY * scale
    roomEl.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`
    // Depth: the sky hangs back a little, the things on the boards come
    // forward a little, both from how far the camera is from the middle.
    const wide = world.width > world.height
    const k = motion.reduced ? 0 : parallax
    const along = wide ? camera.x - world.width / 2 : camera.y - world.height / 2
    const fg = (-along * PARALLAX.fg * k).toFixed(1)
    roomEl.style.setProperty('--fgx', wide ? `${fg}px` : '0px')
    roomEl.style.setProperty('--fgy', wide ? '0px' : `${fg}px`)
    const sky = lights.get('sky')
    if (sky) sky.style.transform = `translate3d(${(along * PARALLAX.bg * k).toFixed(1)}px, 0, 0)`
  }

  /**
   * Tell the crew who is in shot.
   *
   * This is not a performance measure — five sprites are nothing. It is that
   * on a phone the room is a long strip and most of the crew is off the side
   * of the screen, where writing their transform every frame buys the visitor
   * nothing. They keep thinking and keep their place in the world; a dokkaebi
   * that walked out of view and was deleted would have to be invented again
   * when the camera came back, and it would be somewhere it had never been.
   */
  const OFFSCREEN_MARGIN = 280
  // 12-06: a game over the room (it covers the screen) left the crew drawn behind it every frame —
  // measured on the iPhone, a fifth of each frame's work, for nothing anybody could see.
  let covered = false
  const cull = (): void => {
    if (covered) {
      for (const one of crew) one.setOnscreen(false)
      return
    }
    if (crew.length === 0 || viewW === 0) return
    const x0 = camera.viewX - OFFSCREEN_MARGIN
    const x1 = camera.viewX + viewW + OFFSCREEN_MARGIN
    const y0 = camera.viewY - OFFSCREEN_MARGIN
    const y1 = camera.viewY + viewH + OFFSCREEN_MARGIN
    for (const one of crew) {
      const p = one.at
      one.setOnscreen(p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1)
    }
  }

  // ── Movement ─────────────────────────────────────────────────────────────
  let dragging = false
  let dragId = -1
  let lastX = 0
  let lastY = 0
  let moved = 0
  /** Set only when a drag actually travelled, cleared as soon as it is used. */
  let swallowClick = false

  cancelPan = (): void => {
    dragging = false
    dragId = -1
    swallowClick = true
    scene.classList.remove('is-dragging')
  }
  const onDown = (e: PointerEvent): void => {
    if (paused || e.button !== 0 || carry.active) return
    dragging = true
    dragId = e.pointerId
    lastX = e.clientX
    lastY = e.clientY
    moved = 0
    swallowClick = false
    scene.classList.add('is-dragging')
  }
  const onMove = (e: PointerEvent): void => {
    if (!dragging || e.pointerId !== dragId) return
    const dx = e.clientX - lastX
    const dy = e.clientY - lastY
    lastX = e.clientX
    lastY = e.clientY
    moved += Math.abs(dx) + Math.abs(dy)
    if (moved > 12) swallowClick = true
    camera.moveBy(-dx / scale, -dy / scale)
  }
  const endDrag = (): void => {
    dragging = false
    dragId = -1
    moved = 0
    scene.classList.remove('is-dragging')
  }
  // A drag that travelled must not also count as a click on whatever was under
  // the finger when it stopped. The flag is one-shot: leaving a distance
  // hanging around would swallow the next honest click as well.
  const onClickCapture = (e: MouseEvent): void => {
    if (!swallowClick) return
    swallowClick = false
    e.stopPropagation()
    e.preventDefault()
  }

  const onWheel = (e: WheelEvent): void => {
    if (paused) return
    e.preventDefault()
    const portrait = scene.dataset['orientation'] === 'portrait'
    // A plain wheel should move the way the room runs.
    const dx = e.deltaX || (portrait ? 0 : e.deltaY)
    const dy = portrait ? e.deltaY : e.deltaY && e.deltaX ? e.deltaY : 0
    camera.moveBy(dx / scale, dy / scale)
  }

  const onKeyDown = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase()
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's'].includes(k)) {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return
      keys.add(k)
      e.preventDefault()
    }
  }
  const onKeyUp = (e: KeyboardEvent): void => {
    keys.delete(e.key.toLowerCase())
  }

  /** Bring the camera to a thing, if it is not already in the view. */
  const lookAt = (obj: WorldObject): void => {
    const cx = obj.rect.x + obj.rect.w / 2
    const cy = obj.rect.y + obj.rect.h / 2
    const inView =
      cx >= camera.viewX + 40 && cx <= camera.viewX + viewW - 40 &&
      cy >= camera.viewY + 40 && cy <= camera.viewY + viewH - 40
    if (!inView) camera.moveTo(cx, cy)
  }

  // Keyboard: focus landing on a thing outside the view brings the camera to
  // it, since the stage itself can no longer be scrolled there.
  const onFocusIn = (e: FocusEvent): void => {
    const t = e.target as HTMLElement | null
    if (!t?.classList.contains('thing') || paused) return
    const id = t.dataset['object']
    const obj = world.objects.find((o) => o.id === id)
    if (obj) lookAt(obj)
  }
  roomEl.addEventListener('focusin', onFocusIn)
  off.push(() => roomEl.removeEventListener('focusin', onFocusIn))

  scene.addEventListener('pointerdown', onDown)
  addEventListener('pointermove', onMove, { passive: true })
  addEventListener('pointerup', endDrag)
  addEventListener('pointercancel', endDrag)
  scene.addEventListener('click', onClickCapture, true)
  scene.addEventListener('wheel', onWheel, { passive: false })
  addEventListener('keydown', onKeyDown)
  addEventListener('keyup', onKeyUp)
  off.push(() => {
    scene.removeEventListener('pointerdown', onDown)
    removeEventListener('pointermove', onMove)
    removeEventListener('pointerup', endDrag)
    removeEventListener('pointercancel', endDrag)
    scene.removeEventListener('click', onClickCapture, true)
    scene.removeEventListener('wheel', onWheel)
    removeEventListener('keydown', onKeyDown)
    removeEventListener('keyup', onKeyUp)
  })

  // ── Frame ────────────────────────────────────────────────────────────────
  off.push(
    ticker.subscribe((info) => {
      // Paused stops the visitor driving; it must not stop the camera, or a
      // focus requested as a panel opens would never actually travel.
      //
      // Ambience gives way to whoever is walking: two things worth watching
      // at once is one thing too many.
      // Ambience gives way to the crew: with five of them there is nearly
      // always somebody moving, so the floor is set by how much is going on
      // rather than by any one of them.
      // A scene between them counts for more than any one of them walking:
      // while one is going on, the flickers and the steam wait.
      ambient?.setAttention(paused
        ? ATTENTION.interaction
        : Math.max(
          crowd?.attention({ crew: ATTENTION.crew, object: ATTENTION.object }) ?? 0,
          scenes?.attention ?? 0,
        ))
      crowd?.step(Math.min(info.delta, 64))
      footsteps?.step(Math.min(info.delta, 64))
      if (!paused) {
        cast?.step(Math.min(info.delta, 64))
        scenes?.step(Math.min(info.delta, 64))
        faces?.step(Math.min(info.delta, 64))
        broom?.step(Math.min(info.delta, 64))
        dialogue?.step(Math.min(info.delta, 64))
      }
      // What is going on between them, said out loud on the room. Written
      // only when it changes: the room is not a log. A test watches this
      // rather than waiting to catch a glance in the act, and ?npc=debug
      // shows it.
      const nowScene = scenes?.running?.scene ?? ''
      if (nowScene !== shownScene) {
        shownScene = nowScene
        if (nowScene) roomEl.dataset['scene'] = nowScene
        else delete roomEl.dataset['scene']
      }
      // The same for a conversation between them.
      const nowTalk = dialogue?.running?.id ?? ''
      if (nowTalk !== (roomEl.dataset['talk'] ?? '')) {
        if (nowTalk) roomEl.dataset['talk'] = nowTalk
        else delete roomEl.dataset['talk']
      }
      cull()
      if (!paused && keys.size) {
        const step = (KEY_PAN * info.delta) / 1000
        let dx = 0
        let dy = 0
        if (keys.has('arrowleft') || keys.has('a')) dx -= step
        if (keys.has('arrowright') || keys.has('d')) dx += step
        if (keys.has('arrowup') || keys.has('w')) dy -= step
        if (keys.has('arrowdown') || keys.has('s')) dy += step
        if (dx || dy) camera.moveBy(dx, dy)
      }
      if (camera.update(info.delta)) draw()
    }, 20),
  )

  layout()
  const onResize = (): void => layout()
  addEventListener('resize', onResize, { passive: true })
  addEventListener('orientationchange', onResize, { passive: true })
  off.push(() => removeEventListener('resize', onResize))
  off.push(() => removeEventListener('orientationchange', onResize))
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => layout())
    ro.observe(scene)
    off.push(() => ro.disconnect())
  }

  // Touch has no cursor to change, so the first visit says once, quietly,
  // that the room answers — and for that moment the three things most worth
  // touching (the PC, the TV, the door out) glow as themselves, twice, and
  // stop. Once per browser, not per session (SITE UPGRADE PHASE D); never on
  // a pointer that can hover, which has the room's own hover for this.
  const HINT_KEY = 'eungarage:garageHinted'
  const BECKON = ['pc', 'tv', 'outside-door']
  const coarse = matchMedia('(pointer: coarse)').matches
  let hinted = true
  try {
    hinted = localStorage.getItem(HINT_KEY) === 'true'
  } catch {
    hinted = true // storage refused: say nothing rather than say it every time
  }
  if (coarse && !hinted) {
    try {
      localStorage.setItem(HINT_KEY, 'true')
    } catch {
      /* nothing to do */
    }
    const hint = document.createElement('p')
    hint.className = 'garage__hint'
    hint.textContent = L('반짝이는 물건을 눌러보세요.', 'Tap the things that sparkle.')
    scene.append(hint)
    requestAnimationFrame(() => hint.classList.add('is-in'))
    const beckoning = BECKON.map((id) => roomEl.querySelector<HTMLElement>(`[data-object="${id}"]`)).filter((el): el is HTMLElement => !!el)
    if (!motion.reduced) for (const el of beckoning) el.classList.add('is-beckoning')
    later(() => hint.classList.remove('is-in'), 4200)
    later(() => {
      hint.remove()
      for (const el of beckoning) el.classList.remove('is-beckoning')
    }, 4800)
  }

  log.debug('garage: mounted')

  return {
    setPaused(v: boolean): void {
      // Closing a panel puts the room back in front of the visitor, and the
      // crew have been standing wherever they were told to wait. That is a
      // first impression too.
      if (paused && !v) faces?.ensure(1)
      paused = v
      scenes?.setPaused(v)
      dialogue?.setPaused(v)
      if (v) keys.clear()
      scene.classList.toggle('is-paused', v)
    },
    setCovered(v: boolean): void {
      covered = v
      cull()
    },
    focusObject(id: string): void {
      const obj = world.objects.find((o) => o.id === id)
      if (!obj) return
      // The visitor wants this thing. Whatever the room was doing with it —
      // somebody at the fridge door, somebody looking at the television —
      // that is over; the crew are told to step aside separately.
      scenes?.yieldTo(id)
      // Remember where the visitor was looking before we moved them.
      if (parked === null) parked = { x: camera.x, y: camera.y }
      camera.moveTo(obj.rect.x + obj.rect.w / 2, obj.rect.y + obj.rect.h / 2)
    },
    crewNotice(id: string): string | null {
      return scenes?.visitorOpened(id) ?? null
    },
    setThingOpen(id: string, open: boolean): void {
      setOpen(id, open)
    },
    reactObject(id: string, on: boolean): void {
      if (on) activeObject = id
      else if (activeObject === id) activeObject = null
      roomEl.querySelector(`[data-object="${id}"]`)?.classList.toggle('is-active', on)
      const light = REACT_LIGHT[id]
      if (light) lights.get(light)?.classList.toggle('is-on', on)
      if (id === 'tv') roomBits.get('tvflicker')?.classList.toggle('is-live', on)
    },
    screenRectOf(id: string): DOMRect | null {
      return roomEl.querySelector(`[data-object="${id}"]`)?.getBoundingClientRect() ?? null
    },
    setSecret(state, celebrate): void {
      const el = roomEl.querySelector<HTMLElement>('[data-object="secret-door"]')
      if (!el) return
      el.dataset['secret'] = state.unlocked ? 'unlocked' : 'locked'
      el.dataset['stars'] = String(state.have)
      el.classList.toggle('is-unlocked', state.unlocked)
      el.setAttribute('aria-label', state.unlocked ? L('비밀문 · 열림', 'Secret door · open') : L(`비밀문 · 별 ${state.have}/${state.need}`, `Secret door · stars ${state.have}/${state.need}`))
      // The sockets: as many lit as there are stars. A star that is new
      // since the room last looked comes on with a little light of its
      // own; the ones already there simply are.
      const stars = [...el.querySelectorAll<HTMLElement>('.thing__star')]
      const fresh = stars.filter((st, k) => k < state.have && !st.classList.contains('is-lit'))
      stars.forEach((st, k) => st.classList.toggle('is-lit', k < state.have))
      if (!celebrate) return
      // Once, and seen: the room opens on the desk, and on a wide screen the
      // bookcase is out of the view, so the camera goes to the door first.
      // The third star lights; a breath; then the handle gives and the seam
      // comes alight.
      const obj = world.objects.find((o) => o.id === 'secret-door')
      if (obj) lookAt(obj)
      for (const st of fresh) st.classList.add('is-lighting')
      later(() => {
        for (const st of stars) st.classList.remove('is-lighting')
        el.classList.add('is-unlocking')
        lights.get('bookcase')?.classList.add('is-on')
        later(() => {
          el.classList.remove('is-unlocking')
          lights.get('bookcase')?.classList.remove('is-on')
        }, 2600)
      }, 900)
    },
    glanceSecret(): void {
      // A star just earned: the camera looks over to the door for a moment
      // and the new socket lights, then the camera comes back. The lock is
      // explained by being seen, not by being told.
      const el = roomEl.querySelector<HTMLElement>('[data-object="secret-door"]')
      const obj = world.objects.find((o) => o.id === 'secret-door')
      if (!el || !obj) return
      const was = { x: camera.x, y: camera.y }
      camera.moveTo(obj.rect.x + obj.rect.w / 2, obj.rect.y + obj.rect.h / 2)
      const lit = [...el.querySelectorAll<HTMLElement>('.thing__star.is-lit')]
      const newest = lit[lit.length - 1]
      later(() => {
        newest?.classList.add('is-lighting')
        later(() => newest?.classList.remove('is-lighting'), 900)
      }, 350)
      later(() => camera.moveTo(was.x, was.y), 1500)
    },
    hintSecret(): void {
      const el = roomEl.querySelector<HTMLElement>('[data-object="secret-door"]')
      if (!el) return
      el.classList.remove('is-hinting')
      void el.offsetWidth
      el.classList.add('is-hinting')
      later(() => el.classList.remove('is-hinting'), 900)
    },
    setWorld(w: string | null): void {
      if (w) scene.dataset['world'] = w
      else delete scene.dataset['world']
    },
    restoreCamera(): void {
      if (!parked) return
      camera.moveTo(parked.x, parked.y)
      parked = null
    },
    get world(): WorldLayout {
      return world
    },
    get crew(): readonly NpcHandle[] {
      return crew
    },
    get npc(): NpcHandle | null {
      return crew[0] ?? null
    },
    destroy(): void {
      carry.destroy()
      closeCrewMenu()
      for (const one of crew) one.destroy()
      ambient?.destroy()
      broom?.stop()
      broom = null
      crew = []
      crowd = null
      scenes = null
      dialogue = null
      for (const t of timers) clearTimeout(t)
      timers.clear()
      for (const fn of off) fn()
      off.length = 0
    },
  }
}
