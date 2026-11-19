// Rasterise the 2.0 marks (scripts/brand_v2.py) to every icon size, in Chromium.
//   node scripts/brand_v2_png.mjs
import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
const dir = new URL('../public/assets/images/brand/v2/', import.meta.url)
const svg = (n) => readFileSync(new URL(n, dir), 'utf8')
const square = (s) => s.replace(/rx="\d+"\/><\/clipPath>/, 'rx="0"/></clipPath>') // full bleed: the platform rounds it
const jobs = [
  ['favicon-16.png', svg('mark_tiny.svg'), 16], ['favicon-32.png', svg('mark_small.svg'), 32], ['favicon-48.png', svg('mark_small.svg'), 48],
  ['apple-touch-icon-180.png', square(svg('mark.svg')), 180],
  ['pwa-192.png', svg('mark.svg'), 192], ['pwa-512.png', svg('mark.svg'), 512],
  ['pwa-maskable-512.png', square(svg('mark.svg')), 512],
  ['sns-400.png', square(svg('mark.svg')), 400], ['sns-1080.png', square(svg('mark.svg')), 1080],
]
writeFileSync(new URL('favicon.svg', dir), svg('mark_small.svg'))
const b = await chromium.launch()
const p = await b.newPage()
for (const [name, s, px] of jobs) {
  await p.setViewportSize({ width: px, height: px })
  await p.setContent(`<html><body style="margin:0;background:transparent">${s.replace('<svg ', `<svg width="${px}" height="${px}" `)}</body></html>`)
  await p.screenshot({ path: new URL(name, dir).pathname, omitBackground: true, clip: { x: 0, y: 0, width: px, height: px } })
  console.log(name, px)
}
await b.close()
