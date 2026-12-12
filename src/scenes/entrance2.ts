/**
 * The 2.0 entrance's own layers, over the alley scene's plate (preview:
 * `?entrance2=on`): the lamps' and the window's light, the stars that
 * twinkle in the strip of sky, and REVEN — the studio cat, the one on the
 * logo — at home in the doghouse.
 *
 * On ENTER (12-11, a cat and not a sliding picture): REVEN looks up at the
 * press, turns, twitches an ear and flicks her tail, and trots to the shutter
 * on four feet — diagonal pairs, the body rising on each step and settling as
 * a foot lands, the shadow under her the whole way. At the shutter she stops,
 * looks up, and taps it twice with a front paw; the second tap is the door's
 * knock, so the shutter jolts (덜컹) because of her, she flinches, and as it
 * goes up she backs off two steps and turns to watch MOMO come to the door.
 * A returning visitor gets the look up and the taps without the walk. Less
 * motion: no walk, no tap, no twinkle — REVEN simply sits by the door.
 *
 * REVEN is the character's own frames (public/assets/images/crew-mochi/reven)
 * and, for the walk, the same frame cut into moving parts (revenRig.ts);
 * never redrawn here.
 */
import type { AlleyPlate } from '@/data/alley'
import { motion } from '@/systems/motion'
import { L } from '@/systems/i18n'
import { ROOM_V2, activeRoomV2 } from '@/data/roomArt'
import { makeRig, restPose, RIG_PARTS, LEGS, type Pose } from '@/scenes/revenRig'

export interface EntranceV2Handle {
  /** Place the layers for the plate in use (called by the scene's layout). */
  layout(plate: AlleyPlate): void
  /** Play REVEN's part; returns how long before the knock, in ms. */
  intro(quick: boolean): number
  /** The shutter has started up: REVEN steps back out of its way. */
  rise(): void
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
    <img class="e2-empty" alt="" decoding="async" hidden>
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
  const shadow = layer.querySelector<HTMLElement>('.e2-reven__shadow')!
  const rig = makeRig()
  rig.el.hidden = true
  art.after(rig.el)
  // The frames and parts REVEN will use, fetched while the visitor is still reading.
  for (const [act, dir] of [['sit', 'front'], ['look', 'front'], ['idle', 'front']] as const) {
    for (let i = 0; i < COUNT[act]; i++) new Image().src = src(act, dir, i)
  }
  for (const u of RIG_PARTS) new Image().src = u

  let plate: AlleyPlate | null = null
  let anim: ReturnType<typeof setInterval> | null = null
  const timers = new Set<ReturnType<typeof setTimeout>>()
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
  /** The paw meets the shutter: a little 톡! by the paw. */
  const tapWord = (n: number): void => {
    knock.textContent = n === 1 ? L('톡!', 'tap!') : L('톡톡!', 'tap tap!')
    knock.classList.remove('is-on')
    void knock.offsetWidth
    knock.classList.add('is-on')
  }

