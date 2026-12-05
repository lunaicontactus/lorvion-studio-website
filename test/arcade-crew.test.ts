import { describe, expect, it } from 'vitest'
import { seededRandom } from '@/scenes/npc'
import { COMBO_WINDOW, FEVER_AT, FEVER_MULT, FEVER_SECONDS, IdeaRound, MISS_EVERY, PACE_END, POINTS, SLOTS, SPARKS, multiplier, starsFor as ideaStars } from '@/games/ideas/round'
import { BETWEEN, MAX_PAIRS, MemoryRound, PAIR_POINTS, PEEK, STARS as MEMORY_STARS, SWAP_TIME, WRONG_MS, cardsFor, colsFor, deal, multiplier as memoryMult, peekFor, stageBonus, starsFor as memoryStars, type MemoryEvent } from '@/games/memory/round'
import { ANGLE, BETWEEN as TREAT_BETWEEN, COLD_RUN, FAST, HEARTS, QUICK, TreatRound, clueFor, dirTo, distance, levelFor, pointsFor as treatPoints, reach, speedFor, starsFor as treatStars, streakMult, warmthOf } from '@/games/treat/round'
import { BETWEEN as STORY_BETWEEN, FEVER_STREAK, HEARTS as STORY_HEARTS, PANEL_POINTS, PERFECT_BONUS, SECOND_POINTS, StoryRound, TAP_POINTS, TWIST, TWIST_FROM, TWIST_MS, WRONG_MS as STORY_WRONG_MS, limitFor, multiplier as storyMult, panelsFor, scramble, starsFor as storyStars } from '@/games/story/round'
import { STORIES, TWISTS, type Panel, type Story } from '@/games/story/stories'
import { DROP, LANES, LEAD, LEAD_DROP, LIFE, POINTS as POINTS_R, RhythmRound, SONG, WINDOW, beats, chart, inDrop, maxScore, multiplier as rhythmMult, starsFor as rhythmStars, type Note } from '@/games/rhythm/round'
import { shuffled } from '@/games/v2/rand'
import { IDEAS_SECONDS } from '@/games/ideas/round'
import { MEMORY_SECONDS } from '@/games/memory/round'
import { TREAT_SECONDS } from '@/games/treat/round'
import { STORY_SECONDS } from '@/games/story/round'
import { RHYTHM_SECONDS } from '@/games/rhythm/round'
import { gameById } from '@/games/registry'

/** EUNGARAGE 2.0: the crew's five arcade games, rules only. */

describe('모모의 아이디어 모으기', () => {
  const at = (slot: number, kind: 'bulb' | 'star' | 'big' | 'cloud', left = 99) => ({ id: slot + 100, slot, kind, jx: 0.5, jy: 0.5, left, life: left })

  it('scores ideas by kind, and the combo multiplies them', () => {
    const r = new IdeaRound({ random: () => 0.5 })
    r.ideas = Array.from({ length: SLOTS }, (_, i) => at(i, 'bulb', 9))
    const got = []
    for (let i = 0; i < 6; i++) {
      r.step(0.1)
      const ev = r.hit(i)
      expect(ev.kind).toBe('catch')
      if (ev.kind === 'catch') got.push(ev.points)
    }
    // 10, 10, 10, 10, then ×2 from the fifth in a row.
    expect(got).toEqual([10, 10, 10, 10, 20, 20])
    expect(r.combo).toBe(6)
    expect([1, 4, 5, 9, 12, 30].map(multiplier)).toEqual([1, 1, 2, 2, 2, 2])
  })

  it('a long gap ends the combo; the sleepy cloud ends it and drains a spark', () => {
    const r = new IdeaRound({ random: () => 0.99 })
    r.ideas = [at(0, 'star'), at(1, 'big'), at(2, 'cloud')]
    expect(r.hit(0)).toMatchObject({ kind: 'catch', points: POINTS.star, combo: 1 })
    r.step(COMBO_WINDOW + 0.1)
    expect(r.liveCombo).toBe(0)
    expect(r.hit(1)).toMatchObject({ kind: 'catch', points: POINTS.big, combo: 1 })
    expect(r.hit(2)).toEqual({ kind: 'cloud', slot: 2, sparks: SPARKS - 1 })
    expect(r.combo).toBe(0)
    expect(r.score).toBe(POINTS.star + POINTS.big)
    const free = Array.from({ length: SLOTS }, (_, i) => i).find((i) => !r.ideas.some((q) => q.slot === i))!
    expect(r.hit(free)).toEqual({ kind: 'empty', slot: free })
  })

  it('a faded golden idea costs a spark, an ordinary one only every MISS_EVERY-th; no sparks and it is over', () => {
    const r = new IdeaRound({ random: () => 0.5 })
    const fade = (kind: 'bulb' | 'big') => {
      r.ideas = [at(4, kind, 0.01)]
      return r.step(0.02).find((e) => e.kind === 'fade')
    }
    expect(fade('big')).toMatchObject({ kind: 'fade', what: 'big', cost: true })
    expect(r.sparks).toBe(SPARKS - 1)
    for (let i = 1; i < MISS_EVERY; i++) expect(fade('bulb')).toMatchObject({ cost: false })
    expect(fade('bulb')).toMatchObject({ cost: true })
    expect(r.sparks).toBe(SPARKS - 2)
    expect(r.over).toBe(false)
    // spend down to the last spark, then one more golden miss empties the battery
    while (r.sparks > 1) { fade('big') }
    r.ideas = [at(4, 'big', 0.01)]
    const ev = r.step(0.02)
    expect(ev.map((e) => e.kind)).toContain('flat')
    expect(r.sparks).toBe(0)
    expect(r.over).toBe(true)
    // Over is over: nothing more comes or counts.
    expect(r.step(1)).toEqual([])
    expect(r.hit(0)).toEqual({ kind: 'empty', slot: 0 })
  })

  it('twelve in a row is FEVER: ×3, no clouds, a spark back, bulbs everywhere, for five seconds', () => {
    const r = new IdeaRound({ random: () => 0.3 })
    r.sparks = 2
    r.ideas = [...Array.from({ length: 8 }, (_, i) => at(i, 'bulb')), at(8, 'cloud')]
    let last
    for (let i = 0; i < FEVER_AT; i++) {
      if (!r.ideas.some((q) => q.slot === i % 8 && q.kind === 'bulb')) r.ideas.push(at(i % 8, 'bulb'))
      last = r.hit(i % 8)
    }
    expect(last).toMatchObject({ kind: 'catch', feverStart: true, fever: false, mult: 2 })
    expect(r.inFever).toBe(true)
    expect(r.sparks).toBe(3)
    expect(r.ideas.some((q) => q.kind === 'cloud')).toBe(false)
    r.ideas = []
    const spawned = r.step(1).filter((e) => e.kind === 'spawn')
    expect(spawned.length).toBeGreaterThanOrEqual(6)
    expect(spawned.every((e) => e.kind === 'spawn' && e.what !== 'cloud' && e.what !== 'big')).toBe(true)
    const slot = r.ideas[0]!.slot
    expect(r.hit(slot)).toMatchObject({ kind: 'catch', fever: true, mult: FEVER_MULT })
    // A fever bulb that fades costs nothing.
    for (const q of r.ideas) q.left = 0.001
    expect(r.step(0.01).filter((e) => e.kind === 'fade').every((e) => e.kind === 'fade' && !e.cost)).toBe(true)
    expect(r.sparks).toBe(3)
    const ends = []
    for (let i = 0; i < 60 * FEVER_SECONDS; i++) ends.push(...r.step(1 / 60).filter((e) => e.kind === 'feverEnd'))
    expect(ends).toHaveLength(1)
    expect(r.inFever).toBe(false)
  })

  it('never puts two ideas in one place, lets ideas fade, ramps hard, and is the same for the same seed', () => {
    const play = (): number => {
      const r = new IdeaRound({ random: seededRandom(11), seconds: 45 })
      let faded = 0
      let early = 0
      let late = 0
      for (let i = 0; i < 45 * 30; i++) {
        for (const e of r.step(1 / 30)) {
          if (e.kind === 'fade') faded++
          if (e.kind === 'spawn') { if (r.time < 10) early++; else if (r.time > 35) late++ }
        }
        const slots = r.ideas.map((q) => q.slot)
        expect(new Set(slots).size).toBe(slots.length)
        expect(slots.every((s) => s >= 0 && s < SLOTS)).toBe(true)
        if (r.over) r.sparks = SPARKS // a bot that never presses: keep it going to see the whole curve
        r.over = false
      }
      expect(r.pace).toBeCloseTo(PACE_END, 5)
      expect(late).toBeGreaterThan(early * 1.7)
      return faded
    }
    const a = play()
    expect(a).toBeGreaterThan(60)
    expect(play()).toBe(a)
  })

  it('a quick player reaches every star, a player who never presses runs flat', () => {
    const r = new IdeaRound({ random: seededRandom(3), seconds: 45 })
    for (let i = 0; i < 45 * 30 && !r.over; i++) {
      r.step(1 / 30)
      // Catch whatever is up as soon as it is up, never the cloud.
      for (const q of [...r.ideas]) if (q.kind !== 'cloud') r.hit(q.slot)
    }
    expect(r.over).toBe(false)
    expect(r.fevers).toBeGreaterThan(2)
    expect(ideaStars(r.score)).toBe(3)
    const idle = new IdeaRound({ random: seededRandom(3), seconds: 45 })
    let t = 0
    for (; t < 45 && !idle.over; t += 1 / 30) idle.step(1 / 30)
    expect(idle.over).toBe(true)
    expect(t).toBeLessThan(20)
    expect([0, 349, 350, 1400, 4000].map(ideaStars)).toEqual([0, 0, 1, 2, 3])
  })
})

