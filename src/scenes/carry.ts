/**
 * Carrying a crew member somewhere else (EUNGARAGE 2.0, PART 9.2).
 *
 * Two ways in: drag one (a mouse that moves 10 px from a press on it, or a
 * finger held still on it for 0.35 s — a quick swipe still pans the room),
 * or 들어 올리기 in its menu, then point at the floor and press. While held
 * it follows the pointer above the floor and its shadow shows where it
 * would land — red where it may not: off the floor band, inside furniture,
 * or on top of somebody else. Let go anywhere and it lands on the nearest
 * place it may, with a squashy landing. Escape (or eight quiet seconds after
 * the menu) puts it back where it was. Arrow keys move it, Enter drops it.
 */
import type { NpcHandle } from '@/scenes/npc'
import type { WorldLayout } from '@/types/world'
import type { NavGraph } from '@/data/navigation'
import { L } from '@/systems/i18n'

export interface CarryOptions {
  readonly scene: HTMLElement
  readonly room: HTMLElement
  readonly world: () => WorldLayout
  readonly nav: () => NavGraph
  readonly crew: () => readonly NpcHandle[]
  /** Stop the camera's own drag (the press started one). */
  readonly cancelPan: () => void
  readonly paused: () => boolean
  /** The part of the room on screen, in world units: a carried one stays in it. */
  readonly view?: () => { readonly x0: number; readonly x1: number }
}

export interface CarryHandle {
  /** Pick this one up from its menu: the next press on the floor puts it down. */
  start(id: string): boolean
  readonly active: boolean
  destroy(): void
}

/** Whether a floor point is somewhere this one may stand. */
export function placeOk(x: number, y: number, world: WorldLayout, nav: NavGraph, others: readonly { x: number; y: number }[]): boolean {
  if (y < nav.floor.top || y > nav.floor.bottom || x < 40 || x > world.width - 40) return false
  for (const z of world.zones) {
    const b = z.blocks
    if (b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return false
  }
  for (const o of nav.obstacles) if (x >= o.x0 && x <= o.x1 && y > o.behind) return false
  for (const f of nav.fronts ?? []) if (x >= f.x0 && x <= f.x1 && y < f.front) return false
  const gap = nav.height * 0.42
  for (const p of others) if (Math.hypot(p.x - x, (p.y - y) * 1.6) < gap) return false
  return true
}

/** The nearest allowed point to (x, y): rings outward, on the floor. */
export function nearestOk(x: number, y: number, world: WorldLayout, nav: NavGraph, others: readonly { x: number; y: number }[]): { x: number; y: number } {
  const cy = Math.min(Math.max(y, nav.floor.top + 4), nav.floor.bottom - 4)
  if (placeOk(x, cy, world, nav, others)) return { x, y: cy }
  for (let r = 20; r < world.width; r += 20) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2
      const px = x + Math.cos(a) * r
      const py = Math.min(Math.max(cy + Math.sin(a) * r * 0.4, nav.floor.top + 4), nav.floor.bottom - 4)
      if (placeOk(px, py, world, nav, others)) return { x: px, y: py }
    }
  }
  return { x, y: cy }
}

