import { describe, expect, it } from 'vitest'
import { StarfallRound, FIELD, CATCHER, HAZARD_HALF, HEARTS, MAGNET, PACE_END, multiplier as starfallMult, starsFor as starfallStars } from '@/games/starfall/round'
import { BOSS_HP, BugRound, CELLS, HEARTS as HEARTS_B, PACE_END as BUGS_PACE_END, PASS_AT, PASS_BONUS, POINTS as POINTS_B, multiplier as bugMult, starsFor as bugStars } from '@/games/bugs/round'
import { ARCADE_GAMES, GAMES, gameById, isArcadeGame } from '@/games/registry'
import { SECRET_GAMES } from '@/systems/secret'
import { seededRandom } from '@/scenes/npc'

/** EUNGARAGE 2.0 PART 14: the two arcade games, rules only. */
describe('별똥별 받기', () => {
  it('catches what falls on the catcher, and only that; a chain multiplies, a star on the roof resets it', () => {
    const r = new StarfallRound({ random: () => 0.5 })
    r.stars = [
      { id: 1, x: r.x, y: FIELD.floor - CATCHER.reach + 1, vy: 0, wish: false },
      { id: 2, x: r.x + 60, y: FIELD.floor - CATCHER.reach + 1, vy: 0, wish: false },
      { id: 3, x: r.x - 4, y: FIELD.floor - 10, vy: 0, wish: true },
    ]
    const ev = r.step(0.001)
    expect(ev.filter((e) => e.kind === 'catch').map((e) => e.kind === 'catch' && e.points).sort()).toEqual([10, 50])
    expect(r.score).toBe(60)
    expect(r.wishes).toBe(1)
    expect(r.chain).toBe(2)
    expect(r.stars.map((s) => s.id)).toEqual([2])
    expect([0, 4, 5, 9, 10, 20, 99].map(starfallMult)).toEqual([1, 1, 2, 2, 3, 5, 5])
    // Five in a row: the fifth is ×2.
    const c = new StarfallRound({ random: () => 0.99 })
    const got: number[] = []
    for (let i = 0; i < 5; i++) {
      c.stars = [{ id: 10 + i, x: c.x, y: FIELD.floor - 10, vy: 0, wish: false }]
      for (const e of c.step(0.001)) if (e.kind === 'catch') got.push(e.points)
    }
    expect(got).toEqual([10, 10, 10, 10, 20])
    c.stars = [{ id: 99, x: 5, y: FIELD.floor + 3, vy: 400, wish: false }]
    expect(c.step(0.01).find((e) => e.kind === 'miss')).toMatchObject({ chain: 5 })
    expect(c.chain).toBe(0)
  })

  it('a wish-star is a magnet: the stars drift to MOMO for a while', () => {
    const r = new StarfallRound({ random: () => 0.99 })
    r.stars = [{ id: 1, x: r.x, y: FIELD.floor - 10, vy: 0, wish: true }, { id: 2, x: r.x + 80, y: 40, vy: 0, wish: false }]
    r.step(0.001)
    expect(r.magnet).toBeCloseTo(MAGNET, 2)
    for (let i = 0; i < 30; i++) r.step(1 / 30)
    const far = r.stars.find((s) => s.id === 2)!
    expect(Math.abs(far.x - r.x)).toBeLessThan(5)
    for (let i = 0; i < 30 * MAGNET; i++) r.step(1 / 30)
    expect(r.magnet).toBe(0)
  })

  it('clouds and bolts cost a heart, then a moment of safety; three and it is over', () => {
    const r = new StarfallRound({ random: () => 0.99 })
    const drop = (kind: 'cloud' | 'bolt') => {
      r.hazards = [{ id: 1, kind, x: r.x + 4, y: FIELD.floor - 10, vy: 0 }]
      return r.step(0.001)
    }
    expect(drop('cloud')).toEqual([{ kind: 'hit', x: r.x + 4, y: FIELD.floor - 10, what: 'cloud', hearts: HEARTS - 1 }])
    expect(r.safe).toBeGreaterThan(0)
    expect(drop('bolt')).toEqual([]) // still blinking
    r.hazards = []
    for (let i = 0; i < 40; i++) r.step(1 / 30)
    expect(drop('bolt').map((e) => e.kind)).toEqual(['hit'])
    for (let i = 0; i < 40; i++) r.step(1 / 30)
    // Just out of reach of a bolt: no hit.
    r.hazards = [{ id: 2, kind: 'bolt', x: r.x + CATCHER.halfWidth + HAZARD_HALF.bolt, y: FIELD.floor - 10, vy: 0 }]
    expect(r.step(0.001)).toEqual([])
    expect(drop('cloud').map((e) => e.kind)).toEqual(['hit', 'over'])
    expect(r.over).toBe(true)
    expect(r.step(1)).toEqual([])
  })

  it('walks with the keys and with a pointer, and never off the roof', () => {
    const r = new StarfallRound({ random: () => 0.99 })
    r.control('left', true)
    for (let i = 0; i < 200; i++) r.step(0.02)
    expect(r.x).toBe(CATCHER.halfWidth)
    r.control('left', false)
    r.aim(200)
    for (let i = 0; i < 200; i++) r.step(0.02)
    expect(Math.abs(r.x - 200)).toBeLessThan(3)
    r.aim(10_000)
    for (let i = 0; i < 200; i++) r.step(0.02)
    expect(r.x).toBeGreaterThan(FIELD.w - CATCHER.halfWidth - 2)
    expect(r.x).toBeLessThanOrEqual(FIELD.w - CATCHER.halfWidth)
  })

  it('is the same round for the same seed, ramps hard, and a minute holds plenty of stars and hazards', () => {
    const play = (): [number, number, number, number] => {
      const r = new StarfallRound({ random: seededRandom(42) })
      let early = 0
      let late = 0
      const seen = new Set<number>()
      for (let i = 0; i < 60 * 30; i++) {
        r.step(1 / 30)
        r.hearts = HEARTS // a bot that never moves: keep it going to see the whole minute
        r.over = false
        for (const h of r.hazards) if (!seen.has(h.id)) { seen.add(h.id); if (r.time < 20) early++; else if (r.time > 40) late++ }
      }
      expect(r.pace).toBeCloseTo(PACE_END, 5)
      return [r.caught + r.missed + r.stars.length, seen.size, early, late]
    }
    const a = play()
    expect(a).toEqual(play())
    expect(a[0]).toBeGreaterThan(100)
    expect(a[1]).toBeGreaterThan(25)
    expect(a[3]).toBeGreaterThan(a[2] * 2)
  })

  it('gives stars for a good score', () => {
    expect([0, 299, 300, 1400, 3000].map(starfallStars)).toEqual([0, 0, 1, 2, 3])
  })
})