describe('루키의 짝 맞추기', () => {
  const POOL = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l']
  const where = (r: MemoryRound, face: string): number[] => r.cards.flatMap((c, i) => (c.face === face ? [i] : []))
  /** Every pair of the table at once, the right way. */
  const clearTable = (r: MemoryRound): void => {
    for (const f of new Set(r.cards.map((c) => c.face))) {
      const [p, q] = where(r, f)
      r.flip(p!)
      r.flip(q!)
    }
  }
  /** Through the peek, to the cards face down. */
  const toPlay = (r: MemoryRound): void => {
    expect(r.phase).toBe('peek')
    expect(r.step(peekFor(r.stage) + 0.01)).toEqual([{ kind: 'peekEnd' }])
  }

  it('deals 12, then 16, then 20 cards — each face exactly twice — each stage opening face up for a shorter peek', () => {
    expect([1, 2, 3, 4, 9].map(cardsFor)).toEqual([12, 16, 20, 20, 20])
    expect([1, 2, 3].map(colsFor)).toEqual([4, 4, 5])
    expect([1, 2, 3, 4].map(peekFor)).toEqual([1.2, 1.0, 0.85, 0.7])
    const cards = deal(POOL, seededRandom(5), 10)
    const count = new Map<string, number>()
    for (const c of cards) count.set(c.face, (count.get(c.face) ?? 0) + 1)
    expect([...count.values()].every((n) => n === 2)).toBe(true)
    expect(count.size).toBe(MAX_PAIRS)
    const r = new MemoryRound(POOL, seededRandom(5))
    expect(r.cards).toHaveLength(12)
    expect(r.cards.every((c) => c.state === 'up')).toBe(true)
    // No turning during the peek.
    expect(r.flip(0)).toEqual([{ kind: 'ignored', card: 0 }])
    toPlay(r)
    expect(r.cards.every((c) => c.state === 'down')).toBe(true)
    clearTable(r)
    expect(r.phase).toBe('clear')
    expect(r.step(BETWEEN + 0.01)).toEqual([{ kind: 'deal', stage: 2 }])
    expect(r.cards).toHaveLength(16)
    toPlay(r)
    clearTable(r)
    r.step(BETWEEN + 0.01)
    expect(r.cards).toHaveLength(20)
    expect(r.stage).toBe(3)
    expect(() => new MemoryRound(['a', 'a', 'b'])).toThrow()
  })

  it('pairs in a row multiply (×2 from the second, ×3 from the fourth); a wrong pair breaks it and turns back', () => {
    expect([0, 1, 2, 3, 4, 9].map(memoryMult)).toEqual([1, 1, 2, 2, 3, 3])
    const r = new MemoryRound(POOL, seededRandom(9))
    toPlay(r)
    const faces = [...new Set(r.cards.map((c) => c.face))]
    const got: number[] = []
    for (const f of faces.slice(0, 4)) {
      const [p, q] = where(r, f)
      r.flip(p!)
      const ev = r.flip(q!).at(-1)
      if (ev?.kind === 'pair') got.push(ev.points)
    }
    expect(got).toEqual([PAIR_POINTS, PAIR_POINTS * 2, PAIR_POINTS * 2, PAIR_POINTS * 3])
    const downs = r.cards.flatMap((c, i) => (c.state === 'down' ? [i] : []))
    const x = downs[0]!
    const y = downs.find((i) => r.cards[i]!.face !== r.cards[x]!.face)!
    r.flip(x)
    expect(r.flip(y).at(-1)).toEqual({ kind: 'miss', cards: [x, y], swapNext: false })
    expect(r.streak).toBe(0)
    expect(r.cards[x]!.state).toBe('up')
    expect(r.step(PEEK / 2)).toEqual([])
    expect(r.step(PEEK)).toEqual([{ kind: 'hide', cards: [x, y] }])
    expect(r.cards[x]!.state).toBe('down')
    // Touching a card while a wrong pair shows puts the pair down first.
    r.flip(x)
    r.flip(y)
    const z = r.cards.findIndex((c, i) => i !== x && i !== y && c.state === 'down')
    expect(r.flip(z).map((e) => e.kind)).toEqual(['hide', 'flip'])
    expect(r.flip(z)).toEqual([{ kind: 'ignored', card: z }])
    expect(r.misses).toBe(2)
  })

  it('a cleared stage adds its bonus (more for a quick one) and the stage clear goes into the score', () => {
    expect(stageBonus(1, 0, 6)).toBe(150 + 15 * 10)
    expect(stageBonus(2, 99, 8)).toBe(300)
    const r = new MemoryRound(POOL, seededRandom(4))
    toPlay(r)
    r.step(5)
    const faces = [...new Set(r.cards.map((c) => c.face))]
    let last: MemoryEvent[] = []
    for (const f of faces) {
      const [p, q] = where(r, f)
      r.flip(p!)
      last = r.flip(q!)
    }
    expect(last.at(-1)).toEqual({ kind: 'stage', stage: 1, bonus: stageBonus(1, 5, 6) })
    expect(r.cleared).toBe(1)
    expect(r.flip(0)).toEqual([{ kind: 'ignored', card: 0 }])
  })

  it('from stage 2, every second wrong pair makes RUKI swap one of the two just seen with another face-down card', () => {
    const r = new MemoryRound(POOL, seededRandom(11))
    toPlay(r)
    clearTable(r)
    r.step(BETWEEN + 0.01)
    toPlay(r)
    const wrongPair = (): [number, number] => {
      const downs = r.cards.flatMap((c, i) => (c.state === 'down' ? [i] : []))
      const x = downs[0]!
      return [x, downs.find((i) => r.cards[i]!.face !== r.cards[x]!.face)!]
    }
    const [a, b] = wrongPair()
    r.flip(a)
    expect(r.flip(b).at(-1)).toMatchObject({ kind: 'miss', swapNext: false })
    r.step(PEEK + 0.01)
    const [c, d] = wrongPair()
    r.flip(c)
    expect(r.flip(d).at(-1)).toMatchObject({ kind: 'miss', swapNext: true })
    // The pair stays up its full moment: the reshuffle is not skipped by a quick touch.
    const other = r.cards.findIndex((x, i) => x.state === 'down' && i !== c && i !== d)
    expect(r.flip(other)).toEqual([{ kind: 'ignored', card: other }])
    const before = r.cards.map((x) => x.face)
    const ev = r.step(PEEK + 0.01)
    expect(ev[0]).toEqual({ kind: 'hide', cards: [c, d] })
    const swap = ev[1]
    expect(swap?.kind).toBe('swap')
    if (swap?.kind !== 'swap') return
    const [s1, s2] = swap.cards
    expect([c, d]).toContain(s1)
    expect(r.cards[s1]!.face).toBe(before[s2])
    expect(r.cards[s2]!.face).toBe(before[s1])
    expect(r.cards[s1]!.state).toBe('down')
    expect(r.cards[s2]!.state).toBe('down')
    expect(r.swaps).toBe(1)
    // No turning while the two move.
    expect(r.phase).toBe('swap')
    expect(r.flip(other)).toEqual([{ kind: 'ignored', card: other }])
    expect(r.step(SWAP_TIME + 0.01)).toEqual([{ kind: 'swapEnd' }])
    expect(r.phase).toBe('play')
    expect(r.flip(other).map((e) => e.kind)).toEqual(['flip'])
  })

  it('stars: 3★ only from stage 3', () => {
    expect(memoryStars(0, 1)).toBe(0)
    expect(memoryStars(MEMORY_STARS.one, 1)).toBe(1)
    expect(memoryStars(MEMORY_STARS.two, 2)).toBe(2)
    expect(memoryStars(MEMORY_STARS.three * 2, 2)).toBe(2)
    expect(memoryStars(MEMORY_STARS.three, 3)).toBe(3)
  })

  /**
   * The bot behind the star numbers: it turns a card every `flip` seconds,
   * keeps at most `cap` cards in mind (a person's few), catches a share of
   * the peek, remembers a turned card with `remember`, follows RUKI's swap
   * with `track`. 11-28, 200 seeds each: novice (1.2 s, cap 4) median 1450,
   * stage 2, ★ 9/141/50/0; decent (0.9 s, cap 6) median 3560, stage 3,
   * ★ 0/0/152/48; skilled (0.65 s, cap 9) median 7150, stage 4, all 3★.
   */
  const bot = (seed: number, p: { flip: number; peek: number; remember: number; track: number; cap: number }) => {
    const rnd = seededRandom(seed * 7 + 1)
    const r = new MemoryRound(POOL, seededRandom(seed))
    const know = new Map<number, string>()
    const learn = (i: number, f: string): void => {
      know.delete(i)
      know.set(i, f)
      while (know.size > p.cap) know.delete(know.keys().next().value!)
    }
    let clock = MEMORY_SECONDS
    let wait = 0
    let first: number | null = null
    let peeked = false
    while (clock > 0) {
      clock -= 0.05
      for (const ev of r.step(0.05)) {
        if (ev.kind === 'deal') { know.clear(); first = null; peeked = false }
        if (ev.kind === 'swap' && rnd() < p.track) {
          const [a, b] = ev.cards
          const fa = know.get(a)
          const fb = know.get(b)
          know.delete(a)
          know.delete(b)
          if (fb) learn(a, fb)
          if (fa) learn(b, fa)
        }
      }
      if (r.phase === 'peek' && !peeked) {
        peeked = true
        r.cards.forEach((c, i) => { if (rnd() < p.peek) learn(i, c.face) })
      }
      if (r.phase !== 'play' || (wait -= 0.05) > 0) continue
      const downs = r.cards.flatMap((c, i) => (c.state === 'down' ? [i] : []))
      let pick: number | undefined
      if (first === null) {
        const byFace = new Map<string, number[]>()
        for (const i of downs) { const f = know.get(i); if (f) byFace.set(f, [...(byFace.get(f) ?? []), i]) }
        pick = [...byFace.values()].find((v) => v.length >= 2)?.[0] ?? downs.find((i) => !know.has(i)) ?? downs[0]
      } else {
        const f = r.cards[first]!.face
        pick = downs.find((i) => i !== first && know.get(i) === f) ?? downs.find((i) => i !== first && !know.has(i)) ?? downs.find((i) => i !== first)
      }
      if (pick === undefined) continue
      const evs = r.flip(pick)
      if (evs.some((e) => e.kind === 'ignored')) continue
      wait = p.flip
      if (rnd() < p.remember) learn(pick, r.cards[pick]!.face)
      for (const e of evs) {
        if (e.kind === 'flip') first = first === null ? e.card : null
        if (e.kind === 'pair') { know.delete(e.cards[0]); know.delete(e.cards[1]) }
        if (e.kind === 'miss') { clock -= WRONG_MS / 1000; first = null }
      }
    }
    return { stage: r.stage, stars: memoryStars(r.score, r.stage) }
  }

  it('the stars fit the bot: a novice gets a star, 3★ takes a skilled player', () => {
    const play = (p: Parameters<typeof bot>[1]) => Array.from({ length: 40 }, (_, s) => bot(s + 1, p))
    const novice = play({ flip: 1.2, peek: 0.15, remember: 0.6, track: 0.3, cap: 4 })
    const skilled = play({ flip: 0.65, peek: 0.35, remember: 0.92, track: 0.9, cap: 9 })
    expect(novice.filter((x) => x.stars >= 1).length).toBeGreaterThanOrEqual(34)
    expect(novice.filter((x) => x.stars === 3).length).toBeLessThanOrEqual(2)
    expect(skilled.every((x) => x.stage >= 3)).toBe(true)
    expect(skilled.filter((x) => x.stars === 3).length).toBeGreaterThanOrEqual(36)
  })
})

