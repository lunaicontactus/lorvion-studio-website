/**
 * The 2.0 entrance's own layers, over the alley scene's plate (preview:
 * `?entrance2=on`): the lamps' and the window's light, the stars that
 * twinkle in the strip of sky, and REVEN — the studio cat, the one on the
 * logo — at home in the doghouse.
 *
 * On ENTER: REVEN gets up, trots to the shutter, and taps it twice; the tap is the
 * scene's existing knock, and the rest of the door (lamp, hesitation, the
 * shutter going up, the push through) runs as it always has, just after it.
 * A returning visitor gets the tap without the walk. Less motion: no walk,
 * no tap, no twinkle — REVEN simply sits by the door.
 *
 * REVEN is the character's own frames (public/assets/images/crew-mochi/reven),
 * never redrawn here.
 */
import type { AlleyPlate } from '@/data/alley'
import { motion } from '@/systems/motion'
import { L } from '@/systems/i18n'
import { ROOM_V2, activeRoomV2 } from '@/data/roomArt'

export interface EntranceV2Handle {
  /** Place the layers for the plate in use (called by the scene's layout). */
  layout(plate: AlleyPlate): void
  /** Play REVEN's part; returns how long before the knock, in ms. */
  intro(quick: boolean): number
  /** MOMO at the door: the wave, from her own frames. */
  peek(): void
  /** Finish REVEN's part now (the scene was skipped). */
  skip(): void
  destroy(): void
}

const ROOT = '/assets/images/crew-mochi/reven'
/**
 * What the open door shows: the garage itself (the same file the room uses,
 * already being fetched by the time anybody presses the button), so the
 * camera goes through the doorway into the room it will land in. When the
 * new 2.0 room is painted, this path changes with it.
 */
const ROOM = activeRoomV2() ? ROOM_V2.doorway : '/assets/images/garage/room_landscape.webp'
const MOMO_WAVE = (i: number): string => `/assets/images/crew-mochi/momo/wave/front/momo_wave_front_${String((i % 6) + 1).padStart(2, '0')}.webp`
const COUNT = { idle: 4, walk: 8, sit: 4, wave: 6, look: 6 } as const
type Act = keyof typeof COUNT
const src = (act: Act, dir: string, i: number): string =>
  `${ROOT}/${act}/${dir}/reven_${act}_${dir}_${String((i % COUNT[act]) + 1).padStart(2, '0')}.webp`

