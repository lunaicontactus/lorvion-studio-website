/**
 * MOMO beside the guestbook mailbox (12-11).
 *
 * She used to be one still picture — wave/front frame 01, the squashed end of
 * a squash-and-stretch bounce, so on the page she looked pressed flat. She is
 * now her reference idle frame cut into the parts that move
 * (scripts/momo_rig.py): body, the letter in her paws, the star on her head,
 * and her eyes closed in a smile. Each part keeps the frame's own proportions;
 * nothing is stretched to fit a box.
 *
 * At rest she breathes and her star sways (CSS). When the mailbox opens she
 * perks up; when a letter is posted she cheers: a crouch, a hop with the letter
 * held up, a landing, a second smaller hop waving it, eyes smiling, a heart.
 * Motion reduced: she smiles, and nothing moves.
 */
import { motion } from '@/systems/motion'

const DIR = '/assets/images/crew-mochi/momo/rig'
const FW = 468
const FH = 420
const PARTS = {
  body: { x: 48, y: 45, w: 371, h: 375 },
  happy: { x: 151, y: 177, w: 175, h: 51 },
  hold: { x: 91, y: 243, w: 291, h: 125 },
  star: { x: 89, y: 66, w: 118, h: 113 },
} as const
type Part = keyof typeof PARTS
/** Where each part turns, in the frame (the letter about its middle, the star where it sits on her head). */
const PIVOT: Partial<Record<Part, readonly [number, number]>> = { hold: [237, 300], star: [150, 160] }

export const MOMO_RIG = (Object.keys(PARTS) as Part[]).map((k) => `${DIR}/momo_rig_${k}.webp`)

export interface GuestbookMomo {
  readonly el: HTMLElement
  /** The mailbox opened: she looks up, a small bounce. */
  perk(): void
  /** A letter went in: she cheers. */
  cheer(): void
  destroy(): void
}

const pct = (v: number, of: number): string => `${((v / of) * 100).toFixed(3)}%`