describe('임레븐의 간식 찾기', () => {
  const free = (r: TreatRound): number[] => Array.from({ length: r.cells }, (_, i) => i).filter((i) => i !== r.treat && !r.clues.has(i))

  it('prints say how close; only three (right next to it) point the way', () => {
    expect(dirTo(0, 0, 3, 3)).toBe('se')
    expect(dirTo(3, 0, 3, 5)).toBe('s')
    expect(dirTo(3, 3, 1, 1)).toBe('nw')
    expect([warmthOf(0, 0, 1, 1), warmthOf(0, 0, 2, 1), warmthOf(0, 0, 5, 0)]).toEqual([3, 2, 1])
    expect(ANGLE.e).toBe(90)
    expect(clueFor(0, 6, 5)).toEqual({ dir: 'se', warmth: 3 })
    expect(clueFor(0, 12, 5)).toEqual({ dir: null, warmth: 2 })
    expect(clueFor(0, 24, 5)).toEqual({ dir: null, warmth: 1 })
    expect(distance(0, 24, 5)).toBe(4)
    expect(reach(0, 7, 5)).toBe(5)
  })

  it('starts each treat with one honest clue at least two squares off', () => {
    for (let seed = 1; seed < 40; seed++) {
      const r = new TreatRound(seededRandom(seed))
      expect(r.clues.size).toBe(1)
      const [cell, clue] = [...r.clues][0]!
      expect(distance(cell, r.treat, r.size)).toBeGreaterThanOrEqual(2)
      expect(clue).toEqual(clueFor(cell, r.treat, r.size))
    }
  })

  it('the floor grows and the sniffs shrink, treat by treat', () => {
    const lv = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(levelFor)
    expect(lv.map((l) => l.size)).toEqual([5, 6, 6, 7, 7, 7, 7, 7, 7, 7])
    expect(lv.map((l) => l.sniffs)).toEqual([6, 5, 5, 5, 5, 5, 4, 4, 4, 3])
    for (let k = 1; k < lv.length; k++) expect(lv[k]!.sniffs).toBeLessThanOrEqual(lv[k - 1]!.sniffs)
  })

  it('a quick find pays ×2, then ×1.5; finds in a row multiply too, and FEVER from three', () => {
    expect([speedFor(1), speedFor(FAST), speedFor(FAST + 0.1), speedFor(QUICK + 0.1)]).toEqual([2, 2, 1.5, 1])
    expect([0, 1, 2, 3, 4, 9].map(streakMult)).toEqual([1, 1.25, 1.5, 1.75, 2, 2])
    const r = new TreatRound(seededRandom(8))
    r.step(1)
    expect(r.sniff(r.treat)).toEqual({ kind: 'found', cell: r.treat, points: treatPoints(1, 5, 1, 0), speed: 2, streak: 1 })
    expect(treatPoints(1, 5, 1, 0)).toBe((100 + 40 * 5) * 2)
    expect(r.sniff(0)).toEqual({ kind: 'wait' })
    expect(r.step(TREAT_BETWEEN / 2)).toBe(false)
    expect(r.step(TREAT_BETWEEN)).toBe(true)
    expect([r.level, r.size, r.sniffs, r.elapsed]).toEqual([2, 6, 5, 0])
    r.step(QUICK + 1)
    const ev = r.sniff(r.treat)
    expect(ev).toMatchObject({ kind: 'found', speed: 1, streak: 2 })
    r.step(5)
    r.sniff(r.treat)
    expect(r.fever).toBe(true)
  })

  it('running out of sniffs costs a heart and breaks the streak; three hearts and the round is over', () => {
    const r = new TreatRound(seededRandom(3))
    r.sniff(r.treat)
    r.step(5)
    expect(r.streak).toBe(1)
    for (let lost = 1; lost <= HEARTS; lost++) {
      let last
      // Waste every sniff, far from the treat so that REVEN never pounces mid-way.
      while (!r.outcome) last = r.sniff(free(r).sort((a, b) => distance(r.treat, a, r.size) - distance(r.treat, b, r.size))[Math.floor(free(r).length / 2)]!)
      if (last?.kind === 'lost') {
        expect(last).toEqual({ kind: 'lost', treat: r.treat, hearts: HEARTS - lost })
        expect(r.streak).toBe(0)
      }
      r.step(5)
    }
    expect(r.hearts).toBeLessThanOrEqual(0)
    expect(r.over).toBe(true)
    expect(r.sniff(0)).toEqual({ kind: 'wait' })
    expect(r.step(5)).toBe(false)
  })

  it('two sniffs colder in a row and REVEN pounces: the treat moves one square, and every print is an old one', () => {
    expect(COLD_RUN).toBe(2)
    let checked = 0
    for (let seed = 1; seed < 60 && checked < 10; seed++) {
      const r = new TreatRound(seededRandom(seed))
      const [start] = [...r.clues.keys()]
      const was = r.treat
      const farther = (than: number): number | undefined => free(r).find((c) => reach(c, was, r.size) > than && distance(c, was, r.size) > 1)
      const c1 = farther(reach(start!, was, r.size))
      if (c1 === undefined) continue
      const e1 = r.sniff(c1)
      expect(e1).toMatchObject({ kind: 'clue', trend: 'colder', cold: 1 })
      const c2 = farther(reach(c1, was, r.size))
      if (c2 === undefined) continue
      const e2 = r.sniff(c2)
      expect(e2).toEqual({ kind: 'pounce', cell: c2, clue: clueFor(c2, was, r.size) })
      expect(distance(r.treat, was, r.size)).toBe(1)
      expect(r.clues.has(r.treat)).toBe(false)
      expect([...r.stale].sort()).toEqual([start, c1, c2].sort())
      expect(r.cold).toBe(0)
      expect(r.pounces).toBe(1)
      checked++
    }
    expect(checked).toBeGreaterThanOrEqual(5)
    // A warmer sniff resets the run.
    const r = new TreatRound(seededRandom(4))
    const [start] = [...r.clues.keys()]
    const c1 = free(r).find((c) => reach(c, r.treat, r.size) > reach(start!, r.treat, r.size))!
    r.sniff(c1)
    const c2 = free(r).find((c) => reach(c, r.treat, r.size) < reach(c1, r.treat, r.size))!
    expect(r.sniff(c2)).toMatchObject({ trend: 'warmer', cold: 0 })
  })

  it('the stars fit the bot: a slow guesser gets a star, 3★ takes a quick, careful player', () => {
    const play = (seed: number, think: number, careful: boolean): number => {
      const r = new TreatRound(seededRandom(seed))
      const bot = seededRandom(seed + 500)
      let clock = TREAT_SECONDS
      let wait = think
      while (clock > 0 && !r.over) {
        clock -= 0.05
        r.step(0.05)
        if (r.outcome) { wait = think; continue }
        if ((wait -= 0.05) > 0) continue
        const fresh = [...r.clues].filter(([c]) => !r.stale.has(c))
        const fits = Array.from({ length: r.cells }, (_, i) => i).filter((i) => !r.clues.has(i)
          && (careful ? fresh : fresh.slice(-1)).every(([c, k]) => { const q = clueFor(c, i, r.size); return q.dir === k.dir && q.warmth === k.warmth }))
        const pool = fits.length ? fits : free(r)
        r.sniff(pool[Math.floor(bot() * pool.length)]!)
        wait = think
      }
      return r.score
    }
    const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!
    const slow = median(Array.from({ length: 40 }, (_, s) => play(s + 1, 2.6, false)))
    const quick = median(Array.from({ length: 40 }, (_, s) => play(s + 1, 0.6, true)))
    expect(treatStars(slow)).toBeGreaterThanOrEqual(1)
    expect(treatStars(slow)).toBeLessThanOrEqual(2)
    expect(treatStars(quick)).toBe(3)
    expect(treatStars(0)).toBe(0)
  })
})

