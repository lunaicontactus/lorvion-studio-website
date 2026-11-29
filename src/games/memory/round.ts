/**
 * 루키의 짝 맞추기 — the rules, with no pictures (EUNGARAGE 2.0).
 *
 * RUKI's research cards, in stages inside one timed round: 12 cards, then
 * 16, then 20 for every stage after. Each stage opens with a short peek —
 * every card face up for a moment, a little shorter each stage — and then
 * they all turn face down. Turn two over; the same picture is a pair and
 * stays up, a different one turns back over (at once, when the next card is
 * touched) and costs a second off the clock.
 *
 * Pairs in a row multiply: ×2 from the second, ×3 from the fourth.
 * Clearing a stage is a bonus (bigger for a quick stage) and the next deal.
 *
 * The researcher reshuffles her notes: from stage 2, every second wrong pair
 * makes RUKI swap two face-down cards — one of the two just seen, and one
 * other — and the screen shows the two cards travelling, so it can be
 * followed. While they move, no card can be turned.
 *
 * The round ends on the clock. Three stars need stage 3.
 *
 * Pure: a seed in, the same boards out. Time is handed in by `step`.
 */
import { shuffled, type Random } from '@/games/v2/rand'

export const MEMORY_SECONDS = 70
/** Cards on the table at a stage: 12, 16, then 20 for good. */
export function cardsFor(stage: number): number {
  return stage <= 1 ? 12 : stage === 2 ? 16 : 20
}
/** Columns of the table at a stage (3×4, 4×4, 5×4). */
export function colsFor(stage: number): number {
  return cardsFor(stage) === 20 ? 5 : 4
}
/** The most pairs any stage asks for: the pool needs this many faces. */
export const MAX_PAIRS = 10
/** How long the opening peek lasts at a stage, in seconds: 1.2, 1.0, 0.85, then 0.7. */
export function peekFor(stage: number): number {
  return stage <= 1 ? 1.2 : stage === 2 ? 1.0 : stage === 3 ? 0.85 : 0.7
}
/** How long a wrong pair stays face up, in seconds. */
export const PEEK = 0.8
/** A wrong pair's cost, in milliseconds off the round's clock. */
export const WRONG_MS = 1000
export const PAIR_POINTS = 100
/** Wrong pairs per reshuffle, from stage 2. */
export const SWAP_EVERY = 2
/** How long RUKI's two cards take to change places, in seconds (no turning meanwhile). */
export const SWAP_TIME = 0.7
/** The pause between a cleared stage and the next deal, in seconds. */
export const BETWEEN = 1.1

/** The pairs-in-a-row multiplier: ×1, ×2 from the second, ×3 from the fourth. */
export function multiplier(streak: number): number {
  return streak >= 4 ? 3 : streak >= 2 ? 2 : 1
}

/** A cleared stage: 150 a stage, and 10 a second under par (2.5 s a pair). */
export function stageBonus(stage: number, seconds: number, pairs: number): number {
  return 150 * stage + Math.max(0, Math.floor(pairs * 2.5 - seconds)) * 10
}

/**
 * Stars, by score and by the stage reached. 1★ is a decent first stage;
 * 2★ is the second stage under way; 3★ needs stage 3 and the points of a
 * player who kept streaks going (see test/arcade-crew.test.ts for the bot).
 */
export const STARS = { one: 600, two: 1800, three: 4000 } as const
export function starsFor(score: number, stage: number): number {
  if (stage >= 3 && score >= STARS.three) return 3
  if (score >= STARS.two) return 2
  if (score >= STARS.one) return 1
  return 0
}

export type CardState = 'down' | 'up' | 'done'

export interface Card {
  face: string
  state: CardState
}

export type Phase = 'peek' | 'play' | 'swap' | 'clear'

export type MemoryEvent =
  | { readonly kind: 'flip'; readonly card: number }
  | { readonly kind: 'pair'; readonly cards: readonly [number, number]; readonly points: number; readonly streak: number; readonly mult: number }
  | { readonly kind: 'miss'; readonly cards: readonly [number, number]; readonly swapNext: boolean }
  | { readonly kind: 'hide'; readonly cards: readonly [number, number] }
  | { readonly kind: 'swap'; readonly cards: readonly [number, number] }
  | { readonly kind: 'swapEnd' }
  | { readonly kind: 'peekEnd' }
  | { readonly kind: 'stage'; readonly stage: number; readonly bonus: number }
  | { readonly kind: 'deal'; readonly stage: number }
  | { readonly kind: 'ignored'; readonly card: number }

/** `pairs` faces from the pool, each twice, shuffled. */
export function deal(pool: readonly string[], random: Random, pairs: number = cardsFor(1) / 2): Card[] {
  const faces = shuffled(pool, random).slice(0, pairs)
  return shuffled([...faces, ...faces], random).map((face) => ({ face, state: 'up' as CardState }))
}

