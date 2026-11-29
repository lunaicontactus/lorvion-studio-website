/**
 * How often the crew turn (11-28: "they sometimes spin round and round very fast").
 *
 *   node scripts/turn-probe.mjs <base-url> [seconds=120]
 *
 * Watches every crew member's sprite in the room and counts: direction changes (the walk frames'
 * left/right/front/back), front↔back turn animations, and "flurries" — three or more direction
 * changes inside one second, which is what reads as spinning.
 */
import { chromium } from '@playwright/test'

const base = process.argv[2] ?? 'http://localhost:4400'
const secs = Number(process.argv[3] ?? 120)
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
await p.goto(base + '/', { waitUntil: 'load' })
await p.locator('[data-alley-enter]').click()
await p.waitForSelector('.npc', { state: 'attached', timeout: 20000 })
await p.waitForTimeout(2000)
await p.evaluate(() => {
  const w = window
  w.__turns = []
  const dirOf = (src) => (/\/(left|right|front|back)\//.exec(src ?? '') ?? [])[1] ?? null
  for (const npc of document.querySelectorAll('.npc')) {
    const id = npc.dataset.npc
    const art = npc.querySelector('.npc__art')
    let last = null
    const check = () => {
      const img = art.querySelector('img') ?? art
      const d = dirOf(img.getAttribute('src') ?? getComputedStyle(art).backgroundImage)
      if (d && d !== last) { if (last) w.__turns.push({ id, t: performance.now(), kind: 'dir', from: last, to: d, state: npc.dataset.state, routine: npc.dataset.routine ?? '' }); last = d }
    }
    new MutationObserver((ms) => {
      for (const m of ms) if (m.type === 'attributes' && m.attributeName === 'class' && m.target === art && art.classList.contains('is-turn')) w.__turns.push({ id, t: performance.now(), kind: 'turn' })
      check()
    }).observe(art, { attributes: true, subtree: true, attributeFilter: ['src', 'class', 'style'] })
  }
})
await p.waitForTimeout(secs * 1000)
const r = await p.evaluate(() => {
  const ev = window.__turns
  const by = {}
  for (const e of ev) { by[e.id] ??= { dir: 0, turnAnim: 0, flurries: 0, times: [] }; if (e.kind === 'dir') { by[e.id].dir++; by[e.id].times.push(e.t) } else by[e.id].turnAnim++ }
  for (const v of Object.values(by)) {
    let f = 0
    for (let i = 2; i < v.times.length; i++) if (v.times[i] - v.times[i - 2] < 1000) f++
    v.flurries = f; delete v.times
  }
  return by
})
console.log(JSON.stringify({ seconds: secs, crew: r }))
if (process.argv[4] === 'trace') {
  const ev = await p.evaluate(() => window.__turns.filter((e) => e.kind === 'dir'))
  const states = {}
  for (const e of ev) { const k = `${e.state}${e.routine ? '/' + e.routine : ''}`; states[k] = (states[k] ?? 0) + 1 }
  console.log('by state', JSON.stringify(states))
  const poko = ev.filter((e) => e.id === (process.argv[5] ?? 'poko')).slice(0, 30).map((e) => `${Math.round(e.t)} ${e.from}>${e.to} ${e.state}`)
  console.log(poko.join('\n'))
}
await b.close()