describe('김로드의 버그 잡기', () => {
  const pop = (cell: number, kind: 'bug' | 'runner' | 'boss' | 'code' | 'build', left = 9) =>
    ({ id: cell + 100, cell, kind, left, ...(kind === 'boss' ? { hp: BOSS_HP } : {}) })

  it('a bug is points and a streak; code and the build badge cost a heart and break it', () => {
    const r = new BugRound({ random: () => 0.1 })
    r.pops = [pop(0, 'bug'), pop(1, 'runner'), pop(2, 'code'), pop(3, 'build')]
    expect(r.hit(0)).toEqual([expect.objectContaining({ kind: 'squash', what: 'bug', points: POINTS_B.bug, streak: 1 })])
    expect(r.hit(1)).toEqual([expect.objectContaining({ kind: 'squash', what: 'runner', points: POINTS_B.runner, streak: 2 })])
    expect(r.hit(2)).toEqual([{ kind: 'oops', cell: 2, what: 'code', hearts: HEARTS_B - 1 }])
    expect(r.streak).toBe(0)
    expect(r.hit(3)).toEqual([{ kind: 'oops', cell: 3, what: 'build', hearts: HEARTS_B - 2 }])
    expect(r.score).toBe(POINTS_B.bug + POINTS_B.runner) // a slip costs a heart, not points
    expect(r.hit(5)).toEqual([{ kind: 'empty', cell: 5 }])
    r.pops = [pop(4, 'code')]
    expect(r.hit(4).map((e) => e.kind)).toEqual(['oops', 'crash'])
    expect(r.over).toBe(true)
    expect(r.step(1)).toEqual([])
  })

  it('a boss takes three taps, and costs a heart if it gets away', () => {
    const r = new BugRound({ random: () => 0.5 })
    r.pops = [pop(4, 'boss', 0.1)]
    expect(r.hit(4)).toEqual([{ kind: 'hit', cell: 4, hp: 2 }])
    expect(r.pops[0]!.left).toBeGreaterThanOrEqual(0.45) // a tap holds it a moment
    expect(r.hit(4)).toEqual([{ kind: 'hit', cell: 4, hp: 1 }])
    expect(r.hit(4)).toEqual([expect.objectContaining({ kind: 'squash', what: 'boss', points: POINTS_B.boss })])
    expect(r.bosses).toBe(1)
    r.pops = [pop(2, 'boss', 0.01)]
    const ev = r.step(0.02).find((e) => e.kind === 'escape')
    expect(ev).toMatchObject({ what: 'boss', cost: true, hearts: HEARTS_B - 1 })
    // An ordinary bug that gets away costs the streak, not a heart.
    r.streak = 5
    r.pops = [pop(3, 'bug', 0.01)]
    expect(r.step(0.02).find((e) => e.kind === 'escape')).toMatchObject({ what: 'bug', cost: false, hearts: HEARTS_B - 1 })
    expect(r.streak).toBe(0)
  })

  it('a runner hops to another free screen once, then gets away', () => {
    const r = new BugRound({ random: () => 0.5 })
    r.pops = [pop(0, 'runner', 0.01)]
    const hop = r.step(0.02).find((e) => e.kind === 'hop')
    expect(hop).toMatchObject({ kind: 'hop', from: 0 })
    const runner = r.pops.find((p) => p.kind === 'runner')!
    expect(runner.cell).not.toBe(0)
    expect(runner.hopped).toBe(true)
    runner.left = 0.01
    const gone = r.step(0.02)
    expect(gone.find((e) => e.kind === 'escape')).toMatchObject({ what: 'runner', cost: false })
    expect(r.pops.some((p) => p.id === runner.id)).toBe(false)
  })

  it('eight clean in a row is BUILD PASSED: a bonus, every bug on screen squashed, and a bigger multiplier', () => {
    const r = new BugRound({ random: () => 0.5 })
    r.pops = [...Array.from({ length: 7 }, (_, i) => pop(i, 'bug')), pop(7, 'code')]
    for (let i = 0; i < PASS_AT - 1; i++) r.hit(i)
    expect(r.streak).toBe(PASS_AT - 1)
    r.step(1) // let the screens cool
    r.pops = [pop(0, 'bug'), pop(1, 'runner'), pop(2, 'boss'), pop(7, 'code')]
    const ev = r.hit(0)
    expect(ev.map((e) => e.kind)).toEqual(['squash', 'pass'])
    const pass = ev[1]!
    expect(pass).toMatchObject({ kind: 'pass', bonus: PASS_BONUS, cells: [1, 2] })
    expect(r.passes).toBe(1)
    expect(r.pops.map((p) => p.kind)).toEqual(['code']) // the decoys stay
    expect(r.streak).toBe(PASS_AT + 2)
    expect([0, 7, 8, 15, 16, 40].map(bugMult)).toEqual([1, 1, 2, 2, 3, 3])
  })

  it('pops things on free screens only, lets bugs get away, brings runners and bosses, and ramps hard', () => {
    const r = new BugRound({ random: seededRandom(7), seconds: 45 })
    let escaped = 0
    const kinds = new Set<string>()
    let early = 0
    let late = 0
    const seen = new Set<number>()
    for (let i = 0; i < 45 * 30; i++) {
      for (const e of r.step(1 / 30)) if (e.kind === 'escape') escaped++
      r.hearts = HEARTS_B // a bot that never presses: keep it going to see the whole round
      r.over = false
      for (const p of r.pops) {
        kinds.add(p.kind)
        if (!seen.has(p.id)) { seen.add(p.id); if (r.time < 10) early++; else if (r.time > 35) late++ }
      }
      const cells = r.pops.map((p) => p.cell)
      expect(new Set(cells).size).toBe(cells.length)
      expect(cells.every((c) => c >= 0 && c < CELLS)).toBe(true)
    }
    expect(escaped).toBeGreaterThan(20)
    expect([...kinds].sort()).toEqual(['boss', 'bug', 'build', 'code', 'runner'])
    expect(late).toBeGreaterThan(early * 1.7)
    expect(r.pace).toBeCloseTo(BUGS_PACE_END, 5)
  })

  it('gives stars for a good score', () => {
    expect([0, 149, 150, 800, 2400].map(bugStars)).toEqual([0, 0, 1, 2, 3])
  })
})

