/**
 * STARS: the sky itself, painted in world units — the same for every
 * visitor (a fixed seed), so the server's stars always sit among the same
 * neighbours. Used by the page (each time the view moves) and by the saved
 * picture. Decoration only: none of these stars is anyone's.
 *
 * From the top: a deep night going lavender towards the hills, a faint
 * river of light, a pastel moon, the field (src/scenes/sky.ts's three
 * depths, from one seed), and along the bottom the hills with the little
 * cream garage and its pink roof — what "looking up" starts from.
 */
import { makeStars, type Random } from '@/scenes/sky'
import { HORIZON, SKY, scaleOf, visibleRect, type Box, type View } from '@/ui/starsView'

export interface DecorStar {
  readonly x: number
  readonly y: number
  readonly r: number
  readonly a: number
  readonly hue: 0 | 1 | 2
}

export interface Decor {
  readonly stars: readonly DecorStar[]
}

/** xorshift32: the same seed, the same sky. */
export function seeded(seed: number): Random {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s >>>= 0
    s ^= s >>> 17
    s ^= s << 5
    s >>>= 0
    return s / 0x1_0000_0000
  }
}

export const DECOR_SEED = 20261120

export function makeDecor(seed = DECOR_SEED): Decor {
  const f = makeStars(seeded(seed), { far: 760, mid: 170, near: 24 })
  const stars = [...f.far, ...f.mid, ...f.near].map((s) => ({
    x: s.x * SKY.w,
    // The field stays above the hills (and thins out just over them).
    y: Math.pow(s.y, 1.15) * SKY.h * (HORIZON + 0.02),
    r: s.r,
    a: s.a,
    hue: s.hue,
  }))
  return { stars }
}

const HUES = ['255,250,240', '255,232,206', '208,220,255'] as const

export const MOON = { x: 1130, y: 165, r: 34 } as const

/**
 * The painted sky (11-26, ElevenLabs, from the approved entrance): the night,
 * the river of light, the clouds and, along the bottom, the hills with the
 * garage and its telescope — the same SKY.w × SKY.h world, so nothing moves.
 * It has no moon and almost no stars of its own: those stay live, above it.
 * Until it has loaded (or if it never does) the drawn sky below stands in.
 */
export const BACKDROP = { src: '/assets/images/stars/sky_backdrop.webp', sm: '/assets/images/stars/sky_backdrop_sm.webp' } as const
/** Below this the painting is clouds, hills and the garage: no drawn field there. */
export const PAINTED_FIELD_END = 0.7
let backdrop: HTMLImageElement | null = null

/** Fetch the painted sky once; `ready` repaints when it arrives. `big` = a canvas over ~1400 device pixels wide. */
export function loadBackdrop(big: boolean, ready: () => void): void {
  if (backdrop || typeof Image === 'undefined') return
  const img = new Image()
  img.decoding = 'async'
  img.onload = () => {
    backdrop = img
    ready()
  }
  img.src = big ? BACKDROP.src : BACKDROP.sm
}

/** Whether the painted sky is what drawWorld paints (for the page's tests). */
export const hasBackdrop = (): boolean => backdrop !== null

/**
 * Paint the view. `ctx` is a canvas of `box` CSS pixels at `dpr` device
 * pixels each; `px` grows the stars' light for a bigger picture.
 */
