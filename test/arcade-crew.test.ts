import { describe, expect, it } from 'vitest'
import { seededRandom } from '@/scenes/npc'
import { COMBO_WINDOW, CLOUD_COST, IdeaRound, POINTS, SLOTS, multiplier, starsFor as ideaStars } from '@/games/ideas/round'
import { MemoryRound, PAIRS, PEEK, PAIR_POINTS, STREAK_BONUS, clearBonus, deal, starsFor as memoryStars } from '@/games/memory/round'
import { ANGLE, BETWEEN as TREAT_BETWEEN, TreatRound, clueFor, dirTo, levelFor, pointsFor as treatPoints, starsFor as treatStars, warmthOf } from '@/games/treat/round'
import { STORY_ROUNDS, StoryRound, lineUp, pointsFor as storyPoints, scramble } from '@/games/story/round'
import { STORIES } from '@/games/story/stories'
import { LANES, LEAD, RhythmRound, SONG, WINDOW, beats, chart, maxScore, starsFor as rhythmStars } from '@/games/rhythm/round'
import { shuffled } from '@/games/v2/rand'
import { IDEAS_SECONDS } from '@/games/ideas/round'
import { MEMORY_SECONDS } from '@/games/memory/round'
import { TREAT_SECONDS } from '@/games/treat/round'
import { STORY_SECONDS } from '@/games/story/round'
import { RHYTHM_SECONDS } from '@/games/rhythm/round'
import { gameById } from '@/games/registry'

/** EUNGARAGE 2.0: the crew's five arcade games, rules only. */

describe('모모의 아이디어 모으기', () => {
  it('scores ideas by kind, and the combo multiplies them', () => {
    const r = new IdeaRound({ random: () => 0.5 })
    r.ideas = Array.from({ length: SLOTS }, (_, i) => ({ id: i + 1, slot: i, kind: 'bulb' as const, jx: 0.5, jy: 0.5, left: 9, life: 9 }))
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
    expect([1, 4, 5, 9, 10, 30].map(multiplier)).toEqual([1, 1, 2, 2, 3, 3])
  })

  it('a long gap ends the combo, and so does the sleepy cloud', () => {
    const r = new IdeaRound({ random: () => 0.99 })
    r.ideas = [
      { id: 1, slot: 0, kind: 'star', jx: 0, jy: 0, left: 99, life: 99 },
      { id: 2, slot: 1, kind: 'big', jx: 0, jy: 0, left: 99, life: 99 },
      { id: 3, slot: 2, kind: 'cloud', jx: 0, jy: 0, left: 99, life: 99 },
    ]
    expect(r.hit(0)).toMatchObject({ kind: 'catch', points: POINTS.star, combo: 1 })
    r.step(COMBO_WINDOW + 0.1)
    expect(r.liveCombo).toBe(0)
    expect(r.hit(1)).toMatchObject({ kind: 'catch', points: POINTS.big, combo: 1 })
    expect(r.hit(2)).toMatchObject({ kind: 'cloud', points: -CLOUD_COST })
    expect(r.combo).toBe(0)
    expect(r.score).toBe(POINTS.star + POINTS.big - CLOUD_COST)
    const free = Array.from({ length: SLOTS }, (_, i) => i).find((i) => !r.ideas.some((q) => q.slot === i))!
    expect(r.hit(free)).toEqual({ kind: 'empty', slot: free })
  })

  it('never puts two ideas in one place, lets ideas fade, speeds up, and is the same for the same seed', () => {
    const play = (): number => {
      const r = new IdeaRound({ random: seededRandom(11), seconds: 45 })
      let faded = 0
      for (let i = 0; i < 45 * 30; i++) {
        for (const e of r.step(1 / 30)) if (e.kind === 'fade') faded++
        const slots = r.ideas.map((q) => q.slot)
        expect(new Set(slots).size).toBe(slots.length)
        expect(slots.every((s) => s >= 0 && s < SLOTS)).toBe(true)
      }
      expect(r.pace).toBeCloseTo(1.7, 5)
      return faded
    }
    const a = play()
    expect(a).toBeGreaterThan(40)
    expect(play()).toBe(a)
  })

  it('a good player can reach every star, and the score never goes below zero', () => {
    const r = new IdeaRound({ random: seededRandom(3), seconds: 45 })
    for (let i = 0; i < 45 * 30; i++) {
      r.step(1 / 30)
      // Catch whatever is up as soon as it is up, never the cloud.
      for (const q of [...r.ideas]) if (q.kind !== 'cloud') r.hit(q.slot)
    }
    expect(ideaStars(r.score)).toBe(3)
    const z = new IdeaRound({ random: () => 0.5 })
    z.ideas = [{ id: 1, slot: 4, kind: 'cloud', jx: 0, jy: 0, left: 9, life: 9 }]
    z.hit(4)
    expect(z.score).toBe(0)
    expect([0, 300, 1000, 2000].map(ideaStars)).toEqual([0, 1, 2, 3])
  })
})