  // ── The puppet's choreography ────────────────────────────────────────────
  // A list of beats, each a length and what the cat does across it (f: 0→1).
  // One clock (performance.now) drives it, so a slow frame or a hidden tab
  // never puts her out of step with the door, whose beats are timers.
  type Beat = { ms: number; run: (f: number, p: Pose, at: number) => void; start?: () => void }
  let raf = 0
  let show: 'art' | 'rig' = 'art'
  const use = (which: 'art' | 'rig'): void => {
    show = which
    art.hidden = which !== 'art'
    rig.el.hidden = which !== 'rig'
  }
  /** The cat's own place on the plate (feet point), and the art's own bounce when she is a frame. */
  let from = { x: 0, y: 0 }
  let to = { x: 0, y: 0 }
  const place = (k: number): void => at(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k)
  const ground = (bob: number): void => {
    // The shadow stays on the ground: smaller and fainter while she is up.
    const k = Math.min(1, bob / 14)
    shadow.style.transform = `scaleX(${(1 - 0.22 * k).toFixed(3)})`
    shadow.style.opacity = (1 - 0.35 * k).toFixed(3)
  }
  const perform = (beats: Beat[], done?: () => void): void => {
    cancelAnimationFrame(raf)
    const t0 = performance.now()
    let started = -1
    const frame = (): void => {
      // performance.now, not the frame's own timestamp: one clock with t0 in every engine.
      const now = performance.now()
      let t = now - t0
      let i = 0
      while (i < beats.length && t >= beats[i]!.ms) { t -= beats[i]!.ms; i++ }
      if (i >= beats.length) {
        for (let j = started + 1; j < beats.length; j++) beats[j]!.start?.()
        const last = beats[beats.length - 1]
        if (last) { const p = restPose(); last.run(1, p, now); rig.set(p); ground(p.bob) }
        raf = 0
        done?.()
        return
      }
      for (let j = started + 1; j <= i; j++) beats[j]!.start?.()
      started = i
      const p = restPose()
      beats[i]!.run(t / beats[i]!.ms, p, now)
      if (show === 'rig') { rig.set(p); ground(p.bob) } else ground(0)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
  }
  const ease = (f: number): number => 0.5 - 0.5 * Math.cos(Math.PI * f)
  /** An ear flick: back, a little past, settled — over one beat's f. */
  const twitch = (f: number): number => (f < 0.35 ? -16 * ease(f / 0.35) : f < 0.7 ? -16 + 20 * ease((f - 0.35) / 0.35) : 4 - 4 * ease((f - 0.7) / 0.3))
  /** The tail at rest: a slow swing. */
  const idleTail = (now: number): number => 5 * Math.sin(now / 190)
  const SWING = 26
  /** One step of a trot, f through it: one diagonal pair swings forward while the other carries her. */
  const step = (p: Pose, k: number, f: number, first: boolean, back = false): void => {
    const dir = back ? -1 : 1
    const swing = k % 2 === 0 ? ['leg_nf', 'leg_fr'] as const : ['leg_ff', 'leg_nr'] as const
    const lo = first ? 0 : -SWING
    for (const leg of LEGS) {
      if ((swing as readonly string[]).includes(leg)) p.legs[leg] = { a: dir * (lo + (SWING - lo) * ease(f)), lift: Math.sin(Math.PI * f) * (back ? 7 : 13) }
      else p.legs[leg] = { a: dir * ((first ? 0 : SWING) - (first ? SWING : 2 * SWING) * f), lift: 0 }
    }
    p.bob = Math.sin(Math.PI * f) * (back ? 6 : 10)
    // The foot lands: a little squash, then she is up again.
    p.squash = f < 0.18 ? 1 - 0.045 * (1 - f / 0.18) : 1 + 0.015 * Math.sin(Math.PI * (f - 0.18) / 0.82)
    p.lean = (k % 2 ? 1 : -1) * 1.3 * Math.sin(Math.PI * f)
  }
  /** Legs from wherever the last step left them back to standing. */
  const settleLegs = (p: Pose, f: number, k: number): void => {
    const swing = k % 2 === 0 ? ['leg_nf', 'leg_fr'] : ['leg_ff', 'leg_nr']
    for (const leg of LEGS) p.legs[leg] = { a: (swing.includes(leg) ? SWING : -SWING) * (1 - ease(f)), lift: 0 }
  }
  /** Walking: steps of the trot, the feet point carried in pulses — quicker as a foot pushes, never a glide. */
  const walk = (n: number, msPer: number, back = false): Beat => ({
    ms: n * msPer,
    run: (f, p, now) => {
      const s = f * n
      const k = Math.min(n - 1, Math.floor(s))
      const g = s - k
      step(p, k, g, k === 0 && !back, back)
      const q = (k + 0.62 * g + 0.38 * ease(g)) / n
      place(q - 0.045 * Math.sin(2 * Math.PI * q))
      p.tail = (back ? 3 : 8) * Math.sin(now / 95) - (back ? 0 : 6)
    },
  })
  const tapPaw = (p: Pose, f: number, n: number): void => {
    // Up and forward, then down on the shutter (the word at the contact).
    const a = f < 0.55 ? 84 * ease(f / 0.55) : 84 - 24 * ease((f - 0.55) / 0.45)
    p.legs.leg_nf = { a, lift: 16 * Math.sin(Math.PI * Math.min(1, f / 0.55)) + 4 }
    p.pawUp = true
    p.lean = 10
    p.ear = -6
    void n
  }

  /** How far back towards the doghouse she steps as the shutter goes up (of the whole walk). */
  const BACK_OFF = 0.2
  let backed = false
  /** The shutter jolts (덜컹): she flinches — down, ears back — and holds there. */
  const flinch = (): Beat => ({ ms: 420, run: (f, p, now) => {
    const k = Math.sin(Math.PI * Math.min(1, f / 0.5))
    p.squash = 1 - 0.07 * k
    p.lean = -3 * k
    p.ear = 14 * k
    p.tail = idleTail(now) - 8 * k
  } })
  const walkBack = (): Beat => {
    const w = walk(2, 210, true)
    return { ms: w.ms, run: (f, p, now) => {
      // The same steps, backwards: the feet point goes from the door towards home.
      const keep = { ...to }
      const start = { ...from }
      from = keep
      to = { x: keep.x + (start.x - keep.x) * BACK_OFF, y: keep.y + (start.y - keep.y) * BACK_OFF }
      w.run(f, p, now)
      from = start
      to = keep
    } }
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
      const empty = layer.querySelector<HTMLImageElement>('.e2-empty')!
      empty.hidden = !v.empty
      if (v.empty) {
        if (!empty.src.endsWith(v.empty.src)) empty.src = v.empty.src
        Object.assign(empty.style, { left: `${v.empty.x}%`, top: `${v.empty.y}%`, width: `${v.empty.w}%`, height: `${v.empty.h}%` })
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
      from = { x: v.reven.x, y: v.reven.y }
      to = { x: v.reven.stop.x, y: v.reven.stop.y }
      if (!raf) {
        if (home) at(v.reven.x, v.reven.y)
        else if (backed) place(1 - BACK_OFF)
        else at(v.reven.stop.x, v.reven.stop.y)
      }
    },
    intro(quick) {
      const v = plate?.v2
      if (!v || motion.reduced) return 0
      home = false
      from = { x: v.reven.x, y: v.reven.y }
      to = { x: v.reven.stop.x, y: v.reven.stop.y }
      const taps: Beat[] = [
        // Stops, settles, looks up at the shutter.
        { ms: quick ? 110 : 130, run: (f, p, now) => { settleLegs(p, quick ? 1 : f, 1); p.squash = 1 - 0.04 * Math.sin(Math.PI * f); p.tail = idleTail(now) } },
        { ms: quick ? 130 : 160, run: (f, p, now) => { p.lean = 10 * ease(f); p.ear = -6 * ease(f); p.tail = idleTail(now) } },
        // Tap, tap — the second one is the door's knock.
        { ms: 230, run: (f, p, now) => { tapPaw(p, f, 1); p.tail = idleTail(now) } },
        { ms: 200, start: () => tapWord(1), run: (f, p, now) => { tapPaw(p, 0.55 + 0.45 * f, 2); p.tail = idleTail(now) } },
        { ms: 120, start: () => tapWord(2), run: (f, p, now) => { p.lean = 10 * (1 - ease(f)); p.legs.leg_nf = { a: 60 * (1 - ease(f)), lift: 4 * (1 - f) }; p.pawUp = f < 0.7; p.ear = -6 * (1 - f); p.tail = idleTail(now) } },
      ]
      if (quick) {
        // Already at the door: up on her toes and the two taps.
        at(v.reven.stop.x, v.reven.stop.y)
        use('rig')
        perform([...taps, flinch()])
        return taps.reduce((n, b) => n + b.ms, 0)
      }
      const beats: Beat[] = [
        // The press: she perks up where she sits (her own frames) and looks round…
        { ms: 260, start: () => play('look', 'front', 14), run: (f) => { art.style.transform = `translateY(${(-5 * Math.sin(Math.PI * Math.min(1, f / 0.6))).toFixed(2)}%) scale(${(1 - 0.05 * Math.sin(Math.PI * f)).toFixed(3)}, ${(1 + 0.06 * Math.sin(Math.PI * f)).toFixed(3)})` } },
        // …turns side-on to the door: an ear twitches twice, the tail goes up.
        { ms: 130, start: () => { art.style.transform = ''; if (anim) clearInterval(anim); use('rig') }, run: (f, p) => { p.squash = 0.93 + 0.07 * ease(f); p.ear = twitch(f); p.tail = -10 * ease(f) } },
        { ms: 120, run: (f, p) => { p.ear = twitch(f); p.tail = -10 + 4 * Math.sin(Math.PI * f); p.squash = 1 - 0.03 * Math.sin(Math.PI * f) } },
        // Trot, trot: six little steps on four feet.
        walk(6, 165),
        ...taps,
        flinch(),
      ]
      perform(beats)
      return beats.slice(0, -1).reduce((n, b) => n + b.ms, 0)
    },
    rise() {
      const v = plate?.v2
      if (!v || motion.reduced || show !== 'rig') return
      // Out of the shutter's way: two steps back towards the doghouse, then round to watch.
      perform([
        { ms: 200, run: (_f, p, now) => { p.tail = idleTail(now) } },
        { ...walkBack(), },
      ], () => {
        backed = true
        use('art')
        play('sit', 'front', 3)
        art.animate?.([{ transform: 'scale(1.04, .94)' }, { transform: 'translateY(-4%) scale(.98, 1.03)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' })
      })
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
      cancelAnimationFrame(raf)
      raf = 0
      const v = plate?.v2
      home = false
      art.style.transform = ''
      use('art')
      ground(0)
      if (v) at(v.reven.stop.x, v.reven.stop.y)
      play('idle', 'front', 4)
    },
    destroy() {
      for (const t of timers) clearTimeout(t)
      cancelAnimationFrame(raf)
      if (anim) clearInterval(anim)
      if (peekAnim) clearInterval(peekAnim)
      layer.remove()
      room.remove()
    },
  }
}
