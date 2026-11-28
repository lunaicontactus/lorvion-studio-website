/**
 * 포코의 이야기 퍼즐 — the rules, with no pictures (EUNGARAGE 2.0, fun pass 11-28).
 *
 * A short story's scene cards, shuffled. Tap them in the order they happen:
 * a right tap puts the card in the next place at once, a wrong one costs the
 * round clock WRONG_MS and breaks the streak. From the third story on, POKO
 * slips in one dramatic twist he made up — it is not part of the story, and
 * tapping it costs TWIST_MS.
 *
 * Every story has its own countdown, shorter story by story, while the
 * stories get longer (three, then four, then five scenes). Let one run out
 * and a heart goes; three and the round is over ('caught'). The stories keep
 * coming until the clock or the hearts are gone.
 *
 * A story told with no mistakes is PERFECT: a bonus, and the streak grows,
 * and the streak multiplies every point (×1, ×1.5, ×2 … up to ×3; FEVER from
 * three in a row).
 *
 * Pure: a seed in, the same stories in the same shuffles out.
 */
import { shuffled, type Random } from '@/games/v2/rand'

export const STORY_SECONDS = 90
export const HEARTS = 3
/** How long a finished (or flopped) story stays on show. */
export const BETWEEN = 0.9
/** A real scene out of order: this much off the round clock. */
export const WRONG_MS = 2000
/** POKO's twist tapped: more. */
export const TWIST_MS = 3000
export const TAP_POINTS = 10
export const PANEL_POINTS = 25
/** For every whole second left on the story's own countdown. */
export const SECOND_POINTS = 10
export const PERFECT_BONUS = 50
/** The story (0-based) from which POKO adds a twist. */
export const TWIST_FROM = 2
/** Perfect stories in a row that make FEVER. */
export const FEVER_STREAK = 3

/** Three scenes for the first two stories, four for the next three, then five. */
export function panelsFor(n: number): number {
  return n < 2 ? 3 : n < 5 ? 4 : 5
}

/** The story's own countdown, in seconds: shorter every story. */
export function limitFor(n: number): number {
  return Math.max(8, 15 - n)
}

/** The multiplier for a streak of perfect stories already told. */
export function multiplier(streak: number): number {
  return Math.min(3, 1 + 0.5 * Math.max(0, streak))
}

export function starsFor(score: number): number {
  return score >= 5000 ? 3 : score >= 2000 ? 2 : score >= 600 ? 1 : 0
}

/** A shuffle of 0…n-1 that is never already in order. */
export function scramble(n: number, random: Random): number[] {
  for (let i = 0; i < 8; i++) {
    const s = shuffled(Array.from({ length: n }, (_, k) => k), random)
    if (s.some((v, k) => v !== k)) return s
  }
  // Eight sorted shuffles in a row is a broken random; turn it round.
  return Array.from({ length: n }, (_, k) => n - 1 - k)
}

export interface Who {
  readonly who: string
}

export interface StoryLike {
  readonly panels: readonly Who[]
}

/** The shown card that is POKO's twist. */
export const TWIST = -1

export type StoryEvent =
  | { readonly kind: 'place'; readonly at: number; readonly slot: number; readonly points: number }
  | { readonly kind: 'wrong'; readonly at: number; readonly cost: number }
  | { readonly kind: 'twist'; readonly at: number; readonly cost: number }
  | { readonly kind: 'solved'; readonly at: number; readonly points: number; readonly perfect: boolean; readonly mult: number; readonly seconds: number }
  | { readonly kind: 'wait' }

export type StoryStep =
  | { readonly kind: 'none' }
  | { readonly kind: 'timeout'; readonly hearts: number }
  | { readonly kind: 'dealt' }
  | { readonly kind: 'over' }

export class StoryRound<T extends StoryLike = StoryLike, W extends Who = Who> {
  readonly #random: Random
  readonly #stories: readonly T[]
  readonly #twists: readonly W[]
  readonly #queues = new Map<number, T[]>()
  /** Which story of the round this is, from 0. */
  index = 0
  story: T
  /** POKO's twist in this story, if he added one. */
  twist: W | null = null
  /** What is shown, in shown order: a panel index, or TWIST. */
  shown: number[] = []
  /** What has been placed, in order: indices into `shown`. */
  placed: number[] = []
  /** The story's own countdown, seconds. */
  left = 0
  limit = 0
  hearts = HEARTS
  score = 0
  /** Mistakes in this story. */
  slips = 0
  mistakes = 0
  twistsDodged = 0
  twistsTaken = 0
  streak = 0
  bestStreak = 0
  solved = 0
  perfects = 0
  flops = 0
  between = 0
  outcome: 'solved' | 'flop' | null = null
  over = false
  /** POKO's twist was tapped in this story. */
  twistHit = false