describe('루키의 짝 맞추기', () => {
  const POOL = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']

  it('deals eight pairs, each face exactly twice', () => {
    const cards = deal(POOL, seededRandom(5))
    expect(cards).toHaveLength(PAIRS * 2)
    const count = new Map<string, number>()
    for (const c of cards) count.set(c.face, (count.get(c.face) ?? 0) + 1)
    expect([...count.values()].every((n) => n === 2)).toBe(true)
    expect(count.size).toBe(PAIRS)
  })

  it('a pair stays up and scores, more in a row; a wrong pair turns back after a moment', () => {
    const r = new MemoryRound(POOL, seededRandom(9))
    const where = (face: string): number[] => r.cards.flatMap((c, i) => (c.face === face ? [i] : []))
    const [a1, a2] = where(r.cards[0]!.face) as [number, number]
    expect(r.flip(a1).map((e) => e.kind)).toEqual(['flip'])
    expect(r.flip(a2)).toContainEqual({ kind: 'pair', cards: [a1, a2], points: PAIR_POINTS, streak: 1 })
    const other = r.cards.find((c) => c.state === 'down')!.face
    const [b1, b2] = where(other) as [number, number]
    r.flip(b1)
    expect(r.flip(b2).at(-1)).toMatchObject({ kind: 'pair', points: PAIR_POINTS + STREAK_BONUS, streak: 2 })
    // Now a wrong pair.
    const downs = r.cards.flatMap((c, i) => (c.state === 'down' ? [i] : []))
    const x = downs[0]!
    const y = downs.find((i) => r.cards[i]!.face !== r.cards[x]!.face)!
    r.flip(x)
    expect(r.flip(y).at(-1)).toEqual({ kind: 'miss', cards: [x, y] })
    expect(r.streak).toBe(0)
    expect(r.cards[x]!.state).toBe('up')
    expect(r.step(PEEK / 2)).toEqual([])
    expect(r.step(PEEK)).toEqual([{ kind: 'hide', cards: [x, y] }])
    expect(r.cards[x]!.state).toBe('down')
    expect(r.tries).toBe(3)
  })

  it('touching a card while a wrong pair shows puts that pair down first; a turned card cannot be turned again', () => {
    const r = new MemoryRound(POOL, seededRandom(2))
    const x = 0
    const y = r.cards.findIndex((c) => c.face !== r.cards[0]!.face)
    r.flip(x)
    r.flip(y)
    const z = r.cards.findIndex((c, i) => i !== x && i !== y && c.state === 'down')
    const ev = r.flip(z)
    expect(ev.map((e) => e.kind)).toEqual(['hide', 'flip'])
    expect(r.flip(z)).toEqual([{ kind: 'ignored', card: z }])
  })

  it('a cleared board adds the time and tries bonus once, and a perfect memory gets three stars', () => {
    const r = new MemoryRound(POOL, seededRandom(4))
    const faces = [...new Set(r.cards.map((c) => c.face))]
    for (const f of faces) {
      const [p, q] = r.cards.flatMap((c, i) => (c.face === f ? [i] : []))
      r.flip(p!)
      r.flip(q!)
    }
    expect(r.cleared).toBe(true)
    expect(r.tries).toBe(PAIRS)
    const before = r.score
    expect(r.finish(60)).toBe(clearBonus(60, PAIRS))
    expect(r.score).toBe(before + clearBonus(60, PAIRS))
    expect(memoryStars(r.score, true)).toBe(3)
    expect(memoryStars(0, false)).toBe(0)
    expect(() => new MemoryRound(['a', 'a', 'b'])).toThrow()
  })
})

