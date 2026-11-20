/**
 * STARS: the view onto the sky, as plain numbers (no DOM).
 *
 * The starlight server places every star in the unit square (x, y in 0–1,
 * supabase/migrations: `star_place`). The page maps that square onto one
 * fixed sky — SKY.w × SKY.h world units, the same shape for every visitor —
 * so a star is in the same place among its neighbours on a phone and on a
 * wide monitor; only how much of the sky fits in the window differs.
 *
 * A view is a centre in world units and a zoom. Zoom 1 is the smallest
 * that still covers the window with sky ("cover"), so there is never an
 * edge of nothing; the pan is held inside the sky.
 */

/** The sky, in world units. 16:10; the server's stars sit in its upper part. */
export const SKY = { w: 1600, h: 1000 } as const

/** Where the hills begin, as a fraction of the sky's height (src/ui/starsWorld.ts). */
export const HORIZON = 0.8

export const ZOOM = {
  min: 1,
  max: 6,
  /** One press of + or −, one notch of the wheel is a fraction of it. */
  step: 1.4,
  /** How close "go to star" comes. */
  focus: 3,
} as const

export interface View {
  /** The centre of the window, in world units. */
  readonly cx: number
  readonly cy: number
  /** 1 = cover. */
  readonly z: number
}

export interface Box {
  readonly w: number
  readonly h: number
}

export interface Point {
  readonly x: number
  readonly y: number
}

/** The opening view: the middle of the sky, a little above the middle. */
export const HOME: View = { cx: SKY.w / 2, cy: SKY.h * 0.4, z: 1 }

/** Where the "looking up" opening starts: a little closer, on the garage roof and the hills. */
export const LOW: View = { cx: SKY.w / 2, cy: SKY.h, z: 1.4 }

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v)

/**
 * How much of the sky's height a window shows at zoom 1: never all of it,
 * so there is always somewhere to look up to (and the opening's tilt from
 * the roofs to the stars has room).
 */
export const COVER_H = 0.72

/** Screen pixels per world unit at zoom 1: the sky covers the box. */
export function baseScale(box: Box): number {
  return Math.max(box.w / SKY.w, box.h / (SKY.h * COVER_H)) || 1
}

export function scaleOf(v: View, box: Box): number {
  return baseScale(box) * v.z
}

/** The zoom held in range and the centre held so the window is all sky. */
export function clampView(v: View, box: Box): View {
  const z = clamp(Number.isFinite(v.z) ? v.z : 1, ZOOM.min, ZOOM.max)
  const s = baseScale(box) * z
  const hw = box.w / s / 2
  const hh = box.h / s / 2
  const cx = hw * 2 >= SKY.w ? SKY.w / 2 : clamp(Number.isFinite(v.cx) ? v.cx : SKY.w / 2, hw, SKY.w - hw)
  const cy = hh * 2 >= SKY.h ? SKY.h / 2 : clamp(Number.isFinite(v.cy) ? v.cy : SKY.h / 2, hh, SKY.h - hh)
  return { cx, cy, z }
}

/** A world point on screen (box pixels, from its top left). */
export function toScreen(v: View, box: Box, wx: number, wy: number): Point {
  const s = scaleOf(v, box)
  return { x: (wx - v.cx) * s + box.w / 2, y: (wy - v.cy) * s + box.h / 2 }
}

/** A screen point in the world. */
export function toWorld(v: View, box: Box, sx: number, sy: number): Point {
  const s = scaleOf(v, box)
  return { x: (sx - box.w / 2) / s + v.cx, y: (sy - box.h / 2) / s + v.cy }
}

/** A server position (unit square) in world units. */
export function fromUnit(x: number, y: number): Point {
  return { x: clamp(x, 0, 1) * SKY.w, y: clamp(y, 0, 1) * SKY.h }
}

/** What part of the world is in the window. */
export function visibleRect(v: View, box: Box): { x: number; y: number; w: number; h: number } {
  const s = scaleOf(v, box)
  const w = box.w / s
  const h = box.h / s
  return { x: v.cx - w / 2, y: v.cy - h / 2, w, h }
}

/** A drag of (dx, dy) screen pixels: the sky moves with the finger. */
export function panBy(v: View, box: Box, dx: number, dy: number): View {
  const s = scaleOf(v, box)
  return clampView({ cx: v.cx - dx / s, cy: v.cy - dy / s, z: v.z }, box)
}

