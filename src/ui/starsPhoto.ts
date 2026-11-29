/**
 * STARS: "사진 저장" — the view (or one star, close) as a PNG, with the
 * EUNGARAGE 2.0 mark and, for a star, its name and code. Only what is
 * public is drawn: the same names and codes the sky shows.
 */
import type { SkyStar } from '@/systems/backend'
import { fmtDate, L } from '@/systems/i18n'
import { photoName } from '@/ui/starsData'
import { colourHex, gradeRadius } from '@/ui/starsStyles'
import { drawWorld, type Decor } from '@/ui/starsWorld'
import { fromUnit, toScreen, type Box, type View } from '@/ui/starsView'

// a PNG, not the SVG: the bar's SVG carries its icon as an embedded image, which Safari will not draw onto a canvas it then lets you save
export const LOGO = '/assets/images/brand/v3/lockup.png'
/** The lockup's own shape (its viewBox). */
const LOGO_W = 422
const LOGO_H = 128

/** The picture's size for a window of `box`: the same shape, about 1600 wide. */
export function photoSize(box: Box, long = 1600, max = 2000): { w: number; h: number; k: number } {
  const bw = Math.max(1, box.w)
  const bh = Math.max(1, box.h)
  let k = long / bw
  if (bh * k > max) k = max / bh
  return { w: Math.round(bw * k), h: Math.round(bh * k), k }
}

export interface PhotoInput {
  readonly view: View
  readonly box: Box
  readonly decor: Decor
  readonly stars: readonly SkyStar[]
  readonly selected: SkyStar | null
  /** The stars are the development server's test stars. */
  readonly demo: boolean
  readonly now?: Date
}

const loadImage = (src: string): Promise<HTMLImageElement | null> => new Promise((resolve) => {
  const img = new Image()
  const t = setTimeout(() => resolve(null), 3000)
  img.onload = () => { clearTimeout(t); resolve(img) }
  img.onerror = () => { clearTimeout(t); resolve(null) }
  img.src = src
})

const FONT = 'system-ui, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'

function plate(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fill()
}

/** Paint the picture. */
export async function renderPhoto(o: PhotoInput): Promise<HTMLCanvasElement> {
  const { w, h, k } = photoSize(o.box)
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const ctx = out.getContext('2d')
  if (!ctx) return out
  const box = { w, h }
  drawWorld(ctx, o.view, box, o.decor, 1, k)
  ctx.setTransform(1, 0, 0, 1, 0, 0)

  // The server's stars, where they are in this view.
  const grow = Math.pow(o.view.z, 0.45) * k
  for (const s of o.stars) {
    const wp = fromUnit(s.x, s.y)
    const p = toScreen(o.view, box, wp.x, wp.y)
    if (p.x < -60 || p.y < -60 || p.x > w + 60 || p.y > h + 60) continue
    const hex = colourHex(s.color)
    const r = gradeRadius(s.grade) * grow
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4)
    g.addColorStop(0, hex)
    g.addColorStop(0.3, `${hex}99`)
    g.addColorStop(1, `${hex}00`)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(p.x, p.y, r * 4, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2)
    ctx.fill()
    // The flare that marks a server star, as on the page.
    for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
      const fl = ctx.createLinearGradient(p.x - dx * r * 3.5, p.y - dy * r * 3.5, p.x + dx * r * 3.5, p.y + dy * r * 3.5)
      fl.addColorStop(0, `${hex}00`)
      fl.addColorStop(0.5, '#ffffffee')
      fl.addColorStop(1, `${hex}00`)
      ctx.fillStyle = fl
      if (dx) ctx.fillRect(p.x - r * 3.5, p.y - 0.8 * k, r * 7, 1.6 * k)
      else ctx.fillRect(p.x - 0.8 * k, p.y - r * 3.5, 1.6 * k, r * 7)
    }
    if (o.selected?.code === s.code) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'
      ctx.lineWidth = 2.5 * k
      ctx.setLineDash([6 * k, 6 * k])
      ctx.beginPath()
      ctx.arc(p.x, p.y, r * 3.2 + 8 * k, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
    }
  }

  // The plate: the star's name and code, or the sky's.
  const u = Math.max(w, h) / 100
  const pad = u * 1.6
  const big = Math.round(u * 2.6)
  const small = Math.round(u * 1.45)
  const lines: [string, string][] = []
  const now = o.now ?? new Date()
  if (o.selected) {
    lines.push([`800 ${big}px ${FONT}`, `★ ${o.selected.name}`])
    lines.push([`700 ${small}px ${FONT}`, `${o.selected.code} · ${fmtDate(o.selected.created_at)}`])
  } else {
    lines.push([`800 ${big}px ${FONT}`, L('EUNGARAGE 별빛 서버', 'EUNGARAGE Starlight Server')])
    lines.push([`700 ${small}px ${FONT}`, fmtDate(now)])
  }
  lines.push([`600 ${Math.round(small * 0.9)}px ${FONT}`, o.demo
    ? L('테스트 별 · 개발용 데모 데이터', 'Test stars · development demo data')
    : L('EUNGARAGE 안의 가상 기념 별', 'A virtual keepsake star inside EUNGARAGE')])
  let tw = 0
  for (const [f, t] of lines) {
    ctx.font = f
    tw = Math.max(tw, ctx.measureText(t).width)
  }
  const lh = [big * 1.3, small * 1.5, small * 1.4]
  const ph = lh.reduce((a, b) => a + b, 0) + pad * 1.6
  const pw = Math.min(w * 0.62, tw + pad * 2)
  const px = u * 2.4
  const py = h - u * 2.4 - ph
  plate(ctx, px, py, pw, ph, u * 1.6, 'rgba(255,249,242,0.94)')
  ctx.textBaseline = 'top'
  let y = py + pad
  lines.forEach(([f, t], i) => {
    ctx.font = f
    ctx.fillStyle = i === 0 ? '#4b3a3f' : i === 1 ? '#a3305f' : '#6f5b63'
    ctx.fillText(t, px + pad, y, pw - pad * 2)
    y += lh[i]!
  })

  // The mark, bottom right.
  const logo = await loadImage(LOGO)
  const lw = Math.min(w * 0.3, u * 22)
  const lhh = (lw * LOGO_H) / LOGO_W
  const lx = w - u * 2.4 - lw - u * 1.2
  const ly = h - u * 2.4 - lhh - u * 1.2
  plate(ctx, lx - u * 1.2, ly - u * 1.2, lw + u * 2.4, lhh + u * 2.4, (lhh + u * 2.4) / 2, 'rgba(255,249,242,0.9)')
  if (logo) ctx.drawImage(logo, lx, ly, lw, lhh)
  else {
    ctx.font = `800 ${Math.round(lhh * 0.6)}px ${FONT}`
    ctx.fillStyle = '#5d4677'
    ctx.textBaseline = 'middle'
    ctx.fillText('EUNGARAGE', lx, ly + lhh / 2, lw)
  }
  return out
}

/** Paint and download. Resolves to the file name, or null if the browser would not. */
export async function savePhoto(o: PhotoInput): Promise<string | null> {
  const canvas = await renderPhoto(o)
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
  if (!blob) return null
  const name = photoName(o.selected?.code ?? null, o.now ?? new Date())
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.hidden = true
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
  return name
}