export class MemoryRound {
  cards: Card[] = []
  stage = 0
  phase: Phase = 'peek'
  score = 0
  /** Every try, every stage. */
  tries = 0
  /** Pairs on this stage's table. */
  pairs = 0
  /** Pairs in the whole round. */
  found = 0
  misses = 0
  streak = 0
  bestStreak = 0
  swaps = 0
  /** Stages cleared. */
  cleared = 0
  readonly #pool: readonly string[]
  readonly #random: Random
  /** What is left of the peek, the swap or the pause. */
  #timer = 0
  /** Seconds spent on this stage's table, after its peek. */
  #stageTime = 0
  /** Wrong pairs on this stage's table. */
  #wrongs = 0
  #first: number | null = null
  #wrong: { cards: [number, number]; left: number; swap: boolean } | null = null

  constructor(pool: readonly string[], random: Random = Math.random) {
    if (new Set(pool).size < MAX_PAIRS) throw new Error(`memory: need ${MAX_PAIRS} different faces`)
    this.#pool = pool
    this.#random = random
    this.#deal()
  }

  get total(): number {
    return this.cards.length / 2
  }

  get cols(): number {
    return colsFor(this.stage)
  }

  get mult(): number {
    return multiplier(this.streak)
  }

  #deal(): void {
    this.stage += 1
    this.cards = deal(this.#pool, this.#random, cardsFor(this.stage) / 2)
    this.pairs = 0
    this.#wrongs = 0
    this.#stageTime = 0
    this.#first = null
    this.#wrong = null
    this.phase = 'peek'
    this.#timer = peekFor(this.stage)
  }

  /** Put a wrong pair back face down; RUKI may then move a card. */
  #hideWrong(out: MemoryEvent[]): void {
    if (!this.#wrong) return
    const { cards: [a, b], swap } = this.#wrong
    this.cards[a]!.state = 'down'
    this.cards[b]!.state = 'down'
    out.push({ kind: 'hide', cards: [a, b] })
    this.#wrong = null
    if (swap) this.#swap(this.#random() < 0.5 ? a : b, out)
  }

  /** One of the cards just seen changes places with another face-down card. */
  #swap(seen: number, out: MemoryEvent[]): void {
    const others = this.cards.flatMap((c, i) => (c.state === 'down' && i !== seen && c.face !== this.cards[seen]!.face ? [i] : []))
    if (others.length === 0) return
    const other = others[Math.floor(this.#random() * others.length)]!
    const a = this.cards[seen]!
    const b = this.cards[other]!
    ;[a.face, b.face] = [b.face, a.face]
    this.swaps += 1
    this.phase = 'swap'
    this.#timer = SWAP_TIME
    out.push({ kind: 'swap', cards: [seen, other] })
  }

  /** Touch a card. Returns everything that happened, in order. */
  flip(i: number): MemoryEvent[] {
    const out: MemoryEvent[] = []
    const card = this.cards[i]
    if (!card || this.phase !== 'play') return [{ kind: 'ignored', card: i }]
    if (this.#wrong) {
      // A reshuffle is coming: the wrong pair stays up for its full moment.
      if (this.#wrong.swap) return [{ kind: 'ignored', card: i }]
      // Otherwise it goes down the moment the player moves on.
      const showing = this.#wrong.cards.includes(i)
      this.#hideWrong(out)
      if (showing) return out
    }
    if (card.state !== 'down') return [...out, { kind: 'ignored', card: i }]
    card.state = 'up'
    out.push({ kind: 'flip', card: i })
    if (this.#first === null) {
      this.#first = i
      return out
    }
    const a = this.#first
    this.#first = null
    this.tries += 1
    if (this.cards[a]!.face === card.face) {
      this.cards[a]!.state = 'done'
      card.state = 'done'
      this.pairs += 1
      this.found += 1
      this.streak += 1
      this.bestStreak = Math.max(this.bestStreak, this.streak)
      const mult = multiplier(this.streak)
      const points = PAIR_POINTS * mult
      this.score += points
      out.push({ kind: 'pair', cards: [a, i], points, streak: this.streak, mult })
      if (this.pairs === this.total) {
        const bonus = stageBonus(this.stage, this.#stageTime, this.total)
        this.score += bonus
        this.cleared += 1
        this.phase = 'clear'
        this.#timer = BETWEEN
        out.push({ kind: 'stage', stage: this.stage, bonus })
      }
    } else {
      this.streak = 0
      this.misses += 1
      this.#wrongs += 1
      const swap = this.stage >= 2 && this.#wrongs % SWAP_EVERY === 0
      this.#wrong = { cards: [a, i], left: PEEK, swap }
      out.push({ kind: 'miss', cards: [a, i], swapNext: swap })
    }
    return out
  }

  step(s: number): MemoryEvent[] {
    const out: MemoryEvent[] = []
    if (this.phase === 'play') {
      this.#stageTime += s
      if (this.#wrong) {
        this.#wrong.left -= s
        if (this.#wrong.left <= 0) this.#hideWrong(out)
      }
      return out
    }
    this.#timer -= s
    if (this.#timer > 0) return out
    if (this.phase === 'peek') {
      for (const c of this.cards) c.state = 'down'
      this.phase = 'play'
      out.push({ kind: 'peekEnd' })
    } else if (this.phase === 'swap') {
      this.phase = 'play'
      out.push({ kind: 'swapEnd' })
    } else if (this.phase === 'clear') {
      this.#deal()
      out.push({ kind: 'deal', stage: this.stage })
    }
    return out
  }
}