describe('the arcade', () => {
  it('has every arcade game by id, outside the playground and outside the secret door', () => {
    expect(ARCADE_GAMES.map((g) => g.id)).toEqual(['starfall', 'bugs', 'ideas', 'memory', 'treat', 'story', 'rhythm'])
    for (const g of ARCADE_GAMES) {
      expect(gameById(g.id)).toBe(g)
      expect(isArcadeGame(g.id)).toBe(true)
      expect(GAMES).not.toContain(g)
      expect(SECRET_GAMES).not.toContain(g.id)
      expect(g.controls.length).toBeGreaterThan(0)
      expect(g.hint.length).toBeGreaterThan(10)
      // EUNGARAGE 2.0: every arcade game has its crew member on the start
      // screen and the cartridge look.
      expect(g.who, g.id).toMatch(/^(momo|nunu|ruki|poko|yomi|reven)$/)
      expect(g.skin, g.id).toBe('v2')
    }
    for (const g of GAMES) expect(isArcadeGame(g.id), g.id).toBe(false)
    // The listing's lengths are the rules' own (the listing does not import
    // the rules, so the garage's chunk stays small).
    expect(gameById('starfall')!.seconds).toBe(60)
    expect(gameById('bugs')!.seconds).toBe(45)
    expect(Object.keys(gameById('bugs')!.controlKeys ?? {})).toHaveLength(CELLS)
  })

  it('names whose game each one is, for every game the room can open', () => {
    for (const g of [...ARCADE_GAMES, ...GAMES]) expect(g.who, g.id).toBeTruthy()
  })
})

describe('the ARCADE page list', () => {
  it('describes exactly the games there are, as they describe themselves', async () => {
    const { ARCADE } = await import('@/data/arcade')
    const all = [...ARCADE_GAMES, ...GAMES]
    expect(ARCADE.map((a) => a.id).sort()).toEqual(all.map((g) => g.id).sort())
    for (const a of ARCADE) {
      const g = gameById(a.id)!
      expect(a.title, a.id).toBe(g.title)
      expect(a.hint, a.id).toBe(g.hint)
      expect(a.seconds, a.id).toBe(g.seconds)
      expect(a.secret, a.id).toBe(SECRET_GAMES.includes(a.id))
      expect(a.where, a.id).toBe(ARCADE_GAMES.includes(g) ? 'arcade' : 'playground')
      expect(a.who, a.id).toBe(g.who)
      expect(a.tag.length, a.id).toBeGreaterThan(0)
    }
  })
})