  constructor(stories: readonly T[], twists: readonly W[] = [], random: Random = Math.random) {
    this.#random = random
    this.#stories = stories
    this.#twists = twists
    this.story = this.#draw(0)
    this.#deal()
  }

  get mult(): number {
    return multiplier(this.streak)
  }

  get fever(): boolean {
    return this.streak >= FEVER_STREAK
  }

  /** Cards in this story, the twist included. */
  get cards(): number {
    return this.shown.length
  }

  /** A story of the length the n-th one should be, none repeated until all of that length are told. */
  #draw(n: number): T {
    const want = panelsFor(n)
    const sized = this.#stories.filter((s) => s.panels.length === want)
    const pool = sized.length ? sized : this.#stories
    let q = this.#queues.get(want)
    if (!q || !q.length) {
      q = shuffled(pool, this.#random)
      // Never the same story twice running across a refill.
      if (q.length > 1 && q[0] === this.story) q.push(q.shift()!)
      this.#queues.set(want, q)
    }
    return q.shift()!
  }

  #deal(): void {
    const s = this.story
    const order = scramble(s.panels.length, this.#random)
    this.twist = null
    if (this.index >= TWIST_FROM && this.#twists.length) {
      const cast = new Set(s.panels.map((x) => x.who))
      const fits = this.#twists.filter((t) => !cast.has(t.who))
      if (fits.length) {
        this.twist = fits[Math.floor(this.#random() * fits.length)]!
        order.splice(Math.floor(this.#random() * (order.length + 1)), 0, TWIST)
      }
    }
    this.shown = order
    this.placed = []
    this.slips = 0
    this.twistHit = false
    this.limit = limitFor(this.index)
    this.left = this.limit
    this.between = 0
    this.outcome = null
  }

  /** The shown position of the next scene to place. */
  get want(): number {
    return this.shown.indexOf(this.placed.length)
  }

  #slip(): void {
    this.slips += 1
    this.mistakes += 1
    this.streak = 0
  }

  /** Touch the card shown at `at` (0-based). */
  pick(at: number): StoryEvent {
    if (this.outcome || this.over) return { kind: 'wait' }
    if (at < 0 || at >= this.shown.length || this.placed.includes(at)) return { kind: 'wait' }
    const card = this.shown[at]!
    if (card === TWIST && this.twistHit) return { kind: 'wait' }
    if (card === TWIST) {
      this.#slip()
      this.twistsTaken += 1
      this.twistHit = true
      return { kind: 'twist', at, cost: TWIST_MS }
    }
    if (card !== this.placed.length) {
      this.#slip()
      return { kind: 'wrong', at, cost: WRONG_MS }
    }
    this.placed.push(at)
    const mult = this.mult
    if (this.placed.length < this.story.panels.length) {
      const points = Math.round(TAP_POINTS * mult)
      this.score += points
      return { kind: 'place', at, slot: this.placed.length - 1, points }
    }
    // The last scene: the story is told.
    const perfect = this.slips === 0
    const seconds = Math.max(0, Math.floor(this.left))
    const base = TAP_POINTS + PANEL_POINTS * this.story.panels.length + SECOND_POINTS * seconds + (perfect ? PERFECT_BONUS : 0)
    const points = Math.round(base * mult)
    this.score += points
    this.solved += 1
    if (this.twist && !this.twistHit) this.twistsDodged += 1
    if (perfect) {
      this.perfects += 1
      this.streak += 1
      this.bestStreak = Math.max(this.bestStreak, this.streak)
    }
    this.outcome = 'solved'
    this.between = BETWEEN
    return { kind: 'solved', at, points, perfect, mult, seconds }
  }

  /** Time passes on the story's own countdown, and between stories. */
  step(s: number): StoryStep {
    if (this.over) return { kind: 'none' }
    if (!this.outcome) {
      this.left -= s
      if (this.left > 0) return { kind: 'none' }
      this.left = 0
      this.hearts -= 1
      this.flops += 1
      this.streak = 0
      this.outcome = 'flop'
      this.between = BETWEEN + 0.5
      if (this.hearts <= 0) {
        this.over = true
        return { kind: 'over' }
      }
      return { kind: 'timeout', hearts: this.hearts }
    }
    this.between -= s
    if (this.between > 0) return { kind: 'none' }
    this.index += 1
    this.story = this.#draw(this.index)
    this.#deal()
    return { kind: 'dealt' }
  }
}
