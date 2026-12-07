import { describe, expect, it } from 'vitest'
import { seededRandom } from '@/scenes/npc'
import {
  BETWEEN, KINDS, PLACES, POINTS, REVEN_FROM, REVEN_GAP, REVEN_WARN, SHOO_BONUS, TIDY_SECONDS, TidyRound, WAVE_BONUS, WRONG_PENALTY,
  multiplier, starsFor, waveFor,
} from '@/games/tidy/round'
import { gameById } from '@/games/registry'

/** 모모의 차고 정리 대작전 (12-07): the rules only. */

/** Put away everything on the floor, right, one by one. */
const clear = (r: TidyRound): void => {
  for (const t of [...r.floor]) r.sort(t.id, r.boxOf(t.kind))
}
/** Let `s` seconds go by in small steps, as the runner does. */
const wait = (r: TidyRound, s: number) => {
  const out = []
  for (let t = 0; t < s; t += 0.05) out.push(r.step(0.05))
  return out
}

describe('모모의 차고 정리 대작전', () => {
  it('deals bigger piles and more boxes wave by wave, every kind with a box at least once', () => {
    expect([1, 2, 3, 4, 5, 6].map((n) => waveFor(n).kinds.length)).toEqual([3, 4, 5, 5, 5, 5])
    expect([1, 2, 3, 4, 5, 6].map((n) => waveFor(n).things)).toEqual([6, 8, 10, 12, 12, 12])
    const r = new TidyRound(seededRandom(3))
    expect(r.wave).toBe(1)
    expect(r.floor).toHaveLength(6)
    for (const k of r.kinds) expect(r.floor.some((t) => t.kind === k), k).toBe(true)
    // One thing to a place, all on the floor.
    expect(new Set(r.floor.map((t) => t.place)).size).toBe(r.floor.length)
    for (const t of r.floor) {
      expect(t.place).toBeGreaterThanOrEqual(0)
      expect(t.place).toBeLessThan(PLACES)
    }
    expect(r.kinds).toEqual(KINDS.slice(0, 3))
  })

  it('scores a thing in its own box, and the combo multiplies it', () => {
    expect([0, 4, 5, 9, 10, 19, 20, 50].map(multiplier)).toEqual([1, 1, 2, 2, 3, 3, 4, 4])
    const r = new TidyRound(seededRandom(5))
    const t = r.floor[0]!
    const ev = r.sort(t.id, r.boxOf(t.kind))
    expect(ev.kind).toBe('right')
    expect(r.score).toBe(POINTS)
    expect(r.combo).toBe(1)
    expect(r.floor).not.toContain(t)
    expect(r.boxes[r.boxOf(t.kind)]).toContain(t)
  })

  it('leaves a thing put in the wrong box on the floor, and ends the combo', () => {
    const r = new TidyRound(seededRandom(9))
    const [a, b] = r.floor
    r.sort(a!.id, r.boxOf(a!.kind))
    const wrongBox = (r.boxOf(b!.kind) + 1) % r.kinds.length
    const ev = r.sort(b!.id, wrongBox)
    expect(ev).toMatchObject({ kind: 'wrong', right: r.boxOf(b!.kind) })
    expect(r.combo).toBe(0)
    expect(r.wrong).toBe(1)
    expect(r.floor).toContain(b)
    expect(r.score).toBe(POINTS)
    expect(WRONG_PENALTY).toBeGreaterThan(0)
  })

  it('ignores a thing that is not on the floor and a box that is not there', () => {
    const r = new TidyRound(seededRandom(2))
    expect(r.sort(9999, 0).kind).toBe('none')
    expect(r.sort(r.floor[0]!.id, 7).kind).toBe('none')
    expect(r.score).toBe(0)
  })

  it('a clear floor is a wave bonus, a pause for MOMO’s dance, then the next pile', () => {
    const r = new TidyRound(seededRandom(4))
    clear(r)
    expect(r.floor).toHaveLength(0)
    expect(r.waves).toBe(1)
    expect(r.between).toBe(BETWEEN)
    // Six right in a row: ×1 for four, ×2 for the fifth and sixth; then the bonus.
    expect(r.score).toBe(POINTS * 4 + POINTS * 2 * 2 + WAVE_BONUS * 1)
    // Nothing can be sorted during the dance.
    expect(r.sort(1, 0).kind).toBe('none')
    const steps = wait(r, BETWEEN + 0.1)
    expect(steps.filter((x) => x.dealt)).toHaveLength(1)
    expect(r.wave).toBe(2)
    expect(r.floor).toHaveLength(waveFor(2).things)
    expect(r.kinds).toHaveLength(4)
  })

  it('REVEN never comes to the first pile', () => {
    const r = new TidyRound(seededRandom(6))
    expect(REVEN_FROM).toBe(2)
    const steps = wait(r, TIDY_SECONDS)
    expect(steps.some((x) => x.reven)).toBe(false)
  })

  it('from the second pile REVEN comes, and unless shooed knocks something put away back onto the floor', () => {
    const r = new TidyRound(seededRandom(8))
    clear(r)
    wait(r, BETWEEN + 0.1)
    expect(r.wave).toBe(2)
    // Put two away, then wait for her.
    for (const t of r.floor.slice(0, 2)) r.sort(t.id, r.boxOf(t.kind))
    const onFloor = r.floor.length
    let arrived = false
    for (let t = 0; t < REVEN_GAP[1] + 1 && !arrived; t += 0.05) arrived = r.step(0.05).reven?.kind === 'arrive'
    expect(arrived).toBe(true)
    expect(r.reven).toBe('here')
    const after = wait(r, REVEN_WARN + 0.2)
    const knock = after.find((x) => x.reven?.kind === 'knock')?.reven
    expect(knock?.kind).toBe('knock')
    expect(r.floor).toHaveLength(onFloor + 1)
    expect(r.combo).toBe(0)
    expect(r.knocked).toBe(1)
    expect(r.reven).toBe('away')
  })

  it('shooing REVEN in time is a bonus, and she knocks nothing', () => {
    const r = new TidyRound(seededRandom(8))
    clear(r)
    wait(r, BETWEEN + 0.1)
    for (const t of r.floor.slice(0, 2)) r.sort(t.id, r.boxOf(t.kind))
    const before = r.score
    expect(r.shoo()).toBe(false) // not here yet
    let arrived = false
    for (let t = 0; t < REVEN_GAP[1] + 1 && !arrived; t += 0.05) arrived = r.step(0.05).reven?.kind === 'arrive'
    expect(arrived).toBe(true)
    expect(r.shoo()).toBe(true)
    expect(r.score).toBe(before + SHOO_BONUS)
    const after = wait(r, REVEN_WARN + 0.2)
    expect(after.some((x) => x.reven?.kind === 'knock')).toBe(false)
    expect(r.knocked).toBe(0)
  })

  it('is the same garage from the same seed', () => {
    const a = new TidyRound(seededRandom(11))
    const b = new TidyRound(seededRandom(11))
    expect(a.floor).toEqual(b.floor)
    clear(a)
    clear(b)
    wait(a, BETWEEN + 0.1)
    wait(b, BETWEEN + 0.1)
    expect(a.floor).toEqual(b.floor)
  })

  it('gives stars so a careful novice gets about one and a good player three (bots, 40 rounds each)', () => {
    const bot = (seed: number, per: number, err: number, shoo: number) => {
      const rnd = seededRandom(seed * 13 + 5)
      const r = new TidyRound(seededRandom(seed))
      let left = TIDY_SECONDS
      let next = per
      while (left > 0) {
        left -= 0.05
        if (r.step(0.05).reven?.kind === 'arrive' && rnd() < shoo) r.shoo()
        next -= 0.05
        if (next <= 0 && r.floor.length && r.between === 0) {
          next = per * (0.7 + rnd() * 0.6)
          const t = r.floor[0]!
          const right = r.boxOf(t.kind)
          if (r.sort(t.id, rnd() < err ? (right + 1) % r.kinds.length : right).kind === 'wrong') left -= WRONG_PENALTY
        }
      }
      return starsFor(r.score)
    }
    const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1]!
    const run = (per: number, err: number, shoo: number) => Array.from({ length: 40 }, (_, s) => bot(s + 1, per, err, shoo))
    expect(median(run(1.6, 0.15, 0.2))).toBe(1)
    expect(median(run(1.1, 0.08, 0.5))).toBe(2)
    expect(median(run(0.8, 0.04, 0.7))).toBe(3)
    expect(starsFor(0)).toBe(0)
  })

  it('the arcade lists it for as long as its rules last', () => {
    expect(gameById('tidy')!.seconds).toBe(TIDY_SECONDS)
    expect(gameById('tidy')!.who).toBe('momo')
    expect(gameById('rhythm')).toBeUndefined()
  })
})