export function mountEntranceV2(plateEl: HTMLElement): EntranceV2Handle {
  const layer = document.createElement('div')
  layer.className = 'e2'
  layer.setAttribute('aria-hidden', 'true')
  layer.innerHTML = `
    <span class="e2-lamp"></span><span class="e2-lamp"></span><span class="e2-window"></span>
    <span class="e2-twinkles"></span>
    <div class="e2-reven" data-e2-reven><span class="e2-reven__shadow"></span><img class="e2-reven__art" alt="" decoding="async"><b class="e2-knock" aria-hidden="true"></b></div>`
  plateEl.append(layer)
  // Under the shutter (it rolls up to show it), over the painted doorway.
  const room = document.createElement('div')
  room.className = 'e2-room'
  room.setAttribute('aria-hidden', 'true')
  room.innerHTML = `<img src="${ROOM}" alt="" decoding="async" fetchpriority="low">`
  plateEl.insertBefore(room, plateEl.querySelector('[data-alley-doorway]'))
  let peekAnim: ReturnType<typeof setInterval> | null = null
  const reven = layer.querySelector<HTMLElement>('[data-e2-reven]')!
  const art = layer.querySelector<HTMLImageElement>('.e2-reven__art')!
  // The frames REVEN will use, fetched while the visitor is still reading.
  for (const [act, dir] of [['sit', 'front'], ['walk', 'left'], ['wave', 'front'], ['idle', 'front']] as const) {
    for (let i = 0; i < COUNT[act]; i++) new Image().src = src(act, dir, i)
  }

  let plate: AlleyPlate | null = null
  let anim: ReturnType<typeof setInterval> | null = null
  const timers = new Set<ReturnType<typeof setTimeout>>()
  const later = (fn: () => void, ms: number): void => {
    const t = setTimeout(() => { timers.delete(t); fn() }, ms)
    timers.add(t)
  }
  const play = (act: Act, dir: string, fps: number, once = false): void => {
    if (anim) clearInterval(anim)
    let i = 0
    art.src = src(act, dir, 0)
    if (motion.reduced) return
    anim = setInterval(() => {
      i++
      if (once && i >= COUNT[act]) {
        if (anim) clearInterval(anim)
        anim = null
        return
      }
      art.src = src(act, dir, i)
    }, 1000 / fps)
  }
  const at = (x: number, y: number): void => {
    reven.style.left = `${x}%`
    reven.style.top = `${y}%`
  }
  let home = true
  play('sit', 'front', 3)
  const knock = layer.querySelector<HTMLElement>('.e2-knock')!
  /** One paw on the shutter: the paw frames, and a little 톡! by the paw. */
  const tap = (n: number): void => {
    play('wave', 'front', 14, true)
    knock.textContent = n === 1 ? L('톡!', 'tap!') : L('톡톡!', 'tap tap!')
    knock.classList.remove('is-on')
    void knock.offsetWidth
    knock.classList.add('is-on')
  }

  return {
    layout(p) {
      plate = p
      const v = p.v2
      layer.hidden = !v
      if (!v) return
      const [l1, l2] = layer.querySelectorAll<HTMLElement>('.e2-lamp')
      for (const [el, pt] of [[l1, v.lamps[0]], [l2, v.lamps[1]]] as const) {
        if (!el) continue
        el.hidden = !pt
        if (pt) { el.style.left = `${pt.x}%`; el.style.top = `${pt.y}%` }
      }
      const win = layer.querySelector<HTMLElement>('.e2-window')!
      win.hidden = !v.window
      if (v.window) { win.style.left = `${v.window.x}%`; win.style.top = `${v.window.y}%` }
      layer.querySelector('.e2-twinkles')!.innerHTML = v.twinkles
        .map((t, i) => `<i style="left:${t.x}%;top:${t.y}%;--s:${t.s};--d:${(i * 0.37) % 2.4}s"></i>`).join('')
      const d = p.doorway
      room.style.left = `${d.x - d.w / 2}%`
      room.style.top = `${d.y - d.h / 2}%`
      room.style.width = `${d.w}%`
      room.style.height = `${d.h}%`
      reven.style.height = `${v.reven.h}%`
      if (home) at(v.reven.x, v.reven.y)
      else at(v.reven.stop.x, v.reven.stop.y)
    },
    intro(quick) {
      const v = plate?.v2
      if (!v || motion.reduced) return 0
      home = false
      if (quick) {
        // Already at the door: the two taps, quickly.
        at(v.reven.stop.x, v.reven.stop.y)
        reven.classList.add('is-tap')
        tap(1)
        later(() => tap(2), 260)
        return 520
      }
      // Up, and over to the door: the walk is a CSS transition of the feet point.
      reven.classList.add('is-walking')
      play('walk', 'left', 10)
      at(v.reven.stop.x, v.reven.stop.y)
      // At the shutter: sit up, and two taps with a paw (the CSS tap runs twice).
      later(() => {
        reven.classList.remove('is-walking')
        reven.classList.add('is-tap')
        tap(1)
      }, 1150)
      later(() => tap(2), 1150 + 420)
      return 1150 + 420 + 300
    },
    peek() {
      const img = document.querySelector<HTMLImageElement>('[data-alley-peek] img')
      if (!img || motion.reduced) return
      for (let i = 0; i < 6; i++) new Image().src = MOMO_WAVE(i)
      let i = 0
      img.src = MOMO_WAVE(0)
      if (peekAnim) clearInterval(peekAnim)
      peekAnim = setInterval(() => { i++; img.src = MOMO_WAVE(i) }, 1000 / 9)
    },
    skip() {
      for (const t of timers) clearTimeout(t)
      timers.clear()
      const v = plate?.v2
      home = false
      reven.classList.remove('is-walking')
      if (v) at(v.reven.stop.x, v.reven.stop.y)
      play('idle', 'front', 4)
    },
    destroy() {
      for (const t of timers) clearTimeout(t)
      if (anim) clearInterval(anim)
      if (peekAnim) clearInterval(peekAnim)
      layer.remove()
      room.remove()
    },
  }
}
