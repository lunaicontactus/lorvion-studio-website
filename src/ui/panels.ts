/**
 * What the things in the room open.
 *
 * One accessible shell — dialog, focus trap, Escape, close, focus restore —
 * and a different presentation for every thing (PHASE 5). A touched thing
 * answers in the room first (its light, its sound: src/app/world.ts), then
 * its own cut-out grows out of it and the content is laid into the part of
 * the furniture that would hold it: the monitor's screen, the fridge behind
 * its doors, the paper out of the cabinet's drawer, the dial on the radio.
 * Nothing opens as a card. On a small screen the layer zooms into that
 * surface, so a phone gets the screen filling the window with the bezel round
 * it rather than a shrunken monitor (src/data/props.ts).
 *
 * Content comes from the central registries — PROJECTS, SITE_CONFIG, the
 * discovery pools — never from strings typed into a component.
 */
import { mochiCrew } from '@/data/sprites'
import { siteHref } from '@/systems/edition'
import { PROJECTS, STATE_LABEL, coverOf, localize, workHref } from '@/data/projects'
import { L, isEn } from '@/systems/i18n'
import { artworkFor, fullSrc, orientationOf, wallSrc } from '@/data/artwork'
import { contactRows } from '@/data/site'
import { ROOM_ART } from '@/data/world'
import { DOCUMENTS } from '@/data/documents'
import { CABINET_ITEMS } from '@/data/garage/shelf'
import type { CabinetItem } from '@/data/garage/shelf'
import { PARCEL_ENTRIES } from '@/data/garage/parcels'
import { nextNews } from '@/data/news'
import { FRIDGE_FOOD, FRIDGE_MEMOS, FRIDGE_SHOWN, fridgeDay } from '@/data/garage/fridge'
import { CABINET_ENTRIES } from '@/data/garage/cabinet'
import { LIMINAL_CASE_FILE } from '@/data/garage/caseFile'
import { CHANNELS, CAM_ANGLES, TV_ENTRIES, programmeOf } from '@/data/garage/tv'
import type { ChannelId, TvFrame } from '@/data/garage/tv'
import { RADIO_ENTRIES, STATIONS } from '@/data/garage/radio'
import { PLACE_PROPS, SIGNPOST_ARMS, type Place, type PlaceId } from '@/data/playground'
import type { ArchivePlace } from '@/data/archive'
import { WORKBENCH_ENTRIES } from '@/data/garage/workbench'
import { POLAROIDS, columnsFor, fullOf, scatter, type Polaroid } from '@/data/polaroids'
import { MEMOS, MEMO_AUTHOR } from '@/data/memos'
import type { WipPiece } from '@/data/garage/workbench'
import type { CabinetPaper } from '@/data/garage/cabinet'
import { GarageDiscoveryPool, hashString } from '@/systems/discovery'
import { PROPS, dialPosition } from '@/data/props'
import type { Frac, PropDef } from '@/data/props'
import type { DiscoveryEntry } from '@/systems/discovery'
import { seededRandom } from '@/scenes/npc'
import { sound } from '@/systems/sound'
import { save } from '@/systems/storage'
import { audio } from '@/systems/audio'
import { motion } from '@/systems/motion'
import type { ProjectConfig } from '@/types/project'

export interface PanelHost {
  /** Send the visitor to another thing in the room, e.g. shelf → PC. */
  readonly onGoTo?: (objectId: string) => void
  /** Called when a panel opens or closes, so the room can stop moving. */
  readonly onOpenChange?: (open: boolean) => void
  /** The visitor closed this themselves: the ✕, the backdrop, Escape. */
  readonly onClose?: () => void
  /** Something worth remembering happened. */
  readonly onProgress?: () => void
  /** A two-state thing in the room (the parcel) should be shown open or shut. */
  readonly onThingOpen?: (id: string, open: boolean) => void
  /** Where a thing is on screen, so what opens can grow out of it. */
  readonly rectOf?: (id: string) => DOMRect | null
  /**
   * The monitor is showing one game (its `world`), or none again. The room
   * lights itself from this; the panel colours itself from it.
   */
  readonly onWorldChange?: (world: string | null) => void
}

/** The only place a status is turned into words. */


/**
 * The picture, and the shape of it, in one attribute.
 *
 * Every box that shows a project's art reads `--shot` for its own proportions
 * rather than deciding on 16:9 and filling it. Without this the boxes and the
 * pictures disagree, and the way CSS settles that disagreement is by cutting
 * the picture.
 */
function shape(project: ProjectConfig): string {
  const cover = coverOf(project)
  if (!cover) return ' data-empty'
  // The work's own picture if it has one (LUMIORA's is its 3D world), else
  // the print on the wall.
  const piece = artworkFor(project.id)
  const w = project.hero?.w ?? piece?.width
  const h = project.hero?.h ?? piece?.height
  const ratio = w && h ? ` --shot:${w}/${h};` : ''
  return ` style="background-image:url('${cover}');${ratio}"`
}

/** The approved crew's own face, for things that belong to one of them. */
export function ownerPortrait(owner: string | undefined): string | null {
  if (!owner) return null
  return mochiCrew()
    ? `/assets/images/crew-mochi/${owner}/${owner}_portrait.webp`
    : `/assets/images/dokkaebi-v2/${owner}/idle/front/${owner}_idle_front_01.webp`
}

const OWNER_NAME: Readonly<Record<string, string>> = { momo: 'MOMO', nunu: 'NUNU', ruki: 'RUKI', yomi: 'YOMI', poko: 'POKO', reven: 'REVEN' }

/** Ids the pool has spent this visit, kept for the length of the tab. */
const SPENT_KEY = 'eungarage:discoverySpent'