describe('포코의 이야기 퍼즐', () => {
  it('stories of three, four and five scenes, and twists, all in both languages', () => {
    for (const n of [3, 4, 5]) expect(STORIES.filter((s) => s.panels.length === n).length).toBeGreaterThanOrEqual(4)
    for (const p of [...STORIES.flatMap((s) => s.panels), ...TWISTS]) {
      expect(p.ko.length).toBeGreaterThan(5)
      expect(p.ko.length).toBeLessThanOrEqual(26)
      expect(p.en.length).toBeGreaterThan(5)
    }
    // Every story has a twist that can be dealt into it: about someone not in it.
    for (const s of STORIES) expect(TWISTS.some((t) => !s.panels.some((p) => p.who === t.who))).toBe(true)
    expect(new Set(STORIES.map((s) => s.id)).size).toBe(STORIES.length)
  })

  it('never deals a story already in order', () => {
    for (let seed = 1; seed < 50; seed++) {
      const s = scramble(4, seededRandom(seed))
      expect([...s].sort()).toEqual([0, 1, 2, 3])
      expect(s).not.toEqual([0, 1, 2, 3])
    }
    expect(scramble(3, () => 0.999999)).not.toEqual([0, 1, 2])
  })

  const tell = (r: StoryRound<Story, Panel>): void => {
    while (!r.outcome) r.pick(r.want)
  }

  it('stories get longer and their countdown shorter; POKO’s twist from the third, never about the cast', () => {
    expect(Array.from({ length: 8 }, (_, n) => panelsFor(n))).toEqual([3, 3, 4, 4, 4, 5, 5, 5])
    expect(Array.from({ length: 10 }, (_, n) => limitFor(n))).toEqual([15, 14, 13, 12, 11, 10, 9, 8, 8, 8])
    const r = new StoryRound(STORIES, TWISTS, seededRandom(5))
    let prev = ''
    for (let n = 0; n < 12; n++) {
      expect(r.index).toBe(n)
      expect(r.story.panels.length).toBe(panelsFor(n))
      expect(r.limit).toBe(limitFor(n))
      expect(r.story.id).not.toBe(prev)
      prev = r.story.id
      if (n < TWIST_FROM) {
        expect(r.twist).toBeNull()
        expect(r.cards).toBe(r.story.panels.length)
      } else {
        expect(r.twist).not.toBeNull()
        expect(r.shown.filter((c) => c === TWIST)).toHaveLength(1)
        expect(r.story.panels.some((p) => p.who === r.twist!.who)).toBe(false)
      }
      tell(r)
      expect(r.step(STORY_BETWEEN + 0.01)).toEqual({ kind: 'dealt' })
    }
  })

  it('a right tap places at once; a wrong one costs 2 s and the streak; the twist costs 3 s, once', () => {
    const r = new StoryRound(STORIES, TWISTS, seededRandom(6))
    tell(r)
    r.step(STORY_BETWEEN + 0.01)
    tell(r)
    r.step(STORY_BETWEEN + 0.01)
    expect(r.streak).toBe(2)
    expect(r.mult).toBe(2)
    const first = r.want
    expect(r.pick(first)).toEqual({ kind: 'place', at: first, slot: 0, points: TAP_POINTS * 2 })
    expect(r.pick(first)).toEqual({ kind: 'wait' })
    const wrong = r.shown.indexOf(2)
    expect(r.pick(wrong)).toEqual({ kind: 'wrong', at: wrong, cost: STORY_WRONG_MS })
    expect(r.streak).toBe(0)
    const twist = r.shown.indexOf(TWIST)
    expect(r.pick(twist)).toEqual({ kind: 'twist', at: twist, cost: TWIST_MS })
    expect(r.twistHit).toBe(true)
    expect(r.pick(twist)).toEqual({ kind: 'wait' })
    expect(r.mistakes).toBe(2)
    r.step(1.5)
    let last
    while (!r.outcome) last = r.pick(r.want)
    const n = r.story.panels.length
    const secs = Math.floor(limitFor(2) - 1.5)
    expect(last).toEqual({ kind: 'solved', at: expect.any(Number), points: TAP_POINTS + PANEL_POINTS * n + SECOND_POINTS * secs, perfect: false, mult: 1, seconds: secs })
    expect(r.perfects).toBe(2)
    expect(r.twistsDodged).toBe(0)
  })

  it('a perfect story pays its bonus and grows the streak: ×1, ×1.5, ×2 … ×3, FEVER from three', () => {
    expect([0, 1, 2, 3, 4, 9].map(storyMult)).toEqual([1, 1.5, 2, 2.5, 3, 3])
    const r = new StoryRound(STORIES, TWISTS, seededRandom(9))
    const got = []
    for (let n = 0; n < 4; n++) {
      let last
      while (!r.outcome) last = r.pick(r.want)
      got.push(last)
      r.step(STORY_BETWEEN + 0.01)
    }
    expect(got.map((e) => e?.kind === 'solved' && e.mult)).toEqual([1, 1.5, 2, 2.5])
    const e0 = got[0]!
    expect(e0).toMatchObject({ perfect: true, seconds: limitFor(0) })
    if (e0.kind === 'solved') expect(e0.points).toBe(TAP_POINTS + PANEL_POINTS * 3 + SECOND_POINTS * limitFor(0) + PERFECT_BONUS)
    expect(r.streak).toBe(4)
    expect(r.fever).toBe(true)
    expect(FEVER_STREAK).toBe(3)
    expect(r.twistsDodged).toBe(2)
  })

  it('a story’s countdown running out costs a heart; three and the round is over', () => {
    const r = new StoryRound(STORIES, TWISTS, seededRandom(2))
    for (let h = STORY_HEARTS - 1; h >= 0; h--) {
      r.pick(r.want)
      const st = r.step(r.limit + 0.01)
      expect(st).toEqual(h > 0 ? { kind: 'timeout', hearts: h } : { kind: 'over' })
      expect(r.outcome).toBe('flop')
      expect(r.pick(0)).toEqual({ kind: 'wait' })
      if (h > 0) expect(r.step(STORY_BETWEEN + 1)).toEqual({ kind: 'dealt' })
    }
    expect(r.over).toBe(true)
    expect(r.flops).toBe(STORY_HEARTS)
    expect(r.step(5)).toEqual({ kind: 'none' })
  })

  it('the stars fit the bot: a slow reader gets a star, 3★ takes a fast, careful one', () => {
    const play = (seed: number, read: number, tap: number, err: number): number => {
      const r = new StoryRound(STORIES, TWISTS, seededRandom(seed))
      const bot = seededRandom(seed + 900)
      let clock = STORY_SECONDS
      let wait = r.cards * read
      while (clock > 0) {
        clock -= 0.05
        const st = r.step(0.05)
        if (st.kind === 'over') break
        if (st.kind === 'dealt') wait = r.cards * read
        if (r.outcome || (wait -= 0.05) > 0) continue
        const others = r.shown.map((_, i) => i).filter((i) => i !== r.want && !r.placed.includes(i))
        const ev = r.pick(bot() < err && others.length ? others[Math.floor(bot() * others.length)]! : r.want)
        if (ev.kind === 'wrong' || ev.kind === 'twist') clock -= ev.cost / 1000
        wait = tap
      }
      return r.score
    }
    const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!
    const slow = median(Array.from({ length: 40 }, (_, s) => play(s + 1, 1.1, 0.9, 0.16)))
    const fast = median(Array.from({ length: 40 }, (_, s) => play(s + 1, 0.45, 0.35, 0.03)))
    expect(storyStars(slow)).toBe(1)
    expect(storyStars(fast)).toBe(3)
    expect(storyStars(0)).toBe(0)
  })
})

