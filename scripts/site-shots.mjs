/**
 * Every page of the site, as a visitor sees it, on a PC and on a phone — with what went
 * wrong on each (11-28).
 *
 *   node scripts/site-shots.mjs <base-url> <out-dir> [only=path,path]
 *
 * Writes <out>/PC/NN_name.png, <out>/모바일/NN_name.png and <out>/점검결과.json:
 * console errors, failed requests (4xx/5xx), pictures that did not load, sideways overflow,
 * and any first-edition picture a page asked for.
 */
import { chromium, webkit } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const base = process.argv[2] ?? 'http://localhost:4321'
const out = process.argv[3] ?? 'shots'
const only = (process.argv[4] ?? '').replace(/^only=/, '').split(',').filter(Boolean)
const PAGES = [
  ['index', '/'], ['crew', '/crew.html'], ['studio', '/studio.html'], ['works', '/works.html'],
  ['works-lunai', '/works/lunai.html'], ['works-wormup', '/works/wormup.html'], ['works-codetta', '/works/codetta.html'], ['works-liminal', '/works/liminal.html'],
  ['works-lumiora', '/works/lumiora.html'], ['works-rubato', '/works/rubato.html'],
  ['arcade', '/arcade.html'], ['stars', '/stars.html'], ['guestbook', '/guestbook.html'], ['photo', '/photo.html'], ['diary', '/diary.html'],
  ['radio', '/radio.html'], ['press', '/press.html'], ['settings', '/settings.html'], ['contact', '/contact.html'], ['support', '/support.html'],
  ['privacy', '/privacy.html'], ['terms', '/terms.html'], ['community-guidelines', '/community-guidelines.html'], ['account-deletion', '/account-deletion.html'],
  ['admin', '/admin.html'], ['404', '/no-such-page.html'],
].filter(([n]) => !only.length || only.includes(n))
const LEGACY = /\/assets\/images\/(garage\/|alley\/|dokkaebi\/|dokkaebi-v2\/|dokka\/|playground\/|wip\/|archive\/|brand\/eungarage_|brand\/v2\/(?!ribbon\.svg)|og-image\.jpg|favicon|icon-\d)/
const report = {}

async function run(kind, browserType, ctxOpts, dir) {
  const browser = await browserType.launch()
  const ctx = await browser.newContext(ctxOpts)
  fs.mkdirSync(path.join(out, dir), { recursive: true })
  let n = 0
  for (const [name, p] of PAGES) {
    n += 1
    const page = await ctx.newPage()
    const r = { console: [], failed: [], legacy: [] }
    page.on('console', (m) => { if (m.type() === 'error') r.console.push(m.text().slice(0, 200)) })
    page.on('pageerror', (e) => r.console.push(String(e).slice(0, 200)))
    page.on('response', (res) => { if (res.status() >= 400 && !(name === '404' && res.url().includes('no-such-page'))) r.failed.push(`${res.status()} ${new URL(res.url()).pathname}`) })
    page.on('request', (q) => { const u = new URL(q.url()); if (LEGACY.test(u.pathname)) r.legacy.push(u.pathname) })
    await page.goto(base + p, { waitUntil: 'load' })
    await page.waitForTimeout(900)
    if (name === 'index') { await page.waitForTimeout(1500) }
    const h = await page.evaluate(() => document.documentElement.scrollHeight)
    for (let y = 0; y < h; y += 700) { await page.evaluate((yy) => scrollTo(0, yy), y); await page.waitForTimeout(90) }
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(350)
    r.broken = await page.evaluate(() => [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute('src')).map((i) => i.getAttribute('src')))
    r.overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    r.title = await page.title()
    await page.screenshot({ path: path.join(out, dir, `${String(n).padStart(2, '0')}_${name}.png`), fullPage: true })
    report[`${kind}:${name}`] = r
    await page.close()
  }
  // inside the garage, and a poster's link
  if (!only.length || only.includes('garage')) {
    const page = await ctx.newPage()
    await page.goto(base + '/', { waitUntil: 'load' })
    await page.locator('[data-alley-enter]').click()
    await page.waitForSelector('[data-object]', { timeout: 20000 }).catch(() => {})
    await page.waitForTimeout(4500)
    await page.screenshot({ path: path.join(out, dir, `${String(n + 1).padStart(2, '0')}_차고내부.png`), fullPage: true })
    await page.close()
  }
  await browser.close()
}
await run('pc', chromium, { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, 'PC')
await run('mobile', webkit, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }, '모바일')
fs.writeFileSync(path.join(out, '점검결과.json'), JSON.stringify(report, null, 1))
const bad = Object.entries(report).filter(([, r]) => r.console.length || r.failed.length || r.broken.length || r.overflow > 1 || r.legacy.length)
console.log(JSON.stringify({ screens: Object.keys(report).length, withProblems: bad.length, problems: Object.fromEntries(bad.map(([k, r]) => [k, { console: r.console.slice(0, 3), failed: r.failed.slice(0, 5), broken: r.broken.slice(0, 5), overflow: r.overflow, legacy: r.legacy.slice(0, 5) }])) }, null, 1))