function readSpent(): string[] {
  try {
    const raw = sessionStorage.getItem(SPENT_KEY)
    const v: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function writeSpent(ids: readonly string[]): void {
  try {
    sessionStorage.setItem(SPENT_KEY, JSON.stringify(ids))
  } catch {
    /* private mode: once-a-visit becomes once-a-page */
  }
}

function esc(t: string): string {
  return t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
}

export function todayKey(): string {
  return new Date().toISOString().slice(0, 10)
}

/** Remembered for this visit only: the door has already been tried. */
const DOOR_TRIED = 'eungarage:outsideDoorTried'

const ART = '/assets/images/garage'

export class Panels {
  #root: HTMLElement
  #shell: HTMLElement
  #body: HTMLElement
  #title: HTMLElement
  #open = false
  #lastFocus: HTMLElement | null = null
  #host: PanelHost
  /** Anything scheduled by the panel on screen, dropped when it leaves. */
  #timers = new Set<ReturnType<typeof setTimeout>>()
  /** Everything the room's things can bring out, and what they brought last. */
  readonly pool = new GarageDiscoveryPool(
    [...PARCEL_ENTRIES, ...CABINET_ENTRIES, ...TV_ENTRIES, ...RADIO_ENTRIES, ...WORKBENCH_ENTRIES],
    { spent: readSpent() },
  )
  #tvChannel = 0
  /** Which of the crew's notes is on top of the memory box; -1 until first opened. */
  #memo = -1
  #station = -1
  /** What is growing out of which thing, for the fit on open and on resize. */
  #prop: { readonly id: string; readonly def: PropDef | null; readonly anchor: 'above' | null; readonly aspect: number | null } | null = null
  #onResize = (): void => {
    if (!this.#open) return
    this.#fit()
    this.#relayout?.()
  }
  /** A tag anchored to a thing keeps up with it while the camera is still arriving. */
  #following = 0
  /**
   * Keys the panel on screen answers itself (the album's arrows), and what
   * Escape means inside it before it means "close" (the album: back from a
   * photo to the table). Both belong to whatever opened last and are dropped
   * with it.
   */
  #keys: ((e: KeyboardEvent) => boolean) | null = null
  /** Lays the panel out again when the window changes shape (the album's table). */
  #relayout: (() => void) | null = null
  #back: (() => boolean) | null = null

  constructor(root: HTMLElement, host: PanelHost = {}) {
    this.#root = root
    this.#host = host
    root.className = 'panel-layer'
    root.hidden = true
    root.innerHTML = `
      <div class="panel-layer__scrim" data-panel-scrim></div>
      <div class="panel" role="dialog" aria-modal="true" aria-labelledby="panelTitle"
           tabindex="-1" data-panel>
        <div class="panel__inner">
          <h2 class="panel__title" id="panelTitle" data-panel-title></h2>
          <div class="panel__body" data-panel-body></div>
          <button class="panel__close" type="button" data-panel-close aria-label="${L('닫기', 'Close')}">✕</button>
        </div>
      </div>`
    this.#shell = root.querySelector('[data-panel]')!
    this.#body = root.querySelector('[data-panel-body]')!
    this.#title = root.querySelector('[data-panel-title]')!

    root.querySelector('[data-panel-close]')!.addEventListener('click', () => {
      this.#host.onClose?.()
      this.close()
    })
    root.querySelector('[data-panel-scrim]')!.addEventListener('click', () => {
      this.#host.onClose?.()
      this.close()
    })
    document.addEventListener('keydown', (e) => {
      if (!this.#open) return
      if (e.key === 'Escape') return // the world closes and unwinds history
      if (e.key === 'Tab') {
        this.#trap(e)
        return
      }
      if (this.#keys?.(e)) e.preventDefault()
    })
    window.addEventListener('resize', this.#onResize)
  }

  get isOpen(): boolean {
    return this.#open
  }

  #trap(e: KeyboardEvent): void {
    // Rendered, not "has an offsetParent": a position:fixed control (the
    // close button) has none, and the parcel panel — whose only control it is —
    // let Tab walk out into the page behind (PHASE I, I-2).
    const f = [...this.#shell.querySelectorAll<HTMLElement>('button, a[href], input, [tabindex]:not([tabindex="-1"])')].filter(
      (el) => !el.hasAttribute('disabled') && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden',
    )
    if (!f.length) return
    const first = f[0]!
    const last = f[f.length - 1]!
    if (!this.#shell.contains(document.activeElement)) {
      e.preventDefault()
      first.focus()
    } else if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  /** Set when another object asked for a game: the PC opens on it directly. */
  #queued: string | null = null

  /** Ask the next PC opening to land on this game. */
  queueProject(id: string): void {
    this.#queued = id
  }

  #later(fn: () => void, ms: number): void {
    const t = setTimeout(() => {
      this.#timers.delete(t)
      fn()
    }, ms)
    this.#timers.add(t)
  }

  #clearTimers(): void {
    for (const t of this.#timers) clearTimeout(t)
    this.#timers.clear()
  }

  /**
   * Open the shell on some content. With `prop`, the content is a piece of
   * furniture growing out of the thing `prop.id` on screen: `def` is its
   * cut-out and surface; `anchor` puts a small tag above the thing instead;
   * `aspect` sizes a picture (the wall) by its own shape.
   */
  #show(kind: string, title: string, html: string,
    prop?: { readonly id: string; readonly def?: PropDef; readonly anchor?: 'above'; readonly aspect?: number }): void {
    this.#clearTimers()
    this.#keys = null
    this.#back = null
    this.#relayout = null
    this.#lastFocus = document.activeElement as HTMLElement | null
    this.#shell.dataset['kind'] = kind
    this.#root.dataset['kind'] = kind
    this.#prop = prop ? { id: prop.id, def: prop.def ?? null, anchor: prop.anchor ?? null, aspect: prop.aspect ?? null } : null
    if (prop) this.#root.dataset['prop'] = prop.id
    else delete this.#root.dataset['prop']
    this.#host.onWorldChange?.(null)
    this.#title.textContent = title
    this.#body.innerHTML = html
    this.#root.hidden = false
    if (prop) this.#fit()
    if (prop?.anchor) this.#follow()
    void this.#root.offsetWidth
    this.#root.classList.add('is-open')
    this.#open = true
    this.#host.onOpenChange?.(true)
    // Focus the dialog itself, not its first link: focusing a control near the
    // bottom scrolls the panel past its own title before anyone has read it.
    this.#shell.focus()
  }

  /**
   * Escape, before it closes anything: true if the panel on screen had a step
   * of its own to take back (a photo put down on the table), false if Escape
   * should close it.
   */
  stepBack(): boolean {
    return this.#open ? (this.#back?.() ?? false) : false
  }

  close(): void {
    if (!this.#open) return
    this.#clearTimers()
    this.#keys = null
    this.#back = null
    this.#relayout = null
    cancelAnimationFrame(this.#following)
    this.#open = false
    this.afterClose(this.#shell.dataset['kind'])
    this.#host.onWorldChange?.(null)
    this.#root.classList.remove('is-open')
    const done = (): void => {
      if (!this.#open) this.#root.hidden = true
    }
    setTimeout(done, 320)
    this.#host.onOpenChange?.(false)
    this.#lastFocus?.focus()
  }

  /**
   * Where the prop comes from and where it lands.
   *
   * From: the thing's own place on screen, small. To: the middle of the
   * window, at a size where the whole cut-out fits — unless that leaves its
   * surface smaller than can be read, in which case the cut-out is drawn
   * bigger than the window and shifted so the surface is what is centred:
   * the layer looks *into* the monitor, the television, the fridge.
   */
  #fit(): void {
    const prop = this.#prop
    const el = this.#body.querySelector<HTMLElement>('.prop')
    if (!prop || !el) return
    const vw = innerWidth
    const vh = innerHeight
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 78
    const top = navH + 8
    const availW = vw - 24
    const availH = vh - top - 12
    const centreY = top + availH / 2
    const at = this.#host.rectOf?.(prop.id) ?? null
    const fx = at ? at.left + at.width / 2 - vw / 2 : 0
    const fy = at ? at.top + at.height / 2 - vh / 2 : 0
    el.style.setProperty('--fx', `${fx.toFixed(1)}px`)
    el.style.setProperty('--fy', `${fy.toFixed(1)}px`)
    // The layer's middle is the middle of the space under the nav.
    const midShift = centreY - vh / 2

    if (prop.anchor === 'above' && at) {
      // A tag over the thing: no growing to the middle, it sits on the box.
      const h = el.offsetHeight || 120
      let ty = at.top - h / 2 - 10 - vh / 2
      ty = Math.max(top + h / 2 - vh / 2, ty)
      // Kept on the screen sideways too, with its tail still over the box: a
      // box near the edge of a phone took half the tag off it (PHASE I, I-15).
      const half = (el.offsetWidth || 280) / 2
      const tx = Math.max(12 + half - vw / 2, Math.min(vw / 2 - 12 - half, fx))
      el.style.setProperty('--tail', `${Math.max(-half + 18, Math.min(half - 18, fx - tx)).toFixed(1)}px`)
      el.style.setProperty('--tx', `${tx.toFixed(1)}px`)
      el.style.setProperty('--ty', `${ty.toFixed(1)}px`)
      el.style.setProperty('--fs', '0.6')
      return
    }
    if (prop.aspect) {
      // A picture: as big as the window allows at its own shape, with room
      // for its caption under it.
      // Room for the caption: under the picture, or beside it on a short window.
      const beside = vh <= 520
      const w = beside
        ? Math.min(availW * 0.92 - 194, availH * 0.94 * prop.aspect)
        : Math.min(availW * 0.92, (availH * 0.94 - 74) * prop.aspect)
      el.style.setProperty('--w', `${Math.round(w)}px`)
      // With the caption beside it, the pair is what is centred.
      el.style.setProperty('--tx', beside ? '-92px' : '0px')
      el.style.setProperty('--ty', `${midShift.toFixed(1)}px`)
      el.style.setProperty('--fs', '0.3')
      return
    }
    const def = prop.def
    if (!def) return
    const ratio = def.h / def.w
    const s = def.surface
    // A phone on its side, for a thing that lays its contents out beside it:
    // the whole cut-out on the left, two columns on the right, the three
    // centred together. Nothing is zoomed past the window.
    const tray = !!def.trayBeside && vh <= 520 && vw > vh
    el.classList.toggle('is-tray', tray)
    if (tray) {
      const gap = 14
      // Everything stays left of the panel's close button, which sits in the
      // top right corner: a column under it would give part of a tab to it.
      const close = this.#body.closest('[data-panel-root]')?.querySelector<HTMLElement>('.panel__close')?.getBoundingClientRect()
      const right = close && close.width > 0 ? Math.min(vw - 12, close.left - 8) : vw - 12
      const left = 12
      const room = right - left
      let wTray = Math.min(availH * 0.96 / ratio, room * 0.4)
      const col = Math.max(150, Math.min(250, Math.floor((room - wTray - gap * 2) / 2)))
      wTray = Math.min(wTray, room - col * 2 - gap * 2)
      const whole = wTray + gap + col + gap + col
      // The cut-out's own centre, so that the three together fill left..right.
      const cx = left + (room - whole) / 2 + wTray / 2
      el.style.setProperty('--w', `${Math.round(wTray)}px`)
      el.style.setProperty('--tray-col', `${col}px`)
      el.style.setProperty('--tray-gap', `${gap}px`)
      el.style.setProperty('--tx', `${(cx - vw / 2).toFixed(1)}px`)
      el.style.setProperty('--ty', `${midShift.toFixed(1)}px`)
      return
    }
    // A tall window keeps room under the cut-out when the thing asks for it;
    // a wide one has room beside it already.
    const below = def.reserveBelow && vh > vw ? Math.min(def.reserveBelow, availH * 0.46) : 0
    let w = Math.min(availW * 0.94, ((availH - below) * 0.94) / ratio)
    let tx = 0
    let ty = midShift - below / 2
    const surfaceW = w * s.w
    const surfaceH = w * ratio * s.h
    if (surfaceW < def.min.w || surfaceH < def.min.h) {
      // Into the surface. As big as it needs to be to read, but never past
      // what the window can show of the surface itself.
      const need = Math.max(def.min.w / s.w, def.min.h / (s.h * ratio))
      const cap = Math.min((availW * 0.96) / s.w, (availH * 0.96) / (s.h * ratio))
      w = Math.min(Math.max(need, w), cap)
      tx = -(s.x + s.w / 2 - 0.5) * w
      ty = midShift - below / 2 - (s.y + s.h / 2 - 0.5) * w * ratio
    }
    el.style.setProperty('--w', `${Math.round(w)}px`)
    el.style.setProperty('--tx', `${tx.toFixed(1)}px`)
    el.style.setProperty('--ty', `${ty.toFixed(1)}px`)
    if (def.reserveBelow) {
      // What is left of the window for the shelf's card: under the cut-out on
      // a tall window, beside it from 20% (13% when short) down on a wide one.
      const h = w * ratio
      const cutTop = vh / 2 + ty - h / 2
      const from = vw >= vh ? cutTop + h * (vh <= 520 ? 0.13 : 0.2) : cutTop + h + 10
      el.style.setProperty('--card-room', `${Math.max(140, Math.floor(vh - from - 12))}px`)
    }
    // A control the window cannot show is not one to reach (PHASE I, I-5): on
    // a phone the zoom into the tube leaves the channel knobs off the side, and
    // Tab still stopped on them. The numbers on the bezel change the channel.
    const k = def.parts?.['knobs']
    if (k) {
      const h = w * ratio
      const kx = vw / 2 + tx - w / 2 + k.x * w
      const ky = vh / 2 + ty - h / 2 + k.y * h
      el.classList.toggle('is-knobs-out', kx < 0 || kx + k.w * w > vw || ky < top || ky + k.h * h > vh)
    }
    if (def.body && at && at.height > 0) {
      // Out of the painted thing (after PHASE F): its body starts at the
      // thing's own height and over the thing's own middle.
      const b = def.body
      const fs = Math.max(0.08, Math.min(1, at.height / (w * ratio * b.h)))
      const bx = (b.x + b.w / 2 - 0.5) * w * fs
      const by = (b.y + b.h / 2 - 0.5) * w * ratio * fs
      el.style.setProperty('--fx', `${(fx - bx).toFixed(1)}px`)
      el.style.setProperty('--fy', `${(fy - by).toFixed(1)}px`)
      el.style.setProperty('--fs', fs.toFixed(3))
    } else {
      el.style.setProperty('--fs', '0.32')
    }
    el.classList.toggle('is-zoomed', w > availW || w * ratio > availH)
  }

  /**
   * The camera is still easing toward the thing when its tag opens, so for
   * a second the tag is re-placed every frame; after that the room is still.
   */
  #follow(): void {
    cancelAnimationFrame(this.#following)
    const until = performance.now() + 1200
    const step = (): void => {
      if (!this.#open || !this.#prop?.anchor) return
      this.#fit()
      if (performance.now() < until) this.#following = requestAnimationFrame(step)
    }
    this.#following = requestAnimationFrame(step)
  }

  /** A slice of the cut-out, for a part that moves on its own (a door). */
  static #slice(def: PropDef, part: Frac, cls: string, extra = '', inner = ''): string {
    const pos = (v: number, size: number): number => (size >= 1 ? 0 : (v / (1 - size)) * 100)
    return `<div class="prop__part ${cls}" style="left:${part.x * 100}%;top:${part.y * 100}%;width:${part.w * 100}%;height:${part.h * 100}%;`
      + `background-image:url('${def.art}');background-size:${(100 / part.w).toFixed(2)}% ${(100 / part.h).toFixed(2)}%;`
      + `background-position:${pos(part.x, part.w).toFixed(2)}% ${pos(part.y, part.h).toFixed(2)}%" ${extra}>${inner}</div>`
  }

  /** A region of the cut-out to lay content into. */
  static #region(part: Frac, cls: string, inner: string, extra = ''): string {
    return `<div class="${cls}" style="left:${part.x * 100}%;top:${part.y * 100}%;width:${part.w * 100}%;height:${part.h * 100}%" ${extra}>${inner}</div>`
  }

  /** The cut-out with its content. */
  static #furniture(id: string, def: PropDef, inner: string, cls = ''): string {
    // The old family names stay on the root (tvset, radio…) for the specs
    // and the world that select on them.
    const family: Record<string, string> = { tv: 'tvset', radio: 'radio', cabinet: 'cabinet', shelf: 'shelfcase', workbench: 'bench-top', pc: 'monitor', fridge: 'icebox', 'outside-door': 'door' }
    return `<div class="prop prop--${id} ${family[id] ?? ''} ${cls}" data-prop="${id}" style="--ratio:${def.w}/${def.h}">
      <img class="prop__art" src="${def.art}" alt="" decoding="async">
      ${inner}
    </div>`
  }

  /** Remember a touch, once. */
  #touch(id: string): void {
    if (save.data.touched.includes(id)) return
    save.update((d) => {
      d.touched.push(id)
    })
    this.#host.onProgress?.()
  }

  // ── The PC: the monitor is the interface ────────────────────────────────
  openPc(): void {
    this.#touch('pc')
    const def = PROPS['pc']!
    this.#show(
      'pc',
      'EUNGARAGE OS',
      Panels.#furniture('pc', def, Panels.#region(def.surface, 'prop__surface crt', `
         <div class="crt__screen">
           <p class="crt__boot" data-crt-boot>EUNGARAGE OS<span aria-hidden="true">_</span></p>
           <div class="crt__view" data-crt-view></div>
         </div>`, 'data-crt')),
      { id: 'pc', def },
    )
    // A short boot, because this is a monitor waking up, not an operating
    // system starting. Anything longer is a wait, not an effect.
    const view = this.#body.querySelector<HTMLElement>('[data-crt-view]')
    if (!view) return
    const showList = (): void => {
      this.#body.querySelector('[data-crt-boot]')?.classList.add('is-done')
      const wanted = this.#queued
      this.#queued = null
      const project = wanted ? PROJECTS.find((p) => p.id === wanted) : undefined
      if (project) this.#pcDetail(view, project)
      else this.#pcList(view)
    }
    if (motion.reduced) showList()
    else this.#later(showList, 300)
  }

  /**
   * The monitor's desktop (SITE UPGRADE PHASE D): the five works, then the
   * studio's three things — ARCHIVE, MAIL, TRASH. Not any real system's
   * desktop: felt icons on the studio's own screen. A work's icon goes to its
   * page (the tube folds first); MAIL goes to the contact page; ARCHIVE has
   * no page yet (PHASE G), so it says so in a word and goes nowhere; TRASH is
   * a joke. The works' pictures are the small wall prints, fetched only now
   * that the monitor is on.
   */
  #pcList(view: HTMLElement): void {
    this.#host.onWorldChange?.(null)
    const pic = (p: ProjectConfig): string => {
      const piece = artworkFor(p.id)
      return piece ? wallSrc(piece) : coverOf(p) ?? ''
    }
    view.innerHTML = `<p class="hub__head">EUNGARAGE</p>
      <div class="desk" data-desk data-works>
        ${PROJECTS.map((p) => `
        <a class="desk__icon desk__icon--work" href="${workHref(p.id)}" data-game="${p.id}">
          <span class="desk__pic"${pic(p) ? ` style="background-image:url('${pic(p)}')"` : ' data-empty'}></span>
          <span class="desk__name">${esc(p.title)}</span>
        </a>`).join('')}
        <a class="desk__icon desk__icon--sys" href="${siteHref('/archive.html')}" data-desk-item="archive">
          <span class="desk__glyph desk__glyph--folder" aria-hidden="true"></span><span class="desk__name">ARCHIVE</span>
        </a>
        <a class="desk__icon desk__icon--sys" href="/contact.html" data-desk-item="mail">
          <span class="desk__glyph desk__glyph--mail" aria-hidden="true"></span><span class="desk__name">MAIL</span>
        </a>
        <button class="desk__icon desk__icon--sys" type="button" data-desk-item="trash">
          <span class="desk__glyph desk__glyph--trash" aria-hidden="true"></span><span class="desk__name">TRASH</span>
        </button>
      </div>
      <p class="desk__say" data-desk-say aria-live="polite"></p>`
    const say = view.querySelector<HTMLElement>('[data-desk-say]')!
    const speak = (line: string): void => {
      audio.play('pc_click', 0.2)
      say.textContent = ''
      say.classList.remove('is-in')
      void say.offsetWidth
      say.textContent = line
      say.classList.add('is-in')
    }
    view.querySelector('[data-desk-item="trash"]')?.addEventListener('click', () => speak(L('그건 진짜 버린 거야.', 'That one really is thrown away.')))
    // Out of the room through the monitor: the screen folds to a line, then
    // the page. A modified click is the visitor's own (a new tab).
    const leave = (a: HTMLAnchorElement, e: MouseEvent, before?: () => void): void => {
      before?.()
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0 || motion.reduced) return
      e.preventDefault()
      audio.play('pc_click', 0.22)
      view.closest('.crt')?.classList.add('is-leaving')
      this.#later(() => location.assign(a.href), 420)
    }
    for (const a of view.querySelectorAll<HTMLAnchorElement>('[data-game]')) {
      // The work's own light over the room while its icon is pointed at or
      // has the keyboard (the monitor's old "showing a game" wash, kept).
      const world = PROJECTS.find((p) => p.id === a.dataset['game'])?.world ?? null
      const on = (): void => this.#host.onWorldChange?.(world)
      const offWorld = (): void => this.#host.onWorldChange?.(null)
      // Pointed at means moved onto: the desktop opens where the PC was
      // clicked, and an icon that merely appears under a resting cursor gets a
      // hover it was never given. Only a pointer that moves lights the room.
      a.addEventListener('pointermove', (e) => {
        if ((e.movementX || e.movementY) && !a.matches('[data-lit]')) {
          a.dataset['lit'] = ''
          on()
        }
      })
      a.addEventListener('pointerleave', () => { delete a.dataset['lit'] })
      a.addEventListener('focus', on)
      a.addEventListener('pointerleave', offWorld)
      a.addEventListener('blur', offWorld)
      a.addEventListener('click', (e) => leave(a, e, () => {
        on()
        const id = a.dataset['game']!
        if (!save.data.visitedProjects.includes(id)) {
          save.update((d) => { d.visitedProjects.push(id) })
          this.#host.onProgress?.()
        }
      }))
    }
    // MAIL and, since PHASE G, ARCHIVE: the public record room is a page.
    for (const a of view.querySelectorAll<HTMLAnchorElement>('a[data-desk-item]')) {
      a.addEventListener('click', (e) => leave(a, e))
    }
  }

  /** One work, still inside the monitor. Leaving the room is a deliberate act. */
  #pcDetail(view: HTMLElement, raw: ProjectConfig): void {
    const project = localize(raw)
    this.#host.onWorldChange?.(project.world)
    if (!save.data.visitedProjects.includes(project.id)) {
      save.update((d) => {
        d.visitedProjects.push(project.id)
      })
      this.#host.onProgress?.()
    }
    const links = project.links
      .filter((l) => l.href)
      .map((l) => `<a class="crtgame__link" href="${l.href}">${l.label} <span aria-hidden="true">↗</span></a>`)
      .join('')
    view.innerHTML = `
      <div class="crtgame">
        <button class="crtgame__back" type="button" data-crt-back>
          <span aria-hidden="true">←</span> WORKS
        </button>
        <div class="crtgame__body">
          <div class="crtgame__art"${shape(project)}></div>
          <div class="crtgame__text">
            <h3 class="crtgame__name">${project.title}</h3>
            <p class="crtgame__tag">${project.tagline}</p>
            ${isEn ? '' : `<p class="crtgame__tag crtgame__tag--ko">${project.taglineKo}</p>`}
            <dl class="crtgame__facts">
              <div><dt>TYPE</dt><dd>${project.kind}</dd></div>
              <div><dt>GENRE</dt><dd>${project.genre}</dd></div>
              <div><dt>STATUS</dt><dd>${STATE_LABEL[project.releaseState]}</dd></div>
            </dl>
            <div class="crtgame__links">${links}<a class="crtgame__full" href="${workHref(project.id)}" data-crt-open>${L('작업대 열어 보기', 'Open its workbench')} <span aria-hidden="true">↗</span></a></div>
          </div>
        </div>
      </div>`
    view.querySelector('[data-crt-back]')?.addEventListener('click', () => {
      audio.play('pc_click', 0.22)
      this.#pcList(view)
    })
    // Into the work's own page through the monitor: the screen flares and
    // folds to a line, the way an old set does, and only then does the page
    // change — the garage is not left in a cut. A modified click is the
    // visitor's own (a new tab), and goes as it is.
    const open = view.querySelector<HTMLAnchorElement>('[data-crt-open]')
    open?.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0 || motion.reduced) return
      e.preventDefault()
      audio.play('pc_click', 0.22)
      view.closest('.crt')?.classList.add('is-leaving')
      this.#later(() => location.assign(open.href), 420)
    })
    view.querySelector<HTMLElement>('[data-crt-back]')?.focus()
  }

  /** Draw from the pool, and remember what a visit has used up. */
  #draw(category: Parameters<GarageDiscoveryPool['draw']>[0]): DiscoveryEntry | null {
    const e = this.pool.draw(category)
    writeSpent(this.pool.spent)
    return e
  }

  /** The owner's face and name, for a thing that belongs to someone. */
  #owner(owner: string | undefined): string {
    const face = ownerPortrait(owner)
    if (!face || !owner) return ''
    return `<span class="owner"><img class="owner__face" src="${face}" alt="" decoding="async"><span class="owner__name">${OWNER_NAME[owner]}</span></span>`
  }

  /** The next time the TV is opened, open it on this channel. */
  preferChannel(id: ChannelId): void {
    this.#tvChannel = Math.max(0, CHANNELS.findIndex((c) => c.id === id))
  }

  // ── The TV: the tube is the screen, the knobs change the channel ─────────
  openTv(channel?: ChannelId): void {
    this.#touch('tv')
    if (channel) this.#tvChannel = Math.max(0, CHANNELS.findIndex((c) => c.id === channel))
    const def = PROPS['tv']!
    const parts = def.parts!
    this.#show(
      'tv',
      'EUNGARAGE TV',
      Panels.#furniture('tv', def, `
        ${Panels.#region(def.surface, 'prop__surface tvset__screen', `
           <p class="tvset__static" data-tv-static aria-hidden="true"></p>
           <p class="tvset__ch" data-tv-ch aria-live="polite"></p>
           <div class="tvset__view" data-tv-view></div>`, 'data-tv-screen')}
        ${Panels.#region(parts['knobs']!, 'tvset__knobs', `
           <button class="tvset__knob" type="button" data-tv-prev aria-label="${L('이전 채널', 'Previous channel')}"><span aria-hidden="true">‹</span></button>
           <button class="tvset__knob" type="button" data-tv-next aria-label="${L('다음 채널', 'Next channel')}"><span aria-hidden="true">›</span></button>`)}
        ${Panels.#region(parts['bezel']!, 'tvset__dial', CHANNELS.map((c, i) =>
          `<button class="tvset__num" type="button" data-tv-go="${i}" aria-label="${c.number} ${c.name}">${c.number.slice(2)}</button>`).join(''))}`,
      ),
      { id: 'tv', def },
    )
    const view = this.#body.querySelector<HTMLElement>('[data-tv-view]')!
    const set = this.#body.querySelector<HTMLElement>('[data-prop="tv"]')!
    set.dataset['tv'] = ''
    const label = this.#body.querySelector<HTMLElement>('[data-tv-ch]')!

    const render = (): void => {
      const ch = CHANNELS[this.#tvChannel]!
      set.dataset['channel'] = ch.id
      label.textContent = `${ch.number} ${ch.name}`
      for (const b of this.#body.querySelectorAll<HTMLElement>('[data-tv-go]')) {
        const on = Number(b.dataset['tvGo']) === this.#tvChannel
        b.setAttribute('aria-pressed', String(on))
        // On a phone the dial is wider than the bezel and slides; keep the
        // channel that is on in the middle of it (the dial only, never the page).
        const dial = b.parentElement!
        if (on && dial.scrollWidth > dial.clientWidth) {
          dial.scrollLeft = b.offsetLeft - (dial.clientWidth - b.offsetWidth) / 2
        }
      }
      if (ch.id === 'news') {
        const n = this.#draw('tv')
        view.innerHTML = n ? `<div class="tvnews" data-tv-news="${n.id}">
            <span class="tvnews__tag">${esc(n.title)}</span>
            <p class="tvnews__line">${esc(n.description)}</p>
            <span class="tvnews__ticker" aria-hidden="true">EUNGARAGE NEWS · LIVE FROM THE GARAGE ·</span>
          </div>` : ''
      } else if (ch.id === 'cam') {
        const wide = innerWidth >= innerHeight
        const angles = CAM_ANGLES[wide ? 'landscape' : 'portrait']
        const room = ROOM_ART[wide ? 'landscape' : 'portrait']
        const i = Math.floor(Math.random() * angles.length)
        const a = angles[i]!
        const scale = 100 / a.w
        view.innerHTML = `<div class="tvcam" data-tv-cam="${i}" role="img" aria-label="${esc(a.label)}"
            style="background-image:url('${room.src}');background-size:${room.w * scale}% auto;background-position:${(a.x / (room.w - a.w)) * 100}% ${(a.y / (room.h - a.h)) * 100}%">
            <span class="tvcam__rec">● REC</span><span class="tvcam__label">${esc(a.label)}</span>
            <span class="tvcam__time" data-tv-time></span>
          </div>`
        const t = view.querySelector<HTMLElement>('[data-tv-time]')
        if (t) t.textContent = new Date().toTimeString().slice(0, 8)
      } else if (programmeOf(ch.id)) {
        this.#tvProgramme(view, programmeOf(ch.id)!)
      } else if (ch.id === 'contact') {
        const rows = contactRows()
        view.innerHTML = rows.length
          ? `<div class="tvcontact"><p class="tvrow__brand">EUNGARAGE</p>${rows.map((r) => `<div class="tvrow">
               <span class="tvrow__label">${r.label}</span>
               <a class="tvrow__value" href="${r.href}">${r.value}</a>
               <button class="tvrow__copy" type="button" data-copy="${r.value}" aria-label="${L(`${r.label} 복사`, `Copy ${r.label}`)}">COPY</button>
             </div>`).join('')}<a class="tvrow__more" href="./studio.html">STUDIO <span aria-hidden="true">↗</span></a></div>`
          : '<p class="tvrow__none">NO SIGNAL</p>'
        for (const btn of view.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
          btn.addEventListener('click', async () => {
            try {
              await navigator.clipboard.writeText(btn.dataset['copy'] ?? '')
              btn.textContent = 'COPIED'
              btn.classList.add('is-copied')
              this.#later(() => {
                btn.textContent = 'COPY'
                btn.classList.remove('is-copied')
              }, 1600)
            } catch {
              btn.textContent = 'SELECT'
            }
          })
        }
      } else {
        view.innerHTML = '<p class="tvrow__none" data-tv-nosignal>NO SIGNAL</p>'
      }
    }
    const tune = (i: number, first = false): void => {
      this.#tvChannel = (i + CHANNELS.length) % CHANNELS.length
      this.#clearTimers()
      set.classList.add('is-warming')
      view.innerHTML = ''
      // The set's own click on a channel change; the power-on sound was the
      // room's, when the thing was touched.
      if (!first) audio.play('tv_channel', 0.22)
      const settle = (): void => {
        set.classList.remove('is-warming')
        render()
      }
      if (motion.reduced) settle()
      else this.#later(settle, 220)
    }
    this.#body.querySelector('[data-tv-prev]')!.addEventListener('click', () => tune(this.#tvChannel - 1))
    this.#body.querySelector('[data-tv-next]')!.addEventListener('click', () => tune(this.#tvChannel + 1))
    for (const b of this.#body.querySelectorAll<HTMLElement>('[data-tv-go]')) {
      b.addEventListener('click', () => tune(Number(b.dataset['tvGo'])))
    }
    tune(this.#tvChannel, true)
  }

  /**
   * One work on the air (PHASE D): its pictures in turn, its state, the way
   * to its page. A frame is fetched when it comes up, not before; with less
   * motion asked for, the set does not change picture by itself — the
   * visitor does, with the dots.
   */
  #tvProgramme(view: HTMLElement, prog: { readonly work: string; readonly frames: readonly TvFrame[] }): void {
    const found = PROJECTS.find((x) => x.id === prog.work)
    if (!found) return
    const p = localize(found)
    const frames = prog.frames.filter((f) => f.src)
    view.innerHTML = `<div class="tvwork" data-tv-work="${p.id}" style="--accent:${p.accent}">
        <div class="tvwork__frames" data-tv-frames></div>
        <div class="tvwork__info">
          <span class="tvwork__name">${esc(p.title)}</span>
          <span class="tvwork__meta">${esc(p.genre)} · ${STATE_LABEL[p.releaseState]}</span>
          <a class="tvwork__go" href="${workHref(p.id)}" data-tv-view-project>VIEW PROJECT <span aria-hidden="true">›</span></a>
        </div>
        ${frames.length > 1 ? `<div class="tvwork__dots" role="group" aria-label="${L('장면', 'Scenes')}">${frames.map((f, i) =>
          `<button class="tvwork__dot" type="button" data-tv-frame="${i}" aria-label="${esc(f.caption || L(`장면 ${i + 1}`, `Scene ${i + 1}`))}"></button>`).join('')}</div>` : ''}
      </div>`
    const host = view.querySelector<HTMLElement>('[data-tv-frames]')!
    let at = -1
    const show = (i: number): void => {
      at = (i + frames.length) % frames.length
      const f = frames[at]!
      // Each frame is made when it comes up: the set never fetches a work's
      // whole programme just because it was switched on.
      const el = f.kind === 'video'
        ? Object.assign(document.createElement('video'), { src: f.src, muted: true, loop: true, playsInline: true, autoplay: !motion.reduced, poster: f.poster ?? '' })
        : Object.assign(document.createElement('img'), { src: f.src, alt: f.caption, decoding: 'async' })
      el.className = 'tvwork__frame'
      host.replaceChildren(el)
      for (const d of view.querySelectorAll<HTMLElement>('[data-tv-frame]')) {
        d.setAttribute('aria-pressed', String(Number(d.dataset['tvFrame']) === at))
      }
    }
    for (const d of view.querySelectorAll<HTMLElement>('[data-tv-frame]')) {
      d.addEventListener('click', () => show(Number(d.dataset['tvFrame'])))
    }
    show(0)
    if (frames.length > 1 && !motion.reduced) {
      const step = (): void => {
        if (!view.isConnected || !view.querySelector(`[data-tv-work="${p.id}"]`)) return
        show(at + 1)
        this.#later(step, 3500)
      }
      this.#later(step, 3500)
    }
    // Into the work's page the way the PC does it: the tube folds, then the page.
    const go = view.querySelector<HTMLAnchorElement>('[data-tv-view-project]')
    go?.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0 || motion.reduced) return
      e.preventDefault()
      this.#body.querySelector('[data-prop="tv"]')?.classList.add('is-leaving')
      this.#later(() => location.assign(go.href), 380)
    })
  }

  // ── The radio: the dial is the tuner, the left knob is the power ─────────
  openRadio(): void {
    this.#touch('radio')
    const def = PROPS['radio']!
    const parts = def.parts!
    // The stations sit in a row across the grille, not hung over the dial at
    // their frequencies: there four buttons shared a dial 150 px wide on a
    // phone, at 5.6 px type and 34 px tall (PHASE I, I-6). The needle still
    // shows where on the dial each one is.
    this.#show(
      'radio',
      'NIGHT RADIO',
      Panels.#furniture('radio', def, `
        ${Panels.#region(parts['grille']!, 'radio__face', `
           <p class="radio__freq" data-radio-freq aria-live="polite">OFF</p>`)}
        ${Panels.#region(parts['dial']!, 'radio__dial', `
           <span class="radio__needle" data-radio-needle aria-hidden="true"></span>
           <span class="radio__glow" aria-hidden="true"></span>`)}
        <div class="radio__stations" role="radiogroup" aria-label="${L('방송국', 'Stations')}" style="left:${(parts['grille']!.x + 0.05) * 100}%;width:${(parts['grille']!.w - 0.1) * 100}%;bottom:${(1 - (parts['dial']!.y - 0.075)) * 100}%">
          ${STATIONS.map((st, i) => `<button class="radio__st" type="button" role="radio" aria-checked="false" data-station="${i}"><b>${st.freq}</b><span>${st.name}</span></button>`).join('')}
        </div>
        ${Panels.#region(parts['left']!, 'radio__knob radio__knob--power', `
           <button class="radio__power" type="button" data-radio-power aria-pressed="false" aria-label="${L('소리 켜기', 'Turn sound on')}"><span class="radio__mark" aria-hidden="true"></span></button>`)}
        ${Panels.#region(parts['right']!, 'radio__knob radio__knob--tune', `
           <button class="radio__next" type="button" data-radio-next aria-label="${L('다음 방송국', 'Next station')}"><span class="radio__mark" aria-hidden="true"></span></button>`)}
        <p class="radio__talk" data-radio-talk></p>`,
      ),
      { id: 'radio', def },
    )
    const radio = this.#body.querySelector<HTMLElement>('[data-prop="radio"]')!
    radio.dataset['radio'] = ''
    const freq = this.#body.querySelector<HTMLElement>('[data-radio-freq]')!
    const talk = this.#body.querySelector<HTMLElement>('[data-radio-talk]')!
    const needle = this.#body.querySelector<HTMLElement>('[data-radio-needle]')!
    const power = this.#body.querySelector<HTMLButtonElement>('[data-radio-power]')!

    // The radio has its own switch (WORLD 2.4): the site's sound switch is
    // the master, the knob on the left is the radio's. The dial shows the
    // station it is on, or was left on.
    const playing = STATIONS.findIndex((s) => s.id === audio.station)
    if (playing >= 0) this.#station = playing
    const paint = (): void => {
      const on = audio.radioOn
      power.setAttribute('aria-pressed', String(on))
      power.setAttribute('aria-label', on ? L('라디오 끄기', 'Turn the radio off') : L('라디오 켜기', 'Turn the radio on'))
      radio.dataset['on'] = String(on)
      const st = STATIONS[this.#station]
      radio.dataset['station'] = st?.id ?? ''
      // The station buttons only: the radio itself carries data-station too (just
      // above), and got an aria-checked it may not have (axe, PHASE I, I-12).
      for (const b of this.#body.querySelectorAll<HTMLElement>('.radio__st[data-station]')) {
        b.setAttribute('aria-checked', String(Number(b.dataset['station']) === this.#station))
      }
      if (st) needle.style.setProperty('--at', `${(dialPosition(Number(st.freq)) * 100).toFixed(1)}%`)
      freq.textContent = on && st ? `FM ${st.freq} · ${st.name}` : on ? 'FM · · ·' : 'OFF'
    }
    const segment = (): void => {
      const st = STATIONS[this.#station]
      if (st?.id === 'news') {
        const seg = this.#draw('radio')
        talk.textContent = seg ? `${seg.title} — ${seg.description}` : ''
        talk.dataset['segment'] = seg?.id ?? ''
      } else {
        talk.textContent = ''
        delete talk.dataset['segment']
      }
    }
    // Asking to hear the radio is asking for sound: the master switch comes
    // on with it if it was off.
    const withSound = (fn: () => void): void => {
      if (sound.enabled) fn()
      else void sound.setEnabled(true).then(fn)
    }
    const tuneTo = (i: number): void => {
      this.#station = (i + STATIONS.length) % STATIONS.length
      const st = STATIONS[this.#station]!
      // No click for a station: the station itself is what changes (the
      // old one down, the new one up). The knob's click is the knob's.
      if (audio.radioOn) audio.tuneStation(st.id)
      else audio.setRadio(true, st.id)
      segment()
      paint()
    }
    for (const b of this.#body.querySelectorAll<HTMLElement>('.radio__st[data-station]')) {
      b.addEventListener('click', () => withSound(() => tuneTo(Number(b.dataset['station']))))
    }
    this.#body.querySelector('[data-radio-next]')!.addEventListener('click', () => withSound(() => tuneTo(this.#station + 1)))
    power.addEventListener('click', () => {
      if (audio.radioOn) {
        audio.setRadio(false)
        talk.textContent = ''
        delete talk.dataset['segment']
        paint()
        return
      }
      withSound(() => {
        // On: the station it was left on, or the first time, NIGHT.
        const id = STATIONS[this.#station]?.id
        audio.setRadio(true, id)
        this.#station = STATIONS.findIndex((s) => s.id === audio.station)
        segment()
        paint()
      })
    })
    paint()
  }

  // ── The fridge: the doors open, and today is on the shelves inside ───────
  openFridge(day = fridgeDay()): void {
    this.#touch('fridge')
    const rng = seededRandom(hashString(`fridge:${day}`))
    const todays = new GarageDiscoveryPool([...FRIDGE_FOOD], { random: rng, recent: 0 }).drawMany('fridge', FRIDGE_SHOWN)
    const memo = new GarageDiscoveryPool([...FRIDGE_MEMOS], { random: seededRandom(hashString(`memo:${day}`)) }).draw('fridge')
    const def = PROPS['fridge']!
    const parts = def.parts!
    const upper = todays.slice(0, 2)
    const lower = todays.slice(2)
    const tile = (i: DiscoveryEntry): string => `<li>
           <button class="chill" type="button" data-item="${i.id}">
             <span class="chill__art"${i.asset ? ` style="background-image:url('${i.asset}')"` : ' data-empty'}></span>
             <span class="chill__label">${esc(i.title)}</span>
           </button>
         </li>`
    this.#show(
      'fridge',
      L('오늘의 냉장고', 'Today’s fridge'),
      Panels.#furniture('fridge', def, `
        ${Panels.#region(def.surface, 'prop__surface fridge fridge__inside', `
           <div class="fridge__light" aria-hidden="true"></div>
           <ul class="fridge__shelves fridge__shelves--top">${upper.map(tile).join('')}</ul>
           ${memo ? `<p class="fridge__memo" data-fridge-memo="${memo.id}">${esc(memo.description)}</p>` : ''}
           <ul class="fridge__shelves fridge__shelves--low">${lower.map(tile).join('')}</ul>
           <p class="fridge__say" data-fridge-say aria-live="polite"></p>`, 'data-fridge')}
        ${Panels.#slice(def, parts['upper']!, 'fridge__door fridge__door--upper', 'data-fridge-door="upper"', '<span class="fridge__liner" aria-hidden="true"></span>')}
        ${Panels.#slice(def, parts['lower']!, 'fridge__door fridge__door--lower', 'data-fridge-door="lower"', '<span class="fridge__liner" aria-hidden="true"></span>')}
`,
      ),
      { id: 'fridge', def },
    )
    const prop = this.#body.querySelector<HTMLElement>('[data-prop="fridge"]')!
    prop.dataset['day'] = day
    // The doors swing once the fridge has arrived; the light inside comes
    // with them (the room's own light was already on when it was touched).
    const swing = (): void => prop.classList.add('is-open')
    if (motion.reduced) swing()
    else this.#later(swing, 260)
    const say = this.#body.querySelector<HTMLElement>('[data-fridge-say]')
    for (const btn of this.#body.querySelectorAll<HTMLElement>('[data-item]')) {
      btn.addEventListener('click', () => {
        const item = todays.find((i) => i.id === btn.dataset['item'])
        if (!item || !say) return
        say.textContent = item.description
        say.classList.remove('is-said')
        void say.offsetWidth
        say.classList.add('is-said')
      })
    }
  }

  // ── The parcel: the box opens in the room; what was in it comes up ──────
  openParcel(): void {
    this.#touch('parcel')
    this.#host.onThingOpen?.('parcel', true)
    // WHAT'S NEW (PHASE D): real news, when there is any, comes in the box
    // first; until then (and after it has all been read) it is the week's
    // shopping. Nothing is made up to fill it (src/data/news.ts).
    const news = nextNews(save.data.easterEggs.filter((e) => e.startsWith('news:')).map((e) => e.slice(5)))
    if (news) {
      save.update((d) => { d.easterEggs.push(`news:${news.id}`) })
      this.#show(
        'parcel',
        L('택배', 'Parcel'),
        `<div class="prop prop--parcel delivery" data-prop="parcel" data-delivery="news:${esc(news.id)}">
           <div class="delivery__out delivery__out--news">
             <span class="delivery__date">${esc(news.date)}</span>
             <b class="delivery__name">${esc(news.title)}</b>
             <span class="delivery__note">${esc(news.body)}</span>
             ${news.href ? `<a class="delivery__go" href="${news.href}">${L('보러 가기', 'Go and see')} <span aria-hidden="true">›</span></a>` : ''}
           </div>
           <span class="delivery__tail" aria-hidden="true"></span>
         </div>`,
        { id: 'parcel', anchor: 'above' },
      )
      return
    }
    const got = this.#draw('parcel')
    this.#show(
      'parcel',
      L('택배', 'Parcel'),
      `<div class="prop prop--parcel delivery" data-prop="parcel" data-delivery="${got?.id ?? ''}">
         ${got ? `<div class="delivery__out">
           ${got.asset ? `<img class="delivery__thing" src="${got.asset}" alt="" decoding="async">` : ''}
           <b class="delivery__name">${esc(got.title)}</b>
           <span class="delivery__note">${esc(got.description)}</span>
           ${this.#owner(got.owner)}
         </div>
         <span class="delivery__tail" aria-hidden="true"></span>` : ''}
       </div>`,
      { id: 'parcel', anchor: 'above' },
    )
  }

  /** The parcel panel closed: the box in the room closes with it. */
  afterClose(kind: string | undefined): void {
    if (kind === 'parcel') this.#host.onThingOpen?.('parcel', false)
  }

  // ── The cabinet: the drawer comes out and a paper rises from it ─────────
  openCabinet(): void {
    this.#touch('cabinet')
    const paper = this.#draw('cabinet') as CabinetPaper | null
    const def = PROPS['cabinet']!
    const parts = def.parts!
    const files = DOCUMENTS.map(
      (d) => `<li class="file"><a class="file__tab" href="${d.href}">
         <span class="file__name">${d.label}</span>
         <span class="file__go" aria-hidden="true">↗</span>
       </a></li>`,
    ).join('')
    this.#show(
      'cabinet',
      L('캐비닛', 'Cabinet'),
      Panels.#furniture('cabinet', def, `
        ${Panels.#region(parts['doors']!, 'drawer drawer__folder', `
           <p class="drawer__label">${L('사건 파일 · LIMINAL', 'Case file · LIMINAL')}</p>
           <ul class="drawer__files"><li class="file file--case"><button class="file__tab file__tab--case" type="button" data-case-file>
             <span class="file__name">${isEn ? `“${esc(LIMINAL_CASE_FILE.title)}”` : `「${esc(LIMINAL_CASE_FILE.title)}」`}</span><span class="file__go" aria-hidden="true">›</span>
           </button></li></ul>
           <p class="drawer__label">${L('서류철 · 고객지원과 약관', 'Folder · support and terms')}</p>
           <ul class="drawer__files">${files}</ul>`, 'data-drawer')}
        ${Panels.#slice(def, parts['drawer']!, 'drawer__pull', 'data-cabinet-drawer')}
        ${Panels.#region(def.surface, 'prop__surface drawer__lift', paper ? `
           <article class="paper paper--${paper.kind}" data-paper="${paper.id}">
             <h3 class="paper__title">${esc(paper.title)}</h3>
             <p class="paper__body">${esc(paper.description)}</p>
           </article>` : '', 'data-cabinet-lift')}`,
      ),
      { id: 'cabinet', def },
    )
    const prop = this.#body.querySelector<HTMLElement>('[data-prop="cabinet"]')!
    // LIMINAL's case file (PHASE D): out of the drawer on the paper's place,
    // one case and the way to the work — not the work's world.
    const lift = this.#body.querySelector<HTMLElement>('[data-cabinet-lift]')
    this.#body.querySelector('[data-case-file]')?.addEventListener('click', () => {
      if (!lift) return
      const c = LIMINAL_CASE_FILE
      lift.innerHTML = `<article class="paper paper--case" data-paper="liminal-case">
          <p class="paper__office">${esc(c.office)}</p>
          <h3 class="paper__title">${isEn ? `“${esc(c.title)}”` : `「${esc(c.title)}」`}</h3>
          <img class="paper__photo" src="${c.picture}" alt="${esc(c.caption)}" decoding="async">
          <p class="paper__body">${esc(c.line)}</p>
          <a class="paper__go" href="${c.href}" data-case-go>VIEW LIMINAL <span aria-hidden="true">›</span></a>
        </article>`
      audio.play('paper', 0.18)
      lift.querySelector<HTMLElement>('[data-case-go]')?.focus({ preventScroll: true })
    })
    const out = (): void => {
      prop.classList.add('is-open')
      this.#body.querySelector('[data-drawer]')?.classList.add('is-open')
      audio.play('paper', 0.2)
    }
    if (motion.reduced) out()
    else this.#later(out, 240)
  }

  // ── The shelf: three of their things, on the shelves; one comes forward ─
  openShelf(): void {
    this.#touch('shelf')
    const def = PROPS['shelf']!
    const items = CABINET_ITEMS
    this.#show(
      'shelf',
      L('작업 기록 진열장', 'Work records display shelf'),
      Panels.#furniture('shelf', def, `
        <div class="cab" data-cabinet>
          ${items.map((i) => `<button class="cab__spot" type="button" data-cab="${i.id}" data-shelf="${i.shelf}"
               aria-label="${esc(i.title)}"
               style="left:${i.box.x * 100}%;top:${i.box.y * 100}%;width:${i.box.w * 100}%;height:${i.box.h * 100}%">
               <span class="cab__tag" aria-hidden="true">${esc(i.title)}</span>
             </button>`).join('')}
          <div class="cab__card" data-cab-card hidden aria-live="polite">
            <span class="cab__project" data-cab-project></span>
            <b class="cab__title" data-cab-title></b>
            <p class="cab__note" data-cab-note></p>
            <div class="cab__extra" data-cab-extra></div>
            <div class="cab__foot">
              <button class="cab__step" type="button" data-cab-step="-1" aria-label="${L('앞의 것', 'Previous')}">‹</button>
              <span class="cab__count" data-cab-count></span>
              <button class="cab__step" type="button" data-cab-step="1" aria-label="${L('다음 것', 'Next')}">›</button>
              <button class="cab__go" type="button" data-cab-go hidden></button>
            </div>
          </div>
        </div>`,
      ),
      { id: 'shelf', def },
    )
    const card = this.#body.querySelector<HTMLElement>('[data-cab-card]')!
    const go = card.querySelector<HTMLButtonElement>('[data-cab-go]')!
    const spots = [...this.#body.querySelectorAll<HTMLButtonElement>('[data-cab]')]
    let at = -1
    const pick = (k: number): void => {
      at = (k + items.length) % items.length
      const item = items[at]!
      spots.forEach((b, n) => {
        b.classList.toggle('is-picked', n === at)
        b.setAttribute('aria-pressed', String(n === at))
      })
      const project = item.projectId ? PROJECTS.find((p) => p.id === item.projectId) : undefined
      card.querySelector('[data-cab-project]')!.textContent = project ? project.title : L('EUNGARAGE · 작업 기록', 'EUNGARAGE · work records')
      card.querySelector('[data-cab-title]')!.textContent = item.title
      card.querySelector('[data-cab-note]')!.textContent = item.note
      card.querySelector('[data-cab-extra]')!.innerHTML = Panels.#cabinetExtra(item)
      card.querySelector('[data-cab-count]')!.textContent = `${at + 1} / ${items.length}`
      // Where the thing leads: the work's own page on the PC, or the bench.
      go.hidden = !project && item.id !== 'drawer-tools'
      go.textContent = project ? L('PC에서 자세히 보기 ›', 'More on the PC ›') : L('작업대 보기 ›', 'See the workbench ›')
      go.dataset['to'] = project ? project.id : 'workbench'
      card.hidden = false
    }
    const putDown = (): boolean => {
      if (card.hidden) return false
      card.hidden = true
      spots.forEach((b) => {
        b.classList.remove('is-picked')
        b.setAttribute('aria-pressed', 'false')
      })
      spots[at]?.focus()
      at = -1
      return true
    }
    spots.forEach((b, n) => b.addEventListener('click', () => pick(n)))
    for (const step of card.querySelectorAll<HTMLElement>('[data-cab-step]')) {
      step.addEventListener('click', () => pick(at + Number(step.dataset['cabStep'])))
    }
    go.addEventListener('click', () => {
      const to = go.dataset['to']
      if (!to) return
      if (to === 'workbench') {
        this.#host.onGoTo?.('workbench')
        return
      }
      this.queueProject(to)
      this.#host.onGoTo?.('pc')
    })
    this.#keys = (e) => {
      if (card.hidden) return false
      if (e.key === 'ArrowRight') pick(at + 1)
      else if (e.key === 'ArrowLeft') pick(at - 1)
      else return false
      return true
    }
    this.#back = putDown
  }

  /**
   * What a drawer has in it beyond its note: the bench's newest record, or
   * three of the printed photos. Real records (src/data/garage/workbench.ts),
   * with their dates and commits.
   */
  static #cabinetExtra(item: CabinetItem): string {
    const newest = [...WORKBENCH_ENTRIES].sort((a, b) => b.date.localeCompare(a.date))
    if (item.id === 'drawer-tools') {
      const w = newest[0]
      return w ? `<span class="cab__record">${L('가장 최근 기록', 'Latest record')} · ${w.date} · ${esc(w.title)} <code>${w.commit}</code></span>` : ''
    }
    if (item.id === 'drawer-records') {
      return `<span class="cab__photos">${newest.filter((w) => w.asset).slice(0, 3).map((w) => `
        <figure class="cab__photo"><img src="${w.asset}" alt="${esc(w.title)}" decoding="async" loading="lazy">
          <figcaption>${w.date}</figcaption></figure>`).join('')}</span>`
    }
    return ''
  }

  // ── The workbench: what is being worked on, out on the bench ────────────
  openWorkbench(): void {
    this.#touch('workbench')
    const piece = this.#draw('workbench') as WipPiece | null
    const def = PROPS['workbench']!
    const parts = def.parts!
    this.#show(
      'bench',
      L('작업대 · WIP', 'Workbench · WIP'),
      Panels.#furniture('workbench', def, `
        <div class="bench2" data-bench data-piece="${piece?.id ?? ''}">
          ${piece ? Panels.#region(parts['board']!, 'bench2__photo', `
             <img class="bench2__img" src="${piece.asset}" alt="${esc(piece.title)}" decoding="async">
             <span class="bench2__pin" aria-hidden="true"></span>`) : ''}
          ${piece ? Panels.#region(parts['block']!, 'bench2__card', `
             <span class="bench2__kind">${piece.kind.toUpperCase()} · ${piece.date}</span>
             <b class="bench2__title">${esc(piece.title)}</b>
             <span class="bench2__note">${esc(piece.description)}</span>
             <code class="bench2__commit">${piece.commit}</code>`) : ''}
          ${Panels.#region(parts['matLeft']!, 'bench bench--mat', `
             <button class="bench__car" type="button" data-bench-car aria-pressed="false"
                     aria-label="${L('조립 중인 장난감 자동차. 누르면 뚜껑을 닫습니다', 'A toy car being put together. Press to close its lid')}">
               <img data-state="open" src="${ART}/prop_toycar_open.webp" alt="" decoding="async">
               <img data-state="closed" src="${ART}/prop_toycar_closed.webp" alt="" decoding="async">
             </button>`, 'data-bench-props')}
          ${Panels.#region(parts['matRight']!, 'bench bench--tray', `
             <img class="bench__tray" src="${ART}/prop_parts_tray.webp" alt="" decoding="async">
             <p class="bench__note" data-bench-note>${L('태엽 자동차. 뚜껑 열고 기어 맞추는 중.', 'A wind-up car. Lid open, gears being fitted.')}</p>`)}
        </div>`,
      ),
      { id: 'workbench', def },
    )
    const car = this.#body.querySelector<HTMLButtonElement>('[data-bench-car]')
    const note = this.#body.querySelector<HTMLElement>('[data-bench-note]')
    car?.addEventListener('click', () => {
      const done = !car.classList.contains('is-done')
      car.classList.toggle('is-done', done)
      car.setAttribute('aria-pressed', String(done))
      if (note) note.textContent = done ? L('닫았다. 남은 부품은 못 본 걸로.', 'Closed. The spare parts? Never saw them.') : L('태엽 자동차. 뚜껑 열고 기어 맞추는 중.', 'A wind-up car. Lid open, gears being fitted.')
    })
  }

  // ── The outside door: the leaf swings, and there is night behind it ─────
  // The Playground is not built yet; the door does not pretend it is. It
  // opens on the night outside and says what is out there, and the next
  // phase carries the visitor through.
  openOutsideDoor(): void {
    let tried = false
    try {
      tried = sessionStorage.getItem(DOOR_TRIED) === '1'
      sessionStorage.setItem(DOOR_TRIED, '1')
    } catch {
      /* private mode: the door simply forgets */
    }
    this.#touch('outside-door')
    const def = PROPS['outside-door']!
    const parts = def.parts!
    this.#show(
      'door',
      L('바깥문', 'Outside door'),
      Panels.#furniture('outside-door', def, `
        ${Panels.#region(def.surface, 'prop__surface dark', `
           <p class="dark__line">${tried ? L('밖에서 여전히 작은 불빛이 움직인다.', 'Outside, a small light is still moving.') : L('문틈으로 밤공기가 들어온다.', 'Night air comes in through the gap in the door.')}</p>
           <p class="dark__sub">${L('차고 뒤 놀이터로', 'To the playground behind the garage')}</p>`, 'data-dark data-outside-door')}
        ${Panels.#slice(def, parts['leaf']!, 'door__leaf', 'data-door-leaf')}`,
      ),
      { id: 'outside-door', def },
    )
    const prop = this.#body.querySelector<HTMLElement>('[data-prop="outside-door"]')!
    const dark = this.#body.querySelector<HTMLElement>('[data-dark]')!
    const swing = (): void => {
      prop.classList.add('is-open')
      dark.classList.add('is-ajar')
    }
    if (motion.reduced) swing()
    else this.#later(swing, 260)
  }

  // ── A place outside (PHASE 9): the building grows out of its spot ────────
  /**
   * One of the three buildings in the playground. The delivered cut-out
   * grows out of the painted building, exactly as the furniture does in the
   * garage; inside its doorway, its name, one line, and the way in.
   */
  openPlace(place: Place, onEnter: () => void): void {
    const def = PLACE_PROPS[place.id]
    if (!def) return
    // What each building is, in a line, while its sign lights up (WORLD 2.1).
    const LINES: Partial<Record<PlaceId, string>> = {
      'poko-office': L('포코가 뒤돌아 있는 동안, 요미는 몰래…', 'While POKO has their back turned, YOMI sneaks…'),
      'snack-stall': L('누가 뭘 시켰는지, 30초 안에.', 'Who ordered what — in 30 seconds.'),
      'parcel-office': L('모모가 택배를 들고 불 켜진 문까지.', 'MOMO carries the parcels to the lit door.'),
    }
    this.#show(
      'place',
      place.label,
      Panels.#furniture(place.id, def, `
        ${Panels.#region(def.surface, 'prop__surface place', `
           <p class="place__name">${esc(place.label)}</p>
           <p class="place__line">${esc(LINES[place.id] ?? '')}</p>
           <button class="place__enter" type="button" data-place-enter>${L('들어가기', 'Go in')}</button>`, `data-place-surface="${place.id}"`)}`,
        'prop--place'),
      { id: place.id, def },
    )
    this.#body.querySelector('[data-place-enter]')?.addEventListener('click', () => onEnter())
  }

  /**
   * The signpost: not a menu, a hint. The delivered post grows out of the
   * painted one, and its three arms are the three places, each a way to be
   * taken to look at it.
   */
  openSignpost(place: Place, onArm: (target: PlaceId) => void): void {
    const def = PLACE_PROPS[place.id]
    if (!def) return
    this.#show(
      'place',
      place.label,
      Panels.#furniture(place.id, def, `
        ${Panels.#region(def.surface, 'prop__surface sign', SIGNPOST_ARMS.map((a) =>
          `<button class="sign__arm" type="button" data-sign-arm="${a.place}" aria-label="${esc(L(`${a.text} 쪽`, `Towards ${a.text}`))}"><span aria-hidden="true">${esc(a.text)} →</span></button>`).join(''), 'data-signpost')}`,
        'prop--place'),
      { id: place.id, def },
    )
    for (const b of this.#body.querySelectorAll<HTMLElement>('[data-sign-arm]')) {
      b.addEventListener('click', () => onArm(b.dataset['signArm'] as PlaceId))
    }
  }

  // ── In the archive (PHASE 12): the two boxes ─────────────────────────────
  /** The music box: open, swaying a little with its own small sound. */
  openMusicBox(place: ArchivePlace, def: PropDef): void {
    this.#show(
      'archive',
      place.label,
      Panels.#furniture(place.id, def, `
        ${Panels.#region(def.surface, 'prop__surface musicbox', `
           <p class="musicbox__line">${L('태엽은 감겨 있다. 아주 작게 돈다.', 'It is wound up. It turns, very softly.')}</p>`, 'data-musicbox')}`,
        'prop--archive'),
      { id: place.id, def },
    )
    const prop = this.#body.querySelector<HTMLElement>(`[data-prop="${place.id}"]`)
    this.#later(() => prop?.classList.add('is-playing'), motion.reduced ? 0 : 420)
  }

  /**
   * The memory box: what the box held is one real day of making — a
   * capture, a sheet, a fix, from the same record the workbench keeps
   * (src/data/garage/workbench.ts), with its date and its commit. Nothing
   * invented.
   */
  openMemoryBox(place: ArchivePlace, def: PropDef): void {
    // The crew's own notes (PHASE G): a different one on top each time. The
    // workbench's pictures are the public archive's now, not the box's.
    this.#memo = this.#memo < 0 ? Math.floor(Math.random() * MEMOS.length) : (this.#memo + 1) % Math.max(MEMOS.length, 1)
    const memo = MEMOS[this.#memo]
    this.#show(
      'archive',
      place.label,
      Panels.#furniture(place.id, def, `
        ${Panels.#region(def.surface, 'prop__surface memory', memo ? `
           <p class="memory__note memory__note--memo" data-memory="${memo.id}">${esc(memo.text)}
             <span class="memory__by">— ${MEMO_AUTHOR[memo.by]}</span>
             <span class="memory__when">${esc(memo.date)} · ${esc(memo.commit)}</span></p>` : `
           <p class="memory__note">${L('상자는 비어 있다.', 'The box is empty.')}</p>`, 'data-memorybox')}`,
        'prop--archive'),
      { id: place.id, def },
    )
  }

  /**
   * The polaroids (WORLD 2.1): the record of making, spread out on the table.
   *
   * However many photos there are (src/data/polaroids.ts) lie scattered on
   * the table, each where it always lies. Touch one and it is picked up: one
   * photo, big, with whatever is written on it; ‹ › or the arrow keys or a
   * swipe go through the rest in order, and Escape or 테이블로 puts it back
   * down. An empty table says the record is still being kept.
   */
  openPolaroids(place: ArchivePlace, photos: readonly Polaroid[] = POLAROIDS): void {
    const n = photos.length
    const cards = photos.map((p, i) => {
      const name = p.title ?? L(`사진 ${i + 1}`, `Photo ${i + 1}`)
      return `<button class="polaroid" type="button" data-polaroid="${i}" style="--i:${i}"
                aria-label="${esc(name)}">
                <span class="polaroid__photo"><img src="${esc(p.src)}" alt="" loading="lazy" decoding="async"></span>
                ${p.title ? `<span class="polaroid__cap">${esc(p.title)}</span>` : ''}
              </button>`
    }).join('')
    this.#show(
      'archive album',
      place.label,
      `<div class="album" data-album data-count="${n}">
         <div class="album__table" data-album-table>
           ${n ? cards : `<p class="album__empty" data-album-empty>${L('기록이 아직 쌓이는 중입니다', 'The record is still being kept')}</p>`}
         </div>
         <div class="album__view" data-album-view hidden>
           <button class="album__nav album__nav--prev" type="button" data-album-prev aria-label="${L('이전 사진', 'Previous photo')}"><span aria-hidden="true">‹</span></button>
           <figure class="polaroid polaroid--big" data-album-card>
             <span class="polaroid__photo"><img data-album-img alt="" decoding="async"></span>
             <figcaption class="polaroid__cap">
               <b data-album-title></b>
               <span class="album__note" data-album-note></span>
               <small class="album__date" data-album-date></small>
             </figcaption>
           </figure>
           <button class="album__nav album__nav--next" type="button" data-album-next aria-label="${L('다음 사진', 'Next photo')}"><span aria-hidden="true">›</span></button>
           <p class="album__count" data-album-count aria-live="polite"></p>
           <button class="album__back" type="button" data-album-back>${L('테이블로', 'Back to the table')}</button>
         </div>
       </div>`,
    )
    const album = this.#body.querySelector<HTMLElement>('[data-album]')!
    const table = album.querySelector<HTMLElement>('[data-album-table]')!
    const view = album.querySelector<HTMLElement>('[data-album-view]')!
    const img = view.querySelector<HTMLImageElement>('[data-album-img]')!
    const title = view.querySelector<HTMLElement>('[data-album-title]')!
    const note = view.querySelector<HTMLElement>('[data-album-note]')!
    const date = view.querySelector<HTMLElement>('[data-album-date]')!
    const count = view.querySelector<HTMLElement>('[data-album-count]')!
    let at = -1
    const show = (i: number): void => {
      if (!n) return
      at = ((i % n) + n) % n
      const p = photos[at]!
      img.src = fullOf(p)
      img.alt = p.title ?? L(`사진 ${at + 1}`, `Photo ${at + 1}`)
      title.textContent = p.title ?? ''
      title.hidden = !p.title
      note.textContent = p.note ?? ''
      note.hidden = !p.note
      date.textContent = p.date ?? ''
      date.hidden = !p.date
      count.textContent = `${at + 1} / ${n}`
      view.dataset['at'] = String(at)
    }
    const pick = (i: number): void => {
      show(i)
      album.classList.add('is-viewing')
      table.setAttribute('aria-hidden', 'true')
      view.hidden = false
      audio.play('paper', 0.16)
      view.querySelector<HTMLElement>('[data-album-next]')?.focus()
    }
    const putDown = (): boolean => {
      if (view.hidden) return false
      const was = at
      view.hidden = true
      album.classList.remove('is-viewing')
      table.removeAttribute('aria-hidden')
      table.querySelector<HTMLElement>(`[data-polaroid="${was}"]`)?.focus()
      return true
    }
    const cardEls = [...table.querySelectorAll<HTMLElement>('[data-polaroid]')]
    for (const b of cardEls) b.addEventListener('click', () => pick(Number(b.dataset['polaroid'])))
    // Where each card lies depends on the table's shape, so it is worked out
    // once the table is on screen, and again if the window turns.
    const lay = (): void => {
      if (!n) return
      const t = table.getBoundingClientRect()
      const c = cardEls[0]!.getBoundingClientRect()
      const cols = columnsFor(n, t.width, t.height, c.width || 100, c.height || 130)
      cardEls.forEach((el, i) => {
        const at = scatter(photos[i]!.id, i, n, cols)
        el.style.setProperty('--x', `${(at.x * 100).toFixed(1)}%`)
        el.style.setProperty('--y', `${(at.y * 100).toFixed(1)}%`)
        el.style.setProperty('--turn', `${at.turn}deg`)
      })
      table.dataset['cols'] = String(cols)
    }
    lay()
    this.#relayout = lay
    view.querySelector('[data-album-prev]')!.addEventListener('click', () => show(at - 1))
    view.querySelector('[data-album-next]')!.addEventListener('click', () => show(at + 1))
    view.querySelector('[data-album-back]')!.addEventListener('click', () => putDown())
    // A swipe across the photo turns it, as a finger would.
    let from: number | null = null
    const card = view.querySelector<HTMLElement>('[data-album-card]')!
    card.addEventListener('pointerdown', (e) => { from = e.clientX })
    card.addEventListener('pointerup', (e) => {
      if (from === null) return
      const dx = e.clientX - from
      from = null
      if (Math.abs(dx) > 40) show(at + (dx < 0 ? 1 : -1))
    })
    card.addEventListener('pointercancel', () => { from = null })
    this.#keys = (e) => {
      if (view.hidden) return false
      if (e.key === 'ArrowRight') { show(at + 1); return true }
      if (e.key === 'ArrowLeft') { show(at - 1); return true }
      return false
    }
    this.#back = putDown
  }

  // ── A piece off the wall: the picture comes forward, and it is the whole thing
  openPoster(raw: ProjectConfig): void {
    const project = localize(raw)
    this.#touch(`poster-${project.id}`)
    const piece = artworkFor(project.id)
    const shot = piece
      ? `<img class="view__img" src="${fullSrc(piece)}" width="${piece.width}" height="${piece.height}"
              alt="${project.title}" decoding="async">`
      : `<span class="view__none">${project.title}</span>`
    const id = project.id === 'rubato' ? 'picture-rubato' : `poster-${project.id}`
    this.#show(
      `poster poster--${project.id}`,
      project.title,
      `<div class="prop prop--wall wall" data-prop="wall" style="--accent:${project.accent}">
         <figure class="view" data-artwork-view${piece ? ` data-orientation="${orientationOf(piece)}"` : ''}>
           ${shot}
           <figcaption class="view__cap">
             <b>${project.title}</b>
             <span>${project.taglineKo}</span>
             <button class="wall__go" type="button" data-poster-go>${L('PC에서 자세히 보기', 'More on the PC')} <span aria-hidden="true">›</span></button>
           </figcaption>
         </figure>
       </div>`,
      { id, aspect: piece ? piece.width / piece.height : 2 / 3 },
    )
    this.#body.querySelector('[data-poster-go]')?.addEventListener('click', () => {
      this.queueProject(project.id)
      this.#host.onGoTo?.('pc')
    })
  }
}