describe('요미의 리듬 게임', () => {
  const note = (id: number, time: number, lane: number, extra: Partial<Note> = {}): Note => ({ id, time, lane, lead: LEAD, drop: false, chord: false, hit: null, ...extra })

  it('the beat grid is the song’s: 82 a minute from 0.445 s', () => {
    const b = beats(0, 10)
    expect(b[0]).toBeCloseTo(SONG.offset, 6)
    expect(b[1]! - b[0]!).toBeCloseTo(60 / SONG.bpm, 6)
    expect(b.every((t) => t >= 0 && t <= 10)).toBe(true)
  })

  it('the chart sits on beats and half-beats, after a lead-in, ends before the clock, and builds up', () => {
    const notes = chart(seededRandom(1), RHYTHM_SECONDS)
    const half = 30 / SONG.bpm
    expect(notes.length).toBeGreaterThan(80)
    for (const n of notes) {
      const k = (n.time - SONG.offset) / half
      expect(Math.abs(k - Math.round(k))).toBeLessThan(1e-6)
      expect(n.time).toBeGreaterThanOrEqual(2.4 - 1e-9)
      expect(n.time).toBeLessThanOrEqual(RHYTHM_SECONDS - 1.2 + 1e-9)
      expect(n.lane).toBeGreaterThanOrEqual(0)
      expect(n.lane).toBeLessThan(LANES)
      expect(n.drop).toBe(inDrop(n.time))
    }
    expect(notes[0]!.time).toBeGreaterThan(LEAD)
    // In time order; two notes share a moment only as a chord, in two lanes.
    for (let i = 1; i < notes.length; i++) {
      const [a, b] = [notes[i - 1]!, notes[i]!]
      expect(b.time).toBeGreaterThanOrEqual(a.time)
      if (b.time === a.time) {
        expect(a.chord && b.chord).toBe(true)
        expect(a.lane).not.toBe(b.lane)
      }
    }
    // No chords early; some later.
    expect(notes.filter((n) => n.chord && n.time < 24)).toEqual([])
    expect(notes.filter((n) => n.chord && n.time > DROP.to).length).toBeGreaterThan(2)
    // Denser and faster as it goes: notes a second, and the fall.
    const rate = (from: number, to: number): number => notes.filter((n) => n.time >= from && n.time < to).length / (to - from)
    expect(rate(DROP.to, 58)).toBeGreaterThan(rate(2.4, 12) * 2)
    expect(rate(DROP.from, DROP.to)).toBeGreaterThan(rate(12, 24) * 1.8)
    expect(notes.at(-1)!.lead).toBeLessThan(notes[0]!.lead)
    expect(notes.filter((n) => n.drop).every((n) => n.lead <= LEAD_DROP + 1e-9)).toBe(true)
    // A note never appears before one ahead of it, so none can overtake another.
    for (let i = 1; i < notes.length; i++) expect(notes[i]!.time - notes[i]!.lead).toBeGreaterThanOrEqual(notes[i - 1]!.time - notes[i - 1]!.lead - 1e-9)
    expect(chart(seededRandom(1), RHYTHM_SECONDS)).toEqual(notes)
  })

  it('judges PERFECT / GOOD / MISS by how far from the beat, only in the note’s own lane', () => {
    const r = new RhythmRound([note(1, 3, 0), note(2, 4, 1), note(3, 5, 2), note(4, 6, 0)])
    expect(r.press(1, 3)).toEqual({ kind: 'empty', lane: 1 })
    expect(r.life).toBe(LIFE.max - LIFE.empty)
    expect(r.press(0, 3 + WINDOW.perfect / 2)).toMatchObject({ kind: 'hit', judgement: 'perfect', combo: 1, mult: 1 })
    expect(r.life).toBe(LIFE.max - LIFE.empty + LIFE.perfect)
    expect(r.press(1, 4 - (WINDOW.perfect + WINDOW.good) / 2)).toMatchObject({ kind: 'hit', judgement: 'good', combo: 2, points: POINTS_R.good })
    expect(r.advance(5 + WINDOW.gone - 0.01)).toEqual([])
    expect(r.advance(5 + WINDOW.gone + 0.01)).toEqual([{ kind: 'miss', note: 3, lane: 2 }])
    expect(r.combo).toBe(0)
    // Too early is a MISS too, and it uses the note up.
    expect(r.press(0, 6 - (WINDOW.good + WINDOW.late) / 2)).toEqual({ kind: 'miss', note: 4, lane: 0, early: true })
    expect([r.perfect, r.good, r.missed]).toEqual([1, 1, 2])
  })

  it('a press made on the beat that the page is handed late — after its note was called missed — takes the miss back and is judged by when it was made', () => {
    const r = new RhythmRound([note(1, 3, 0), note(2, 3.2, 1), note(3, 4, 1), note(4, 5, 2)])
    r.press(0, 3)
    expect(r.combo).toBe(1)
    // The song goes past note 2 (lane 1, at 3.2): MISS, the combo broken, the life down.
    expect(r.advance(3.2 + WINDOW.gone + 0.05)).toEqual([{ kind: 'miss', note: 2, lane: 1 }])
    const lifeAfterMiss = r.life
    expect([r.combo, r.missed]).toEqual([0, 1])
    // Its press arrives now, made 4 ms after the beat: PERFECT, and nothing of the miss remains.
    expect(r.press(1, 3.204)).toMatchObject({ kind: 'hit', note: 2, judgement: 'perfect', combo: 2 })
    expect([r.missed, r.perfect]).toEqual([0, 2])
    expect(r.life).toBe(Math.min(LIFE.max, lifeAfterMiss + LIFE.miss + LIFE.perfect))
    // Taken back once: the same press again is a stray one.
    expect(r.press(1, 3.204)).toEqual({ kind: 'empty', lane: 1 })
  })

  it('a note gone past is not taken back by a press that would not have hit it, nor is a miss a press made', () => {
    const r = new RhythmRound([note(1, 3, 0), note(2, 5, 1)])
    r.advance(3 + WINDOW.gone + 0.05)
    // Made outside the GOOD window: the note stays missed, and that press is a stray.
    expect(r.press(0, 3 - WINDOW.good - 0.01)).toEqual({ kind: 'empty', lane: 0 })
    expect(r.missed).toBe(1)
    // Too early on note 2 is a MISS that the player made: no later press takes it back.
    expect(r.press(1, 5 - (WINDOW.good + WINDOW.late) / 2)).toEqual({ kind: 'miss', note: 2, lane: 1, early: true })
    expect(r.press(1, 5)).toEqual({ kind: 'empty', lane: 1 })
    expect(r.missed).toBe(2)
  })

  it('the combo multiplies — ×2 from 8, ×3 from 20, ×4 FEVER from 40 — and a chord is two hits', () => {
    expect([1, 7, 8, 19, 20, 39, 40, 99].map(rhythmMult)).toEqual([1, 1, 2, 2, 3, 3, 4, 4])
    const r = new RhythmRound([note(1, 3, 0, { chord: true }), note(2, 3, 2, { chord: true })])
    expect(r.press(0, 3)).toMatchObject({ kind: 'hit', combo: 1 })
    expect(r.press(2, 3)).toMatchObject({ kind: 'hit', combo: 2 })
  })

  it('the gauge drains on misses and ends the round when it is empty', () => {
    const notes = Array.from({ length: 12 }, (_, i) => note(i + 1, 3 + i * 0.5, i % 3))
    const r = new RhythmRound(notes)
    const events = r.advance(20)
    expect(r.out).toBe(true)
    expect(r.life).toBe(0)
    expect(events.at(-1)).toEqual({ kind: 'out' })
    expect(r.advance(21)).toEqual([])
    expect(r.press(0, 21)).toEqual({ kind: 'empty', lane: 0 })
    expect(rhythmStars(r.max, r.max, true)).toBe(1)
  })

  it('YOMI’s headphone drop: it starts as its notes start to fall, and getting through pays — double with no miss', () => {
    const notes = chart(seededRandom(3), RHYTHM_SECONDS)
    const clean = new RhythmRound(notes.map((n) => ({ ...n })))
    for (const n of clean.notes.filter((x) => x.time < DROP.from - LEAD_DROP)) clean.press(n.lane, n.time)
    expect(clean.advance(DROP.from - LEAD_DROP - 0.01).some((e) => e.kind === 'dropStart')).toBe(false)
    expect(clean.advance(DROP.from - LEAD_DROP)).toContainEqual({ kind: 'dropStart' })
    for (const n of clean.notes.filter((x) => x.time < DROP.to && !x.hit)) clean.press(n.lane, n.time)
    expect(clean.advance(DROP.to + WINDOW.gone)).toContainEqual({ kind: 'dropEnd', bonus: DROP.bonus * 2, clean: true })
    const rough = new RhythmRound(notes.map((n) => ({ ...n })))
    const skip = rough.notes.find((x) => x.drop)!
    for (const n of rough.notes.filter((x) => x.time < DROP.to && x !== skip)) rough.press(n.lane, n.time)
    expect(rough.advance(DROP.to + WINDOW.gone)).toContainEqual({ kind: 'dropEnd', bonus: DROP.bonus, clean: false })
  })

  it('a perfect round is the most there is, and is three stars', () => {
    const notes = chart(seededRandom(4), RHYTHM_SECONDS)
    const r = new RhythmRound(notes.map((n) => ({ ...n })))
    for (const n of r.notes) {
      r.advance(n.time)
      r.press(n.lane, n.time)
    }
    r.advance(RHYTHM_SECONDS)
    expect(r.score).toBe(maxScore(notes))
    expect(rhythmStars(r.score, r.max)).toBe(3)
    expect(rhythmStars(0, r.max)).toBe(0)
    expect(r.visible(0).length).toBe(0)
  })

  /**
   * The bot behind the star numbers: it presses each note's lane with a
   * timing error of σ (×1.4 in the drop), and now and then lapses (more in
   * the drop and on chords; half the lapses press a wrong lane). 11-28,
   * 200 seeds each: novice (σ 90 ms) runs out of life at ~36 s in the drop,
   * ★ 41/159/0/0; decent (σ 60 ms) 9% run out, ★ 0/33/167/0; skilled
   * (σ 35 ms) never, ★ 0/0/84/116.
   */
  const bot = (seed: number, p: { sigma: number; lapse: number; dropLapse: number; chordLapse: number }) => {
    const rnd = seededRandom(seed * 13 + 5)
    const gauss = (): number => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd())
    const r = new RhythmRound(chart(seededRandom(seed), RHYTHM_SECONDS))
    const presses: { t: number; lane: number }[] = []
    for (const n of r.notes) {
      if (rnd() < (n.drop ? p.dropLapse : n.chord ? p.chordLapse : p.lapse)) {
        if (rnd() < 0.5) presses.push({ t: n.time + gauss() * p.sigma, lane: (n.lane + 1) % LANES })
        continue
      }
      presses.push({ t: n.time + gauss() * p.sigma * (n.drop ? 1.4 : 1), lane: n.lane })
    }
    presses.sort((a, b) => a.t - b.t)
    let i = 0
    for (let t = 0; t < RHYTHM_SECONDS && !r.out; t += 1 / 60) {
      while (i < presses.length && presses[i]!.t <= t) { r.press(presses[i]!.lane, presses[i]!.t); i++ }
      r.advance(t)
    }
    return { out: r.out, stars: rhythmStars(r.score, r.max, r.out) }
  }

  it('the stars fit the bot: most novices get a star, a skilled player can get three, and a run can fail', () => {
    const play = (p: Parameters<typeof bot>[1]) => Array.from({ length: 40 }, (_, s) => bot(s + 1, p))
    const novice = play({ sigma: 0.09, lapse: 0.12, dropLapse: 0.35, chordLapse: 0.3 })
    const skilled = play({ sigma: 0.035, lapse: 0.015, dropLapse: 0.05, chordLapse: 0.03 })
    expect(novice.filter((x) => x.stars >= 1).length).toBeGreaterThanOrEqual(26)
    expect(novice.some((x) => x.out)).toBe(true)
    expect(novice.every((x) => x.stars <= 1)).toBe(true)
    expect(skilled.every((x) => !x.out && x.stars >= 2)).toBe(true)
    expect(skilled.filter((x) => x.stars === 3).length).toBeGreaterThanOrEqual(12)
  })
})

describe('the listing and the rules agree on the length of a round', () => {
  it('for every crew game', () => {
    expect(gameById('ideas')!.seconds).toBe(IDEAS_SECONDS)
    expect(gameById('memory')!.seconds).toBe(MEMORY_SECONDS)
    expect(gameById('treat')!.seconds).toBe(TREAT_SECONDS)
    expect(gameById('story')!.seconds).toBe(STORY_SECONDS)
    expect(gameById('rhythm')!.seconds).toBe(RHYTHM_SECONDS)
  })
})

describe('the arcade’s shuffle', () => {
  it('keeps everything, and only moves it', () => {
    const a = Array.from({ length: 20 }, (_, i) => i)
    const s = shuffled(a, seededRandom(7))
    expect([...s].sort((x, y) => x - y)).toEqual(a)
    expect(s).not.toEqual(a)
    expect(a).toEqual(Array.from({ length: 20 }, (_, i) => i))
  })
})
