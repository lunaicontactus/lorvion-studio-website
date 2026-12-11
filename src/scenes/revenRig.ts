/**
 * REVEN as a puppet (12-11): her own side-view frame, cut into the parts that
 * move (scripts/reven_rig.py — no pixel drawn or generated), put back
 * together here so the entrance can walk her on four feet: diagonal pairs of
 * legs, the body rising on each step and settling as a foot lands, the tail
 * swinging, an ear twitching, a front paw lifted to tap the shutter.
 *
 * Everything is in the frame's own units (468 x 420, the size of every REVEN
 * frame), so the puppet lines up with the frames she is drawn in elsewhere.
 */

const FW = 468
const FH = 420
const DIR = '/assets/images/crew-mochi/reven/rig'

/** Where each part sits in the frame, and the point it turns round (scripts/reven_rig.py). */
const PARTS = {
  leg_ff: { x: 105, y: 360, w: 36, h: 53, px: 124, py: 366 },
  leg_fr: { x: 252, y: 378, w: 34, h: 36, px: 268, py: 382 },
  tail: { x: 304, y: 156, w: 135, h: 174, px: 320, py: 262 },
  leg_nf: { x: 141, y: 360, w: 73, h: 60, px: 177, py: 366 },
  leg_nr: { x: 286, y: 370, w: 79, h: 50, px: 324, py: 374 },
  body: { x: 29, y: 47, w: 350, h: 351, px: 234, py: 420 },
  ear: { x: 133, y: 42, w: 124, h: 79, px: 196, py: 108 },
} as const
type Part = keyof typeof PARTS
export type Leg = 'leg_ff' | 'leg_nf' | 'leg_fr' | 'leg_nr'
export const LEGS: readonly Leg[] = ['leg_ff', 'leg_nf', 'leg_fr', 'leg_nr']

/** One moment of the puppet. Angles in degrees (positive turns a hanging foot forward, to the left); lengths in frame pixels. */
export interface Pose {
  /** How far the whole cat is off the ground. */
  bob: number
  /** Squash (< 1) or stretch (> 1) of the body's height; its width moves the other way. */
  squash: number
  /** The whole cat tipped back on her hind feet (> 0: head up, looking up). */
  lean: number
  legs: Record<Leg, { a: number; lift: number }>
  tail: number
  ear: number
  /** The near front paw in front of the body (lifted to tap); behind it otherwise. */
  pawUp?: boolean
}

export const restPose = (): Pose => ({
  bob: 0, squash: 1, lean: 0, tail: 0, ear: 0,
  legs: { leg_ff: { a: 0, lift: 0 }, leg_nf: { a: 0, lift: 0 }, leg_fr: { a: 0, lift: 0 }, leg_nr: { a: 0, lift: 0 } },
})

export const RIG_PARTS = Object.keys(PARTS).map((k) => `${DIR}/reven_rig_${k}.webp`)

export interface Rig {
  readonly el: HTMLElement
  set(p: Pose): void
}

const pct = (v: number, of: number): string => `${((v / of) * 100).toFixed(3)}%`

export function makeRig(): Rig {
  const el = document.createElement('div')
  el.className = 'e2-rig'
  const lean = document.createElement('div')
  lean.className = 'e2-rig__lean'
  el.append(lean)
  const parts = {} as Record<Part, HTMLImageElement>
  for (const [name, p] of Object.entries(PARTS) as [Part, (typeof PARTS)[Part]][]) {
    const img = document.createElement('img')
    img.className = `e2-rig__part e2-rig__${name}`
    img.alt = ''
    img.decoding = 'async'
    img.draggable = false
    img.src = `${DIR}/reven_rig_${name}.webp`
    img.style.left = pct(p.x, FW)
    img.style.top = pct(p.y, FH)
    img.style.width = pct(p.w, FW)
    img.style.height = pct(p.h, FH)
    img.style.transformOrigin = `${pct(p.px - p.x, p.w)} ${pct(p.py - p.y, p.h)}`
    lean.append(img)
    parts[name] = img
  }
  // Tipping back turns round the hind feet.
  lean.style.transformOrigin = `${pct(PARTS.leg_nr.px, FW)} 100%`
  return {
    el,
    set(p) {
      el.style.transform = `translateY(${pct(-p.bob, FH)}) scale(${(2 - p.squash).toFixed(4)}, ${p.squash.toFixed(4)})`
      lean.style.transform = p.lean ? `rotate(${p.lean.toFixed(2)}deg)` : ''
      for (const leg of LEGS) {
        const { a, lift } = p.legs[leg]
        parts[leg].style.transform = `translateY(${pct(-lift, PARTS[leg].h)}) rotate(${a.toFixed(2)}deg)`
      }
      parts.leg_nf.classList.toggle('is-up', !!p.pawUp)
      parts.tail.style.transform = `rotate(${p.tail.toFixed(2)}deg)`
      parts.ear.style.transform = `rotate(${p.ear.toFixed(2)}deg)`
    },
  }
}