describe('임레븐의 간식 찾기', () => {
  it('paw prints point the right way, and say how close', () => {
    expect(dirTo(2, 2, 2, 0)).toBe('n')
    expect(dirTo(2, 2, 4, 0)).toBe('ne')
    expect(dirTo(2, 2, 5, 2)).toBe('e')
    expect(dirTo(0, 0, 3, 3)).toBe('se')
    expect(dirTo(3, 0, 3, 5)).toBe('s')
    expect(dirTo(3, 0, 0, 3)).toBe('sw')
    expect(dirTo(3, 3, 0, 3)).toBe('w')
    expect(dirTo(3, 3, 1, 1)).toBe('nw')
    expect([warmthOf(0, 0, 1, 1), warmthOf(0, 0, 2, 1), warmthOf(0, 0, 5, 0)]).toEqual([3, 2, 1])
    expect(ANGLE.e).toBe(90)
    expect(clueFor(0, 15, 4)).toEqual({ dir: 'se', warmth: 1 })
  })

  it('starts each room with one honest clue at least two squares off', () => {
    for (let seed = 1; seed < 40; seed++) {
      const r = new TreatRound(seededRandom(seed))
      expect(r.clues.size).toBe(1)
      const [cell, clue] = [...r.clues][0]!
      expect(cell).not.toBe(r.treat)
      expect(clue).toEqual(clueFor(cell, r.treat, r.size))
      expect(clue.warmth).toBeLessThanOrEqual(2)
    }
  })

  it('finding the treat scores more with sniffs to spare; running out reveals it; then the next, bigger room', () => {
    const r = new TreatRound(seededRandom(8))
    expect(levelFor(1)).toEqual({ size: 4, sniffs: 5 })
    expect(r.size).toBe(4)
    expect(r.sniff(r.treat)).toEqual({ kind: 'found', cell: r.treat, points: treatPoints(1, 4) })
    expect(r.sniff(0)).toEqual({ kind: 'wait' })
    expect(r.step(TREAT_BETWEEN / 2)).toBe(false)
    expect(r.step(TREAT_BETWEEN)).toBe(true)
    expect(r.level).toBe(2)
    expect(r.size).toBe(5)
    // Waste every sniff.
    const wrong = Array.from({ length: r.cells }, (_, i) => i).filter((i) => i !== r.treat && !r.clues.has(i))
    let last
    for (let k = 0; k < levelFor(2).sniffs; k++) last = r.sniff(wrong[k]!)
    expect(last).toEqual({ kind: 'lost', treat: r.treat })
    expect(r.lost).toBe(1)
    expect(r.sniff(wrong[0]!)).toEqual({ kind: 'wait' })
  })

  it('following the clues finds the treat in nearly every room', () => {
    let found = 0
    let rooms = 0
    for (let seed = 1; seed <= 60; seed++) {
      const r = new TreatRound(seededRandom(seed))
      for (let room = 0; room < 3; room++) {
        rooms++
        while (!r.outcome) {
          // The squares every clue so far agrees with; sniff the first.
          const fits = Array.from({ length: r.cells }, (_, i) => i).filter((i) =>
            !r.clues.has(i) && [...r.clues].every(([c, clue]) => {
              const k = clueFor(c, i, r.size)
              return k.dir === clue.dir && k.warmth === clue.warmth
            }))
          r.sniff(fits[0]!)
        }
        if (r.outcome === 'found') found++
        r.step(TREAT_BETWEEN + 0.01)
      }
    }
    expect(found / rooms).toBeGreaterThan(0.85)
    expect([0, 400, 1000, 1800].map(treatStars)).toEqual([0, 1, 2, 3])
  })
})

describe('포코의 이야기 퍼즐', () => {
  it('every story is told in a few panels, in both languages', () => {
    expect(STORIES.length).toBeGreaterThanOrEqual(STORY_ROUNDS)
    for (const s of STORIES) {
      expect(s.panels.length).toBeGreaterThanOrEqual(3)
      expect(s.panels.length).toBeLessThanOrEqual(4)
      for (const p of s.panels) {
        expect(p.ko.length).toBeGreaterThan(5)
        expect(p.en.length).toBeGreaterThan(5)
      }
    }
  })

  it('never deals a story already in order, and puts the short stories first', () => {
    for (let seed = 1; seed < 50; seed++) {
      const s = scramble(4, seededRandom(seed))
      expect([...s].sort()).toEqual([0, 1, 2, 3])
      expect(s).not.toEqual([0, 1, 2, 3])
    }
    expect(scramble(3, () => 0.999999)).not.toEqual([0, 1, 2])
    const lined = lineUp(STORIES, STORY_ROUNDS, seededRandom(1))
    expect(lined).toHaveLength(STORY_ROUNDS)
    const lengths = lined.map((s) => s.panels.length)
    expect(lengths).toEqual([...lengths].sort())
  })

  it('placing in order is right; a wrong order keeps the right start; a placed panel comes back', () => {
    const r = new StoryRound(STORIES, seededRandom(6))
    const n = r.shown.length
    const at = (panel: number): number => r.shown.indexOf(panel)
    // Undo: place panel 0, take it back.
    expect(r.pick(at(0))).toMatchObject({ kind: 'place', slot: 0 })
    expect(r.pick(at(0))).toEqual({ kind: 'undo', removed: [at(0)] })
    // Wrong: the first right, the rest backwards.
    const wrongOrder = [0, ...Array.from({ length: n - 1 }, (_, k) => n - 1 - k)]
    let last
    for (const p of wrongOrder) last = r.pick(at(p))
    expect(last).toEqual({ kind: 'wrong', kept: 1 })
    expect(r.placed).toEqual([at(0)])
    // Then right.
    for (let p = 1; p < n; p++) last = r.pick(at(p))
    expect(last).toEqual({ kind: 'right', points: storyPoints(n, 1) })
    expect(r.pick(0)).toEqual({ kind: 'wait' })
    expect(r.step(5)).toBe(true)
    expect(r.index).toBe(1)
    expect(r.placed).toEqual([])
  })

  it('telling every story finishes the round with a time bonus', () => {
    const r = new StoryRound(STORIES, seededRandom(12))
    while (!r.finished) {
      for (let p = 0; p < r.shown.length; p++) r.pick(r.shown.indexOf(p))
      r.step(5)
    }
    expect(r.solved).toBe(STORY_ROUNDS)
    expect(r.mistakes).toBe(0)
    const before = r.score
    expect(r.finish(30)).toBe(120)
    expect(r.score).toBe(before + 120)
    expect(storyPoints(4, 99)).toBe(40)
  })
})