export function drawWorld(ctx: CanvasRenderingContext2D, v: View, box: Box, decor: Decor, dpr = 1, px = 1): void {
  const s = scaleOf(v, box)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, box.w, box.h)
  // World → screen.
  ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (box.w / 2 - v.cx * s), dpr * (box.h / 2 - v.cy * s))

  const painted = backdrop
  if (painted) ctx.drawImage(painted, 0, 0, SKY.w, SKY.h)
  else drawPlainSky(ctx)

  // The field, only what is in the window.
  const r = visibleRect(v, box)
  const grow = Math.pow(v.z, 0.45) * px
  const fieldEnd = painted ? PAINTED_FIELD_END * SKY.h : Infinity
  for (const st of decor.stars) {
    if (st.y > fieldEnd) continue
    if (st.x < r.x - 20 || st.x > r.x + r.w + 20 || st.y < r.y - 20 || st.y > r.y + r.h + 20) continue
    const rad = (st.r * grow) / s
    ctx.fillStyle = `rgba(${HUES[st.hue]},${st.a.toFixed(2)})`
    ctx.beginPath()
    ctx.arc(st.x, st.y, rad, 0, Math.PI * 2)
    ctx.fill()
    if (st.r >= 2) {
      const glow = ctx.createRadialGradient(st.x, st.y, rad * 0.5, st.x, st.y, rad * 4.5)
      glow.addColorStop(0, `rgba(${HUES[st.hue]},${(0.45 * st.a).toFixed(2)})`)
      glow.addColorStop(1, `rgba(${HUES[st.hue]},0)`)
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.arc(st.x, st.y, rad * 4.5, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // The moon: pastel, with its own soft light.
  const mg = ctx.createRadialGradient(MOON.x, MOON.y, MOON.r * 0.8, MOON.x, MOON.y, MOON.r * 3.4)
  mg.addColorStop(0, 'rgba(255,236,214,0.35)')
  mg.addColorStop(1, 'rgba(255,236,214,0)')
  ctx.fillStyle = mg
  ctx.beginPath()
  ctx.arc(MOON.x, MOON.y, MOON.r * 3.4, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff3dc'
  ctx.beginPath()
  ctx.arc(MOON.x, MOON.y, MOON.r, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(240,214,196,0.7)'
  for (const [dx, dy, cr] of [[-10, -8, 7], [11, 6, 5], [-3, 13, 4]] as const) {
    ctx.beginPath()
    ctx.arc(MOON.x + dx, MOON.y + dy, cr, 0, Math.PI * 2)
    ctx.fill()
  }

  if (!painted && r.y + r.h > HORIZON * SKY.h - 40) drawHills(ctx)
}

/** The drawn sky: what shows before the painting loads (and if it never does). */
function drawPlainSky(ctx: CanvasRenderingContext2D): void {
  const sky = ctx.createLinearGradient(0, 0, 0, SKY.h)
  sky.addColorStop(0, '#0d0b2c')
  sky.addColorStop(0.42, '#1f1a52')
  sky.addColorStop(0.68, '#3d3279')
  sky.addColorStop(HORIZON, '#7c62a8')
  sky.addColorStop(1, '#c79bc6')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, SKY.w, SKY.h)

  // The river of light: soft blobs along a gentle diagonal.
  for (let i = 0; i < 9; i++) {
    const t = i / 8
    const bx = 80 + t * 1440
    const by = 700 - t * 560 + Math.sin(t * Math.PI) * 70
    const g = ctx.createRadialGradient(bx, by, 0, bx, by, 230)
    g.addColorStop(0, 'rgba(214,196,255,0.075)')
    g.addColorStop(1, 'rgba(214,196,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(bx - 230, by - 230, 460, 460)
  }
}

/** The hills and the garage, along the bottom of the sky. */
function drawHills(ctx: CanvasRenderingContext2D): void {
  const top = HORIZON * SKY.h
  ctx.fillStyle = '#4a3c7e'
  ctx.beginPath()
  ctx.moveTo(0, top + 40)
  ctx.quadraticCurveTo(260, top - 20, 520, top + 30)
  ctx.quadraticCurveTo(820, top + 70, 1080, top + 10)
  ctx.quadraticCurveTo(1340, top - 40, SKY.w, top + 36)
  ctx.lineTo(SKY.w, SKY.h)
  ctx.lineTo(0, SKY.h)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#33295e'
  ctx.beginPath()
  ctx.moveTo(0, top + 110)
  ctx.quadraticCurveTo(380, top + 60, 760, top + 120)
  ctx.quadraticCurveTo(1160, top + 170, SKY.w, top + 96)
  ctx.lineTo(SKY.w, SKY.h)
  ctx.lineTo(0, SKY.h)
  ctx.closePath()
  ctx.fill()

  // The garage: cream walls, a pink roof, a pink shutter, a lit window.
  const gx = 800
  const base = SKY.h - 26
  const ink = '#5d4677'
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.lineWidth = 5
  ctx.strokeStyle = ink
  ctx.fillStyle = '#fff6ee'
  ctx.beginPath()
  ctx.moveTo(gx - 70, base)
  ctx.lineTo(gx - 70, base - 62)
  ctx.lineTo(gx, base - 104)
  ctx.lineTo(gx + 70, base - 62)
  ctx.lineTo(gx + 70, base)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#ffb9cf'
  ctx.beginPath()
  ctx.roundRect(gx - 42, base - 52, 84, 52, 5)
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = 'rgba(93,70,119,0.45)'
  ctx.lineWidth = 3
  for (let k = 1; k < 4; k++) {
    ctx.beginPath()
    ctx.moveTo(gx - 36, base - 52 + k * 13)
    ctx.lineTo(gx + 36, base - 52 + k * 13)
    ctx.stroke()
  }
  ctx.strokeStyle = ink
  ctx.lineWidth = 16
  ctx.beginPath()
  ctx.moveTo(gx - 84, base - 58)
  ctx.lineTo(gx, base - 110)
  ctx.lineTo(gx + 84, base - 58)
  ctx.stroke()
  ctx.strokeStyle = '#ffc6d9'
  ctx.lineWidth = 9
  ctx.stroke()
  // A round window under the roof, lit.
  const wg = ctx.createRadialGradient(gx, base - 78, 0, gx, base - 78, 30)
  wg.addColorStop(0, 'rgba(255,226,150,0.55)')
  wg.addColorStop(1, 'rgba(255,226,150,0)')
  ctx.fillStyle = wg
  ctx.fillRect(gx - 30, base - 108, 60, 60)
  ctx.fillStyle = '#ffe39a'
  ctx.strokeStyle = ink
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(gx, base - 78, 10, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  // The telescope on its stand beside the garage, pointing up.
  const tx = gx + 118
  ctx.strokeStyle = ink
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(tx, base - 44)
  ctx.lineTo(tx - 16, base)
  ctx.moveTo(tx, base - 44)
  ctx.lineTo(tx + 16, base)
  ctx.moveTo(tx, base - 44)
  ctx.lineTo(tx, base)
  ctx.stroke()
  ctx.save()
  ctx.translate(tx, base - 48)
  ctx.rotate(-0.85)
  ctx.fillStyle = '#d7b7ff'
  ctx.beginPath()
  ctx.roundRect(-10, -9, 56, 18, 8)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#ffe08a'
  ctx.beginPath()
  ctx.roundRect(40, -11, 12, 22, 4)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}
