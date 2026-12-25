import { describe, expect, it } from 'vitest'
import { navFor, type NavGraph } from '@/data/navigation'
import { ROOM_V2 } from '@/data/roomArt'
import { CHARACTERS } from '@/data/characters'
import { routinesFor } from '@/data/routines'
import { asideDestination, canStandAt, detour, feasible, insideObstacle, resolveStep, type PlanContext } from '@/systems/routine'
import { seededRandom } from '@/scenes/npc'
import { Crowd } from '@/systems/crowd'

/**
 * 12-25 audit: NUNU stepped into the radio when it made way for somebody. The
 * fix is in the step aside; this walks every one of the crew over every floor
 * the site has — the first edition's wide and tall rooms and the 2.0 room —
 * and holds every place feet can be sent to the same rule: on the boards,
 * outside every box, in front of every piece of furniture.
 */
const FLOORS: readonly (readonly [string, NavGraph])[] = [
  ['first edition, wide', navFor(false)],
  ['first edition, tall', navFor(true)],
  ['2.0 room', ROOM_V2.nav],
]
const depth = new Crowd({ random: seededRandom(1) }).passDepth

describe('every place feet are sent to is a place to stand', () => {
  for (const [where, graph] of FLOORS) {
    it(`${where}: every place to walk to`, () => {
      for (const p of graph.points) expect(canStandAt(graph, p.x, p.y), `${p.id} (${p.x}, ${p.y})`).toBe(true)
      // a seat may be on the furniture, never in a box and never off the plate
      for (const s of graph.sits) {
        expect(insideObstacle(graph.obstacles, s.x, s.y), s.id).toBeNull()
        expect(s.y, s.id).toBeLessThanOrEqual(graph.floor.bottom)
      }
    })

    it(`${where}: every step of every job of every one of the crew`, () => {
      const rng = seededRandom(20261225)
      const ctx: PlanContext = { free: () => true, avoid: null, origin: null, crewAt: () => ({ x: graph.points[0]!.x, y: graph.points[0]!.y }) }
      let steps = 0
      for (const c of CHARACTERS) {
        for (const r of routinesFor(c.id)) {
          if (!feasible(graph, r)) continue
          for (const step of r.steps) {
            const a = resolveStep(graph, step, ctx, rng)
            if (a?.kind === 'go') {
              steps++
              expect(canStandAt(graph, a.point.x, a.point.y), `${c.id} · ${r.id} → ${a.point.id} (${a.point.x}, ${a.point.y})`).toBe(true)
            } else if (a?.kind === 'sit') {
              steps++
              expect(insideObstacle(graph.obstacles, a.seat.x, a.seat.y), `${c.id} · ${r.id} → ${a.seat.id}`).toBeNull()
            }
          }
        }
      }
      expect(steps, 'the audit walked something').toBeGreaterThan(20)
    })

    it(`${where}: making way, anywhere on the floor, for somebody anywhere`, () => {
      const xs = graph.points.map((p) => p.x)
      const x0 = Math.min(...xs) - 60
      const x1 = Math.max(...xs) + 60
      const wrong: string[] = []
      let tried = 0
      let moved = 0
      for (let x = x0; x <= x1; x += 9) {
        for (let y = graph.floor.top; y <= graph.floor.bottom; y += 7) {
          if (!canStandAt(graph, x, y)) continue
          for (let walkerY = graph.floor.top; walkerY <= graph.floor.bottom; walkerY += 19) {
            for (const d of [depth, 60, 96]) {
              tried++
              const to = asideDestination(graph, { x, y }, walkerY, d, () => true)
              if (!to) continue
              moved++
              // x does not change, so the whole step must be over floor that can be stood on
              let ok = to.x === x && canStandAt(graph, to.x, to.y)
              for (let yy = Math.min(y, to.y); ok && yy <= Math.max(y, to.y); yy += 3) ok = canStandAt(graph, x, yy)
              if (!ok && wrong.length < 5) wrong.push(`from (${x}, ${y}) for a walker at y ${walkerY}, depth ${d}: (${to.x}, ${to.y})`)
            }
          }
        }
      }
      expect(wrong).toEqual([])
      expect(tried).toBeGreaterThan(5000)
      expect(moved, 'somebody can still make way').toBeGreaterThan(tried * 0.1)
    })

    it(`${where}: every walk between two places keeps out of every box`, () => {
      const places = [...graph.points, ...graph.sits]
      const wrong: string[] = []
      for (const a of places) {
        for (const b of places) {
          if (a === b) continue
          const back = Math.min(a.y, b.y, graph.floor.top) - 0.5
          let p = { x: a.x, y: a.y }
          let bad = ''
          for (let i = 0; i < 6000 && Math.hypot(b.x - p.x, b.y - p.y) > 4; i++) {
            const aim = detour(graph.obstacles, p, b)
            const d = Math.hypot(aim.x - p.x, aim.y - p.y) || 1
            const k = Math.min(1, 2.5 / d)
            p = { x: p.x + (aim.x - p.x) * k, y: p.y + (aim.y - p.y) * k }
            if (bad) continue
            const box = insideObstacle(graph.obstacles, p.x, p.y)
            if (box) bad = `through the ${box.id}`
            else if (p.y < back) bad = 'off the back of the boards'
            else if (p.y > graph.floor.bottom + 0.5) bad = 'off the front of the boards'
            if (bad) bad += ` at (${Math.round(p.x)}, ${Math.round(p.y)})`
          }
          if (!bad && Math.hypot(b.x - p.x, b.y - p.y) > 4) bad = 'never arrives'
          if (bad && wrong.length < 8) wrong.push(`${a.id} → ${b.id}: ${bad}`)
        }
      }
      expect(wrong).toEqual([])
    })
  }
})