/** Zoom by `factor` about a screen point, which stays where it is. */
export function zoomAt(v: View, box: Box, factor: number, sx = box.w / 2, sy = box.h / 2): View {
  const z = clamp(v.z * (Number.isFinite(factor) && factor > 0 ? factor : 1), ZOOM.min, ZOOM.max)
  const before = toWorld(v, box, sx, sy)
  const s = baseScale(box) * z
  return clampView({ cx: before.x - (sx - box.w / 2) / s, cy: before.y - (sy - box.h / 2) / s, z }, box)
}

/** The view that has a star (unit position) in the middle, close. */
export function viewOn(star: { readonly x: number; readonly y: number }, box: Box, z: number = ZOOM.focus): View {
  const p = fromUnit(star.x, star.y)
  return clampView({ cx: p.x, cy: p.y, z }, box)
}

/** Is a world point in the window (with a margin in screen pixels)? */
export function inView(v: View, box: Box, wx: number, wy: number, margin = 0): boolean {
  const p = toScreen(v, box, wx, wy)
  return p.x >= -margin && p.y >= -margin && p.x <= box.w + margin && p.y <= box.h + margin
}

export const easeInOut = (t: number): number => {
  const k = clamp(t, 0, 1)
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
}

/**
 * The flight from one view to another, at t in 0–1: the centre glides, the
 * zoom changes evenly (in its logarithm), and a long flight backs out a
 * little in the middle so the visitor sees where they are going.
 */
export function flyAt(from: View, to: View, t: number, box: Box): View {
  const e = easeInOut(t)
  if (e <= 0) return from
  if (e >= 1) return to
  const s = baseScale(box)
  const dist = Math.hypot((to.cx - from.cx) * s, (to.cy - from.cy) * s)
  const diag = Math.hypot(box.w, box.h) || 1
  const dip = Math.min(0.6, (dist / diag) * 0.5)
  const z = Math.exp(Math.log(from.z) + (Math.log(to.z) - Math.log(from.z)) * e) / (1 + dip * Math.sin(Math.PI * e))
  return clampView({ cx: from.cx + (to.cx - from.cx) * e, cy: from.cy + (to.cy - from.cy) * e, z }, box)
}

/** How long a flight takes: longer for further, never dawdling. */
export function flyDuration(from: View, to: View, box: Box): number {
  const s = baseScale(box)
  const dist = Math.hypot((to.cx - from.cx) * s, (to.cy - from.cy) * s)
  const diag = Math.hypot(box.w, box.h) || 1
  const zoom = Math.abs(Math.log(to.z / from.z))
  return Math.round(clamp(520 + (dist / diag) * 700 + zoom * 180, 520, 1500))
}

/** The arrow keys, +/−, 0: what each does to the view. Null for any other key. */
export function keyView(v: View, box: Box, key: string, fast = false): View | null {
  const step = (fast ? 0.35 : 0.12) * Math.min(box.w, box.h)
  switch (key) {
    case 'ArrowLeft': return panBy(v, box, step, 0)
    case 'ArrowRight': return panBy(v, box, -step, 0)
    case 'ArrowUp': return panBy(v, box, 0, step)
    case 'ArrowDown': return panBy(v, box, 0, -step)
    case '+': case '=': return zoomAt(v, box, ZOOM.step)
    case '-': case '_': return zoomAt(v, box, 1 / ZOOM.step)
    case '0': case 'Home': return clampView(HOME, box)
    default: return null
  }
}

/** Two fingers: the zoom and the pan between their last and this position. */
export function pinch(v: View, box: Box, a0: Point, b0: Point, a1: Point, b1: Point): View {
  const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1
  const d1 = Math.hypot(b1.x - a1.x, b1.y - a1.y) || 1
  const m0 = { x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2 }
  const m1 = { x: (a1.x + b1.x) / 2, y: (a1.y + b1.y) / 2 }
  const zoomed = zoomAt(v, box, d1 / d0, m0.x, m0.y)
  return panBy(zoomed, box, m1.x - m0.x, m1.y - m0.y)
}

/** The view as a short string (the page puts it on the frame for tests). */
export function viewString(v: View): string {
  return `${v.cx.toFixed(1)},${v.cy.toFixed(1)},${v.z.toFixed(3)}`
}