export function makeGuestbookMomo(): GuestbookMomo {
  const el = document.createElement('div')
  el.className = 'gb-momo'
  el.setAttribute('aria-hidden', 'true')
  el.innerHTML = '<span class="gb-momo__shadow"></span><div class="gb-momo__rig"></div><span class="gb-momo__heart">♥</span>'
  const rig = el.querySelector<HTMLElement>('.gb-momo__rig')!
  const shadow = el.querySelector<HTMLElement>('.gb-momo__shadow')!
  const heart = el.querySelector<HTMLElement>('.gb-momo__heart')!
  const parts = {} as Record<Part, HTMLImageElement>
  for (const k of Object.keys(PARTS) as Part[]) {
    const p = PARTS[k]
    const img = document.createElement('img')
    img.className = `gb-momo__part gb-momo__${k}`
    img.src = `${DIR}/momo_rig_${k}.webp`
    img.alt = ''
    img.decoding = 'async'
    img.draggable = false
    img.width = p.w
    img.height = p.h
    Object.assign(img.style, { left: pct(p.x, FW), top: pct(p.y, FH), width: pct(p.w, FW), height: pct(p.h, FH) })
    const pv = PIVOT[k]
    if (pv) img.style.transformOrigin = `${pct(pv[0] - p.x, p.w)} ${pct(pv[1] - p.y, p.h)}`
    parts[k] = img
    rig.append(img)
  }

  let running: Animation[] = []
  const stop = (): void => {
    for (const a of running) a.cancel()
    running = []
    el.classList.remove('is-acting')
  }
  const play = (target: Element, frames: Keyframe[], ms: number, easing = 'ease-in-out'): Animation => {
    const a = target.animate(frames, { duration: ms, easing, fill: 'none' })
    running.push(a)
    return a
  }
  const smile = (ms: number): void => {
    play(parts.happy, [{ opacity: 0 }, { opacity: 1, offset: 0.06 }, { opacity: 1, offset: 0.88 }, { opacity: 0 }], ms, 'linear')
  }

  return {
    el,
    perk() {
      if (motion.reduced) return
      stop()
      el.classList.add('is-acting')
      play(rig, [
        { transform: 'none' },
        { transform: 'translateY(0) scale(1.025, .965)', offset: 0.22 },
        { transform: 'translateY(-6%) scale(.985, 1.02)', offset: 0.55 },
        { transform: 'translateY(0) scale(1.015, .985)', offset: 0.82 },
        { transform: 'none' },
      ], 520)
      play(parts.star, [{ transform: 'none' }, { transform: 'rotate(-5deg)', offset: 0.5 }, { transform: 'rotate(3deg)', offset: 0.8 }, { transform: 'none' }], 620)
      play(shadow, [{ transform: 'none' }, { transform: 'scale(.86)', opacity: 0.75, offset: 0.55 }, { transform: 'none' }], 520)
        .finished.then(() => el.classList.remove('is-acting'), () => undefined)
    },
    cheer() {
      stop()
      if (motion.reduced) {
        smile(1600)
        return
      }
      el.classList.add('is-acting')
      const T = 1150
      // A crouch, a hop with the letter held up, the landing, a smaller hop waving it.
      play(rig, [
        { transform: 'none' },
        { transform: 'translateY(0) scale(1.035, .955)', offset: 0.12 },
        { transform: 'translateY(-15%) scale(.975, 1.035)', offset: 0.33, easing: 'ease-in' },
        { transform: 'translateY(0) scale(1.04, .955)', offset: 0.5, easing: 'ease-out' },
        { transform: 'translateY(0) scale(1, 1)', offset: 0.58 },
        { transform: 'translateY(-6%) scale(.99, 1.015)', offset: 0.73, easing: 'ease-in' },
        { transform: 'translateY(0) scale(1.02, .98)', offset: 0.87 },
        { transform: 'none' },
      ], T, 'ease-out')
      play(parts.hold, [
        { transform: 'none' },
        { transform: 'translateY(3%)', offset: 0.12 },
        { transform: 'translateY(-7%) rotate(-7deg)', offset: 0.33 },
        { transform: 'translateY(-3%) rotate(6deg)', offset: 0.5 },
        { transform: 'translateY(-5%) rotate(-6deg)', offset: 0.66 },
        { transform: 'translateY(-2%) rotate(5deg)', offset: 0.8 },
        { transform: 'none' },
      ], T)
      play(parts.star, [
        { transform: 'none' },
        { transform: 'rotate(4deg)', offset: 0.18 },
        { transform: 'rotate(-5deg)', offset: 0.38 },
        { transform: 'rotate(5deg)', offset: 0.55 },
        { transform: 'rotate(-3deg)', offset: 0.76 },
        { transform: 'rotate(2deg)', offset: 0.9 },
        { transform: 'none' },
      ], T + 150)
      play(shadow, [
        { transform: 'none' },
        { transform: 'scale(1.05)', offset: 0.12 },
        { transform: 'scale(.7)', opacity: 0.55, offset: 0.33 },
        { transform: 'scale(1.06)', opacity: 1, offset: 0.5 },
        { transform: 'scale(.88)', opacity: 0.8, offset: 0.73 },
        { transform: 'none' },
      ], T)
      play(heart, [
        { opacity: 0, transform: 'translate(-50%, 0) scale(.4)' },
        { opacity: 1, transform: 'translate(-50%, -60%) scale(1.15)', offset: 0.3 },
        { opacity: 1, transform: 'translate(-50%, -110%) scale(1)', offset: 0.7 },
        { opacity: 0, transform: 'translate(-50%, -150%) scale(.9)' },
      ], 1300, 'ease-out')
      smile(1900)
      const last = running[0]
      last?.finished.then(() => el.classList.remove('is-acting'), () => undefined)
    },
    destroy: stop,
  }
}
