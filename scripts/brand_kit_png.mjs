// Rasterise the official logo SVGs (scripts/brand_kit_logos.py) in Chromium.
//   node scripts/brand_kit_png.mjs [svgDir] [pngDir]
// Each SVG → PNG at its own width ×1 and ×2 (and square ones at 1024/512/256/128),
// transparent wherever the SVG has no background of its own.
import { chromium } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const KIT = path.join(os.homedir(), 'Desktop/EUNGARAGE_OFFICIAL_BRAND_KIT/01_공식로고')
const SVG = process.argv[2] ?? path.join(KIT, 'svg')
const PNG = process.argv[3] ?? path.join(KIT, 'png')
fs.mkdirSync(PNG, { recursive: true })

const b = await chromium.launch()
const p = await b.newPage()
const out = []
for (const f of fs.readdirSync(SVG).filter((n) => n.endsWith('.svg')).sort()) {
  const src = fs.readFileSync(path.join(SVG, f), 'utf8')
  const vb = /viewBox="([-\d. ]+)"/.exec(src)[1].split(/\s+/).map(Number)
  const [w, h] = [vb[2], vb[3]]
  const square = Math.abs(w - h) < 1
  const widths = square ? [1024, 512, 256, 128] : [Math.round(w * 2), Math.round(w)]
  for (const W of widths) {
    const H = Math.round((W * h) / w)
    await p.setViewportSize({ width: W, height: H })
    const s = src.replace(/<svg ([^>]*?)(width="[^"]*" height="[^"]*")?>/, (m, a) => `<svg ${a.replace(/ ?width="[^"]*"| ?height="[^"]*"/g, '')} width="${W}" height="${H}">`)
    await p.setContent(`<html><body style="margin:0;background:transparent">${s}</body></html>`)
    const name = `${f.replace('.svg', '')}_${W}x${H}.png`
    await p.screenshot({ path: path.join(PNG, name), omitBackground: true, clip: { x: 0, y: 0, width: W, height: H } })
    out.push(name)
  }
}
await b.close()
console.log(out.length, 'pngs')
