// Print the brand guide and the gallery to PDF (Chromium), from the kit's own HTML.
//   node scripts/brand_kit_pdf.mjs
import { chromium } from '@playwright/test'
import os from 'node:os'
import path from 'node:path'
const K = path.join(os.homedir(), 'Desktop/EUNGARAGE_OFFICIAL_BRAND_KIT')
const b = await chromium.launch()
const p = await b.newPage()
for (const [src, out] of [['15_브랜드가이드/브랜드가이드.html', '15_브랜드가이드/EUNGARAGE_공식브랜드가이드.pdf'], ['16_전체미리보기/갤러리.html', '16_전체미리보기/EUNGARAGE_공식브랜드_전체미리보기.pdf']]) {
  await p.goto('file://' + path.join(K, src), { waitUntil: 'load' })
  await p.evaluate(async () => { for (const i of document.images) { i.loading = 'eager'; if (!i.complete) await new Promise((r) => { i.onload = i.onerror = r }) } })
  await p.pdf({ path: path.join(K, out), format: 'A4', printBackground: true, margin: { top: '14mm', bottom: '14mm', left: '12mm', right: '12mm' } })
  console.log(out)
}
await b.close()
