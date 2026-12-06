import { describe, expect, it } from 'vitest'
import { walkPatience } from '@/systems/routine'

/**
 * The stuck check on a walk (src/scenes/npc.ts gives up after STUCK_MS).
 * Measured in a real room, 12-06: a walker caught behind somebody standing on
 * its line crept about 3 units a second, legs going, and the old "nearer by
 * six units" reset the clock every few seconds — 56 s of walking on the spot.
 */
const STUCK_MS = 3800
const PACE = 76 // graph.speed at profile pace 1 (src/data/navigation.ts)

/** Walk for `ms` at `rate` units a second toward something `from` away; when does it give up? */
function giveUpAfter(rate: number, ms: number, from = 400, dt = 16): number | null {
  let s = { stuck: 0, nearest: Infinity }
  let distance = from
  for (let t = 0; t < ms; t += dt) {
    s = walkPatience(s, distance, dt, PACE)
    if (s.stuck > STUCK_MS) return t
    distance = Math.max(0, distance - (rate * dt) / 1000)
  }
  return null
}

describe('patience on a walk', () => {
  it('never runs out while it is walking, even slowed to a shuffle beside somebody', () => {
    expect(giveUpAfter(PACE, 5000)).toBeNull()
    expect(giveUpAfter(PACE * 0.45, 8000)).toBeNull()
  })

  it('gives up on a crawl behind somebody standing in the way, as it would standing still', () => {
    const still = giveUpAfter(0, 60_000)!
    const crawl = giveUpAfter(3, 60_000)!
    expect(still).toBeGreaterThan(STUCK_MS - 50)
    // The crawl measured in the room: a few units a second is not getting anywhere.
    expect(crawl, 'crept on for too long').toBeLessThan(5000)
  })

  it('creeping in jumps — a few units every few seconds — does not reset the clock', () => {
    // What the room actually did: a step of 10 units each time the one in front shuffled off.
    let s = { stuck: 0, nearest: Infinity }
    let distance = 300
    let gaveUp: number | null = null
    for (let t = 0; t < 60_000 && gaveUp === null; t += 16) {
      if (t > 0 && t % 3200 < 16) distance -= 10
      s = walkPatience(s, distance, 16, PACE)
      if (s.stuck > STUCK_MS) gaveUp = t
    }
    expect(gaveUp, 'never gave up').not.toBeNull()
    expect(gaveUp!).toBeLessThan(6000)
  })

  it('a moment going round something banks no debt it cannot pay back', () => {
    // Two seconds with no ground gained (round the radio), then walking on.
    let s = { stuck: 0, nearest: Infinity }
    let distance = 500
    for (let t = 0; t < 2000; t += 16) s = walkPatience(s, distance, 16, PACE)
    for (let t = 0; t < 4000; t += 16) {
      distance -= (PACE * 16) / 1000
      s = walkPatience(s, distance, 16, PACE)
      expect(s.stuck).toBeLessThan(STUCK_MS)
    }
    expect(s.stuck).toBeLessThan(100)
  })
})