export function mountCarry(o: CarryOptions): CarryHandle {
  let held: NpcHandle | null = null
  let from: { x: number; y: number } | null = null
  let last: { x: number; y: number } | null = null
  let viaMenu = false
  let idle: ReturnType<typeof setTimeout> | null = null
  let press: { id: string; x: number; y: number; pointer: number; touch: boolean; timer: ReturnType<typeof setTimeout> | null } | null = null
  const hint = document.createElement('p')
  hint.className = 'carry-hint'
  hint.hidden = true
  hint.setAttribute('role', 'status')
  o.scene.append(hint)

  const others = (): { x: number; y: number }[] => o.crew().filter((c) => c !== held && !c.away).map((c) => c.at)
  const toWorld = (cx: number, cy: number): { x: number; y: number } => {
    const r = o.room.getBoundingClientRect()
    const w = o.world()
    const s = r.width / w.width
    // The pointer holds the body: the feet are a little below it.
    return { x: (cx - r.left) / s, y: (cy - r.top) / s + o.nav().height * 0.35 }
  }
  const follow = (p: { x: number; y: number }): void => {
    if (!held) return
    const nav = o.nav()
    const y = Math.min(Math.max(p.y, nav.floor.top - nav.height * 0.6), nav.floor.bottom + 40)
    // Dragged past the edge of the room's frame, it waits at the edge rather
    // than being put down somewhere the visitor can no longer see.
    const v = o.view?.()
    const x = v ? Math.min(Math.max(p.x, v.x0 + 60), v.x1 - 60) : p.x
    last = { x, y }
    held.carryTo(x, y, placeOk(x, y, o.world(), nav, others()))
  }
  const begin = (c: NpcHandle, menu: boolean): boolean => {
    if (held || o.paused() || !c.carry()) return false
    held = c
    from = { ...c.at }
    last = { ...c.at }
    viaMenu = menu
    o.scene.classList.add('is-carrying')
    hint.textContent = menu
      ? L('내려놓을 바닥을 눌러요 · Esc 제자리', 'Tap the floor to put it down · Esc to undo')
      : L('놓을 곳에서 손을 떼요', 'Let go where it should land')
    hint.hidden = false
    if (menu) idle = setTimeout(() => finish(true), 8000)
    return true
  }
  const finish = (undo = false): void => {
    if (!held) return
    if (idle) clearTimeout(idle)
    idle = null
    let spot = undo && from ? from : nearestOk(last?.x ?? from!.x, last?.y ?? from!.y, o.world(), o.nav(), others())
    // The nearest free place can be just past the edge of the frame: the
    // visible part of the floor first, if there is room there.
    const v = o.view?.()
    if (!undo && v && (spot.x < v.x0 + 40 || spot.x > v.x1 - 40)) {
      const inView = nearestOk(Math.min(Math.max(spot.x, v.x0 + 80), v.x1 - 80), spot.y, o.world(), o.nav(), others())
      if (inView.x >= v.x0 + 40 && inView.x <= v.x1 - 40) spot = inView
    }
    held.drop(spot.x, spot.y)
    held = null
    hint.hidden = true
    o.scene.classList.remove('is-carrying')
  }

  const byId = (id: string): NpcHandle | undefined => o.crew().find((c) => c.id === id)
  /** The press that put somebody down is not also a touch on whatever is under it. */
  // Only the click that this same press makes: a new press (or 3 s) disarms
  // it, so a visitor who drops and then at once taps somebody is not ignored.
  const swallowNextClick = (): void => {
    const swallow = (ev: MouseEvent): void => { ev.stopPropagation(); ev.preventDefault(); disarm() }
    const disarm = (): void => {
      document.removeEventListener('click', swallow, { capture: true })
      document.removeEventListener('pointerdown', disarm, { capture: true })
      clearTimeout(t)
    }
    document.addEventListener('click', swallow, { capture: true })
    // Added after this press is dispatched, so it only hears the next one.
    setTimeout(() => document.addEventListener('pointerdown', disarm, { capture: true }), 0)
    const t = setTimeout(disarm, 3000)
  }

  const onDown = (e: PointerEvent): void => {
    if (held) {
      // Menu carry: this press is the drop.
      if (viaMenu) {
        e.stopPropagation()
        follow(toWorld(e.clientX, e.clientY))
        finish()
        o.cancelPan()
        swallowNextClick()
      }
      return
    }
    const npc = (e.target as HTMLElement).closest<HTMLElement>('.npc')
    const id = npc?.dataset['npc']
    if (!id || e.button !== 0) return
    const touch = e.pointerType !== 'mouse'
    press = { id, x: e.clientX, y: e.clientY, pointer: e.pointerId, touch, timer: null }
    if (touch) {
      press.timer = setTimeout(() => {
        if (!press) return
        const c = byId(press.id)
        if (c && begin(c, false)) {
          o.cancelPan()
          follow(toWorld(press.x, press.y))
        }
      }, 350)
    }
  }
  const onMove = (e: PointerEvent): void => {
    if (held && (!press || e.pointerId === press.pointer || viaMenu)) {
      follow(toWorld(e.clientX, e.clientY))
      if (idle) { clearTimeout(idle); idle = setTimeout(() => finish(true), 8000) }
      return
    }
    if (!press || e.pointerId !== press.pointer) return
    const d = Math.hypot(e.clientX - press.x, e.clientY - press.y)
    if (press.touch) {
      // A finger that moves before the hold is a swipe: the room pans.
      if (d > 8 && press.timer) { clearTimeout(press.timer); press = null }
      return
    }
    if (d > 10) {
      const c = byId(press.id)
      if (c && begin(c, false)) {
        o.cancelPan()
        follow(toWorld(e.clientX, e.clientY))
      } else press = null
    }
  }
  const onUp = (e: PointerEvent): void => {
    if (press?.timer) clearTimeout(press.timer)
    const wasPress = press && e.pointerId === press.pointer
    press = null
    if (held && wasPress && !viaMenu) {
      finish()
      // The drag must not also count as a click on whatever is under it.
      swallowNextClick()
    }
  }
  const onKey = (e: KeyboardEvent): void => {
    if (!held) return
    if (e.key === 'Escape') { e.preventDefault(); finish(true); return }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); finish(); return }
    const step = 40
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step / 2], ArrowDown: [0, step / 2] }[e.key]
    if (!d || !last) return
    e.preventDefault()
    follow({ x: last.x + d[0]!, y: last.y + d[1]! })
  }

  o.scene.addEventListener('pointerdown', onDown, true)
  addEventListener('pointermove', onMove, { passive: true })
  addEventListener('pointerup', onUp)
  addEventListener('pointercancel', onUp)
  addEventListener('keydown', onKey, true)

  return {
    start(id: string): boolean {
      const c = byId(id)
      if (!c) return false
      const ok = begin(c, true)
      if (ok) follow({ ...c.at, y: c.at.y })
      return ok
    },
    get active() { return held !== null },
    destroy() {
      if (held) finish(true)
      o.scene.removeEventListener('pointerdown', onDown, true)
      removeEventListener('pointermove', onMove)
      removeEventListener('pointerup', onUp)
      removeEventListener('pointercancel', onUp)
      removeEventListener('keydown', onKey, true)
      hint.remove()
    },
  }
}