describe('요미의 리듬 게임', () => {
  it('the beat grid is the song’s: 82 a minute from 0.445 s', () => {
    const b = beats(0, 10)
    expect(b[0]).toBeCloseTo(SONG.offset, 6)
    expect(b[1]! - b[0]!).toBeCloseTo(60 / SONG.bpm, 6)
    expect(b.every((t) => t >= 0 && t <= 10)).toBe(true)
  })

  it('the chart sits on beats and half-beats, after a lead-in, and ends before the clock', () => {
    const notes = chart(seededRandom(1), 40)
    const half = 30 / SONG.bpm
    expect(notes.length).toBeGreaterThan(30)
    for (const n of notes) {
      const k = (n.time - SONG.offset) / half
      expect(Math.abs(k - Math.round(k))).toBeLessThan(1e-6)
      expect(n.time).toBeGreaterThanOrEqual(2.4 - 1e-9)
      expect(n.time).toBeLessThanOrEqual(40 - 1.2 + 1e-9)
      expect(n.lane).toBeGreaterThanOrEqual(0)
      expect(n.lane).toBeLessThan(LANES)
    }
    expect(notes[0]!.time).toBeGreaterThan(LEAD)
    // Strictly increasing in time.
    for (let i = 1; i < notes.length; i++) expect(notes[i]!.time).toBeGreaterThan(notes[i - 1]!.time)
    expect(chart(seededRandom(1), 40)).toEqual(notes)
  })

  it('judges by how far from the beat, only in the note’s own lane, and misses what goes by', () => {
    const r = new RhythmRound([
      { id: 1, time: 3, lane: 0, hit: null },
      { id: 2, time: 4, lane: 1, hit: null },
      { id: 3, time: 5, lane: 2, hit: null },
    ])
    expect(r.press(1, 3)).toEqual({ kind: 'empty', lane: 1 })
    expect(r.press(0, 3 + WINDOW.perfect / 2)).toMatchObject({ kind: 'hit', judgement: 'perfect', combo: 1 })
    expect(r.press(0, 3)).toEqual({ kind: 'empty', lane: 0 })
    expect(r.press(1, 4 - (WINDOW.perfect + WINDOW.good) / 2)).toMatchObject({ kind: 'hit', judgement: 'good', combo: 2 })
    expect(r.advance(5 + WINDOW.late / 2)).toEqual([])
    expect(r.advance(5 + WINDOW.late + 0.01)).toEqual([{ kind: 'miss', note: 3, lane: 2 }])
    expect(r.combo).toBe(0)
    expect(r.press(2, 5)).toEqual({ kind: 'empty', lane: 2 })
    expect([r.perfect, r.good, r.missed]).toEqual([1, 1, 1])
  })

  it('a perfect round is the most there is, and is three stars', () => {
    const notes = chart(seededRandom(4), 40)
    const r = new RhythmRound(notes.map((n) => ({ ...n })))
    for (const n of r.notes) r.press(n.lane, n.time)
    expect(r.score).toBe(maxScore(notes))
    expect(rhythmStars(r.score, r.max)).toBe(3)
    expect(rhythmStars(0, r.max)).toBe(0)
    expect(r.visible(0).length).toBe(0)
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
