#!/usr/bin/env node
// Re-check the garage after a new painting goes in (docs/ART_PLAN_1124.md
// step 4, item 8 of the 11-22 brief): every thing in the room is where its
// data says, big enough to press, and opens what it should; the crew stay on
// the floor, out of the furniture and out of each other; a carried one is
// refused over furniture and lands on the floor.
//
//   npm run dev:v2                      (and npm run db:local, for the telescope's server)
//   node scripts/verify-room.mjs [--base http://localhost:4321] [--room v2|v1] [--secs 60] [--out <dir>]
//
// It drives a headless browser (no window opens). Results are LOCAL: the
// dev server on this computer. Exit code 1 if anything failed.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const arg = (f, d) => { const i = process.argv.indexOf(f); return i >= 0 ? process.argv[i + 1] : d }
const BASE = arg('--base', 'http://localhost:4321')
const ROOM = arg('--room', 'v2')
const SECS = Number(arg('--secs', '60'))
const OUT = arg('--out', join(process.env.HOME ?? '.', 'Developer/eungarage-qa/verify-room'))
mkdirSync(OUT, { recursive: true })
const SEED = arg('--seed', '')
const q = `?room=${ROOM}${SEED ? `&npcseed=${SEED}` : ''}`

const results = []
const rec = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`) }

const b = await chromium.launch()
async function enter(opt) {
  const ctx = await b.newContext({ ...opt, reducedMotion: 'no-preference' })
  await ctx.addInitScript(() => { try { localStorage.setItem('eungarage:garageHinted', 'true') } catch { /* private mode */ } })
  const p = await ctx.newPage()
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(`${BASE}/${q}&roomdebug=1`, { waitUntil: 'networkidle' })
  await p.locator('[data-alley-enter]').click()
  await p.locator('[data-mh]').waitFor({ state: 'visible', timeout: 20_000 })
  // --big: the whole room on screen (크게 보기), so every crew member is seen.
  if (process.argv.includes('--big') && !opt.isMobile) await p.locator('[data-mh-big]').click()
  await p.waitForTimeout(2500)
  return { ctx, p, errs }
}
// The room's own data, as the page sees it (V2-aware: same modules, same query).
const layout = (p) => p.evaluate(async () => {
  const W = await import('/src/data/world.ts'); const N = await import('/src/data/navigation.ts')
  const world = W.worldFor(false); const nav = N.navFor(false)
  return { width: world.width, height: world.height, objects: world.objects.map((o) => ({ id: o.id, rect: o.rect, action: o.action, enabled: o.enabled, locked: !!o.locked })),
    blocks: world.zones.filter((z) => z.blocks).map((z) => ({ id: z.id, ...z.blocks })), floor: nav.floor, crewH: nav.height, obstacles: nav.obstacles ?? [] }
})

console.log(`\nverify-room — LOCAL ${BASE} — room=${ROOM} — ${new Date().toISOString()}\n`)

// ── PC: hit areas, actions, overlay picture ──
{
  const { ctx, p, errs } = await enter({ viewport: { width: 1440, height: 900 } })
  const L = await layout(p)
  await p.locator('[data-mh-slot]').screenshot({ path: join(OUT, `room_${ROOM}_debug_pc.png`) })
  const scale = await p.evaluate((w) => document.querySelector('[data-garage-room]')?.getBoundingClientRect().width / w, L.width)
  let placed = 0; const misplaced = []; const small = []
  for (const o of L.objects) {
    const el = p.locator(`[data-object="${o.id}"]`)
    if (!(await el.count())) { misplaced.push(`${o.id}: no element`); continue }
    const box = await el.evaluate((e) => { const r = e.getBoundingClientRect(); const room = document.querySelector('[data-garage-room]').getBoundingClientRect(); return { x: r.left - room.left, y: r.top - room.top, w: r.width, h: r.height } })
    const s = (v) => v / scale
    // The hit box is the data rect plus a deliberate pad (garage.ts hitPadding,
    // at most 90 a side): it must hold the rect, and not reach much further.
    const l = o.rect.x - s(box.x), t = o.rect.y - s(box.y)
    const r = s(box.x + box.w) - (o.rect.x + o.rect.w), btm = s(box.y + box.h) - (o.rect.y + o.rect.h)
    if (Math.min(l, t, r, btm) < -3) misplaced.push(`${o.id} misses its rect by ${Math.round(-Math.min(l, t, r, btm))}`)
    else if (Math.max(l, t, r, btm) > 93) misplaced.push(`${o.id} reaches ${Math.round(Math.max(l, t, r, btm))} past its rect`)
    else placed++
    if (box.w < 44 || box.h < 44) small.push(`${o.id} ${Math.round(box.w)}×${Math.round(box.h)}`)
    if (o.rect.x < 0 || o.rect.y < 0 || o.rect.x + o.rect.w > L.width || o.rect.y + o.rect.h > L.height) misplaced.push(`${o.id} outside the painting`)
  }
  rec(`PC: all ${L.objects.length} hit areas sit where the data says`, misplaced.length === 0, misplaced.join('; ') || `${placed} placed`)
  rec('PC: every hit area is at least 44×44 px on screen', small.length === 0, small.join('; ') || 'all ≥ 44 px')

  // Each one does what it should — each from a fresh room, so one thing's
  // leftovers (a hash, a viewer, a world change) cannot hide the next.
  const bad = []
  const fresh = async () => {
    await p.goto(`${BASE}/${q}&roomdebug=1`, { waitUntil: 'networkidle' })
    await p.locator('[data-alley-enter]').click()
    await p.locator('[data-mh]').waitFor({ state: 'visible' })
    await p.waitForTimeout(1800)
  }
  for (const o of L.objects.filter((x) => x.enabled && !x.locked)) {
    await fresh()
    const el = p.locator(`[data-object="${o.id}"]`)
    await el.focus()
    await p.waitForTimeout(700)
    await el.click({ force: true })
    await p.waitForTimeout(1500)
    const a = o.action
    const seen = async (sel) => p.locator(sel).first().isVisible().catch(() => false)
    let ok
    if (a.kind === 'link') ok = p.url().includes(a.href.split('?')[0])
    else if (a.kind === 'panel' && a.panelId === 'arcade') ok = await seen('[data-game-picker]')
    // The secret door stays shut until three stars are earned (by design):
    // a fresh visitor must find it locked and counting, not open.
    else if (a.kind === 'panel' && a.panelId === 'archive') ok = /#archive/.test(p.url()) || (await el.getAttribute('data-secret')) === 'locked'
    else if (a.kind === 'panel' && a.panelId === 'outside') ok = await seen('[data-panel-root]') || /#(outside|playground)/.test(p.url()) || await seen('[data-playground]')
    else ok = await seen('[data-panel-root]')
    if (!ok) bad.push(`${o.id}: ${a.kind} ${a.panelId ?? a.projectId ?? a.href ?? ''} did not open (url ${new URL(p.url()).pathname}${new URL(p.url()).hash})`)
  }
  await fresh()
  rec('PC: every enabled thing opens what it should (panel or page)', bad.length === 0, bad.join('; ') || 'all opened')
  rec('PC: no script errors', errs.length === 0, errs.slice(0, 2).join(' | '))
  writeFileSync(join(OUT, `layout_${ROOM}.json`), JSON.stringify(L, null, 2))

  // ── the crew, left alone ──
  const crew = await p.evaluate(async ({ secs, L }) => {
    const out = { samples: 0, offFloor: {}, inBlock: {}, close: 0, still: {}, log: [] }
    const last = {}
    for (let t = 0; t < secs * 4; t++) {
      await new Promise((r) => setTimeout(r, 250))
      // Only what is on screen: crew outside the room's frame are not drawn
      // (garage.ts culls them and leaves their last transform), so their
      // DOM positions are stale and nobody can see them.
      const frame = document.querySelector('[data-mh-slot]')?.getBoundingClientRect()
      const inFrame = (e) => { const r = e.querySelector('.npc__art')?.getBoundingClientRect(); if (!r || !frame) return true; const cx = (r.left + r.right) / 2; return cx > frame.left && cx < frame.right && r.bottom > frame.top && r.top < frame.bottom }
      const crew = [...document.querySelectorAll('.npc')].filter((e) => e.style.opacity !== '0' && inFrame(e)).map((e) => {
        const m = /translate3d\(([-\d.]+)px, ([-\d.]+)px/.exec(e.style.transform) || []
        return { id: e.dataset.npc, x: +m[1], y: +m[2], st: e.dataset.state, carried: e.classList.contains('is-carried') }
      })
      out.samples++
      // What the eye sees: two silhouettes covering each other on screen.
      const boxes = [...document.querySelectorAll('.npc')].filter((e) => Number(e.style.opacity || 1) > 0.5 && e.dataset.state !== 'AWAY' && !e.classList.contains('is-carried') && inFrame(e))
        .map((e) => {
          // The drawn body: the sprite's frame less its side margins (the
          // frame leaves room to lean; the body is about three quarters of it).
          const f = e.querySelector('.npc__art')?.getBoundingClientRect()
          if (!f || f.width === 0) return { id: e.dataset.npc, r: null }
          const w = f.width * 0.74
          return { id: e.dataset.npc, r: { left: f.left + (f.width - w) / 2, right: f.left + (f.width + w) / 2, top: f.top + f.height * 0.08, bottom: f.bottom, width: w, height: f.height * 0.92 } }
        }).filter((b) => b.r)
      let heavy = false
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i].r, b = boxes[j].r
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (w > 0 && h > 0 && (w * h) / Math.min(a.width * a.height, b.width * b.height) > 0.4) {
          heavy = true
          const key = [boxes[i].id, boxes[j].id].sort().join('+')
          const stOf = (k) => { const e = document.querySelector(`.npc[data-npc="${k}"]`); const m = /translate3d\(([-\d.]+)px, ([-\d.]+)px/.exec(e?.style.transform ?? '') || []; return `${e?.dataset.state}@${Math.round(+m[1])},${Math.round(+m[2])}` }
          out.vlog ??= []
          if (out.vlog.length < 40) out.vlog.push(`${(out.samples / 4).toFixed(1)}s ${boxes[i].id}:${stOf(boxes[i].id)} ${boxes[j].id}:${stOf(boxes[j].id)}`)
          out.visualPairs ??= {}
          out.visualPairs[key] = (out.visualPairs[key] || 0) + 1
        }
      }
      out.visualRun = heavy ? (out.visualRun ?? 0) + 1 : 0
      out.visualWorst = Math.max(out.visualWorst ?? 0, out.visualRun)
      out.visual = (out.visual ?? 0) + (heavy ? 1 : 0)
      for (const c of crew) {
        if (!c.carried && (c.y < L.floor.top - 6 || c.y > L.floor.bottom + 6)) { out.offFloor[c.id] = (out.offFloor[c.id] || 0) + 1; if (out.log.length < 8) out.log.push(`${c.id} off floor at ${Math.round(c.x)},${Math.round(c.y)}`) }
        // Sitting on a seat is sitting on furniture by design (the cushions are in the sofa's box).
        if (c.st !== 'SIT') for (const bl of L.blocks) if (c.x > bl.x + 10 && c.x < bl.x + bl.w - 10 && c.y > bl.y + 4 && c.y < bl.y + bl.h - 4) { out.inBlock[c.id] = (out.inBlock[c.id] || 0) + 1; if (out.log.length < 8) out.log.push(`${c.id} ${c.st} inside ${bl.id} at ${Math.round(c.x)},${Math.round(c.y)}`) }
        // Liveliness: how far each one goes, and the longest it stands still.
        out.dist ??= {}; out.lastPos ??= {}; out.stillRun ??= {}; out.stillMax ??= {}
        const lp = out.lastPos[c.id]
        const step = lp ? Math.hypot(c.x - lp.x, c.y - lp.y) : 0
        if (step < 400) out.dist[c.id] = (out.dist[c.id] || 0) + step
        out.stillRun[c.id] = step < 1 ? (out.stillRun[c.id] || 0) + 1 : 0
        out.stillMax[c.id] = Math.max(out.stillMax[c.id] || 0, out.stillRun[c.id])
        out.lastPos[c.id] = { x: c.x, y: c.y }
        const k = `${Math.round(c.x)},${Math.round(c.y)}`
        out.still[c.id] = last[c.id] === k ? (out.still[c.id] || 0) + 1 : 0
        last[c.id] = k
      }
      out.walkingSamples = (out.walkingSamples ?? 0) + (crew.some((c) => c.st === 'WALK') ? 1 : 0)
      for (let i = 0; i < crew.length; i++) for (let j = i + 1; j < crew.length; j++) {
        if (Math.hypot(crew[i].x - crew[j].x, (crew[i].y - crew[j].y) * 1.6) < L.crewH * 0.22) {
          out.close++
          // Walking past each other is life; standing on top of each other is not.
          const key = [crew[i].id, crew[j].id].sort().join('+')
          const bothStill = out.still[crew[i].id] > 0 && out.still[crew[j].id] > 0
          out.stack ??= {}
          out.stack[key] = bothStill ? (out.stack[key] || 0) + 1 : 0
          out.worstStack = Math.max(out.worstStack ?? 0, out.stack[key])
          if (out.log.length < 12) out.log.push(`${key} ${bothStill ? 'standing' : 'passing'} at ${Math.round(crew[i].x)},${Math.round(crew[i].y)}`)
        }
      }
    }
    return out
  }, { secs: SECS, L })
  const off = Object.values(crew.offFloor).reduce((a, n) => a + n, 0)
  const inb = Object.values(crew.inBlock).reduce((a, n) => a + n, 0)
  rec(`crew (${SECS} s): nobody off the floor band`, off === 0, off ? crew.log.join('; ') : `${crew.samples} samples`)
  rec(`crew (${SECS} s): nobody standing or walking inside furniture (seats excepted)`, inb === 0, inb ? `${JSON.stringify(crew.inBlock)} · ${crew.log.filter((l) => l.includes('inside')).slice(0, 3).join('; ')}` : 'none')
  rec(`crew (${SECS} s): nobody stands on top of another for a second or more`, (crew.worstStack ?? 0) < 4, `${crew.close} close samples (walking past included) · longest standing overlap ${((crew.worstStack ?? 0) / 4).toFixed(2)} s${crew.close ? ` · ${crew.log.filter((l) => /standing|passing/.test(l)).slice(0, 4).join('; ')}` : ''}`)

  // Not still by being kept apart: they keep moving about.
  const dists = Object.values(crew.dist ?? {})
  const avgDist = dists.length ? dists.reduce((a, n) => a + n, 0) / dists.length : 0
  const longestStill = Math.max(0, ...Object.values(crew.stillMax ?? {})) / 4
  const walkShare = (crew.walkingSamples ?? 0) / crew.samples
  rec(`crew (${SECS} s): still lively — somebody walking ≥ 30 % of the time, each moves ≥ 2 body-heights a minute on average`,
    walkShare >= 0.3 && avgDist / (SECS / 60) >= L.crewH * 2,
    `walking ${Math.round(walkShare * 100)} % · average ${Math.round(avgDist / (SECS / 60))} units/min · longest still ${longestStill.toFixed(0)} s · ${Object.entries(crew.dist ?? {}).map(([k, v]) => `${k} ${Math.round(v)}`).join(', ')}`)
  const vis = (crew.visual ?? 0) / crew.samples
  if (crew.vlog?.length) writeFileSync(join(OUT, `overlap_log_${ROOM}.txt`), crew.vlog.join('\n') + '\n')
  rec(`crew (${SECS} s): two silhouettes covering each other (> 40 %) under 10 % of the time, never 5 s in a row`,
    vis < 0.1 && (crew.visualWorst ?? 0) < 20,
    `${Math.round(vis * 100)} % of samples · longest ${((crew.visualWorst ?? 0) / 4).toFixed(1)} s · ${JSON.stringify(crew.visualPairs ?? {})}`)

  // ── carrying: refused over furniture, lands on the floor ──
  const carry = await p.evaluate(async (L) => {
    // One who can be picked up: settled (not walking in or out of the door),
    // fully visible, and inside the frame the visitor sees.
    const frame = document.querySelector('[data-mh-slot]')?.getBoundingClientRect()
    const npc = [...document.querySelectorAll('.npc')].find((e) => {
      const r = e.querySelector('.npc__hit')?.getBoundingClientRect()
      return e.style.opacity === '1' && ['IDLE', 'WORK', 'SIT', 'LOOK', 'INTERACT'].includes(e.dataset.state ?? '')
        && r && (!frame || (r.left > frame.left + 20 && r.right < frame.right - 20))
    })
    if (!npc) return { skipped: 'nobody in view' }
    const hit = npc.querySelector('.npc__hit').getBoundingClientRect()
    const room = document.querySelector('[data-garage-room]').getBoundingClientRect()
    const s = room.width / L.width
    const ev = (type, x, y) => window.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0, bubbles: true }))
    const sx = hit.left + hit.width / 2, sy = hit.top + hit.height / 2
    npc.querySelector('.npc__hit').dispatchEvent(new PointerEvent('pointerdown', { clientX: sx, clientY: sy, pointerId: 1, pointerType: 'mouse', button: 0, bubbles: true }))
    ev('pointermove', sx + 30, sy)
    await new Promise((r) => setTimeout(r, 100))
    // A piece of furniture inside the frame the visitor sees.
    const slot = document.querySelector('[data-mh-slot]')?.getBoundingClientRect() ?? { left: 0, right: innerWidth }
    const bl = L.blocks.find((x) => x.x * s + room.left > slot.left + 20 && (x.x + x.w) * s + room.left < slot.right - 20) ?? L.blocks[0]
    ev('pointermove', room.left + (bl.x + bl.w / 2) * s, room.top + (bl.y + bl.h / 2 - L.crewH * 0.35) * s)
    await new Promise((r) => setTimeout(r, 120))
    const refused = npc.classList.contains('is-bad-drop')
    ev('pointerup', room.left + (bl.x + bl.w / 2) * s, room.top + (bl.y + bl.h / 2 - L.crewH * 0.35) * s)
    await new Promise((r) => setTimeout(r, 900))
    const m = /translate3d\(([-\d.]+)px, ([-\d.]+)px/.exec(npc.style.transform) || []
    const x = +m[1], y = +m[2]
    const inside = L.blocks.some((k) => x > k.x && x < k.x + k.w && y > k.y && y < k.y + k.h)
    return { refused, landed: { x: Math.round(x), y: Math.round(y) }, onFloor: y >= L.floor.top - 2 && y <= L.floor.bottom + 2, inside, over: bl.id }
  }, L)
  if (carry.skipped) rec('carry: refused over furniture, lands on the floor', false, carry.skipped)
  else rec('carry: refused over furniture, lands on the floor', carry.refused && carry.onFloor && !carry.inside, JSON.stringify(carry))
  await ctx.close()
}

// ── phone: the same room, panned; hit areas still big enough ──
{
  const { ctx, p, errs } = await enter({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  const L = await layout(p)
  await p.locator('[data-mh-slot]').screenshot({ path: join(OUT, `room_${ROOM}_debug_phone.png`) })
  const sizes = await p.evaluate((ids) => ids.map((id) => { const r = document.querySelector(`[data-object="${id}"]`)?.getBoundingClientRect(); return { id, w: r?.width ?? 0, h: r?.height ?? 0 } }), L.objects.map((o) => o.id))
  const small = sizes.filter((s) => s.w < 44 || s.h < 44).map((s) => `${s.id} ${Math.round(s.w)}×${Math.round(s.h)}`)
  rec('phone: every hit area is at least 44×44 px', small.length === 0, small.join('; ') || 'all ≥ 44 px')
  const view = await p.evaluate(() => { const slot = document.querySelector('[data-mh-slot]').getBoundingClientRect(); const room = document.querySelector('[data-garage-room]').getBoundingClientRect(); return { share: slot.width / room.width } })
  rec('phone: the room shows a fair share of its width and pans for the rest', view.share >= 0.2 && view.share <= 1, `${Math.round(view.share * 100)} % of the room in view`)
  rec('phone: no script errors', errs.length === 0, errs.slice(0, 2).join(' | '))
  await ctx.close()
}

await b.close()
const failed = results.filter((r) => !r.ok)
console.log(`\nLOCAL room=${ROOM}: ${results.length - failed.length}/${results.length} passed · pictures and layout in ${OUT}`)
writeFileSync(join(OUT, `verify_${ROOM}.json`), JSON.stringify({ where: 'LOCAL', base: BASE, room: ROOM, at: new Date().toISOString(), results }, null, 2))
process.exitCode = failed.length ? 1 : 0
