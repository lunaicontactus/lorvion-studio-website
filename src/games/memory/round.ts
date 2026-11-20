/**
 * 루키의 짝 맞추기 — the rules, with no pictures (EUNGARAGE 2.0).
 *
 * RUKI's research cards, face down: eight pairs. Turn two over; the same
 * picture is a pair and stays up, a different one turns back over after a
 * moment (or at once, when the next card is touched). Pairs in a row are
 * worth more. Finish the board and what is left of the clock and how few
 * tries it took both come in as a bonus.
 *
 * Pure: a seed in, the same board out. Time is handed in by `step`.
 */
import { shuffled, type Random } from '@/games/v2/rand'

export const PAIRS = 8
export const MEMORY_SECONDS = 90
/** How long a wrong pair stays face up, in seconds. */
export const PEEK = 0.9
export const PAIR_POINTS = 100
export const STREAK_BONUS = 25

export type CardState = 'down' | 'up' | 'done'

export interface Card {
  readonly face: string
  state: CardState
}

export type MemoryEvent =
  | { readonly kind: 'flip'; readonly card: number }
  | { readonly kind: 'pair'; readonly cards: readonly [number, number]; readonly points: number; readonly streak: number }
  | { readonly kind: 'miss'; readonly cards: readonly [number, number] }
  | { readonly kind: 'hide'; readonly cards: readonly [number, number] }
  | { readonly kind: 'ignored'; readonly card: number }

/** The bonus for a cleared board: seconds left, and tries under 24. */
export function clearBonus(secondsLeft: number, tries: number): number {
  return Math.max(0, Math.floor(secondsLeft)) * 5 + Math.max(0, 24 - tries) * 15
}

export function starsFor(score: number, cleared: boolean): number {
  if (!cleared) return score >= 500 ? 1 : 0
  return score >= 1450 ? 3 : score >= 1100 ? 2 : 1
}

/** Eight faces from the pool, each twice, shuffled. */
export function deal(pool: readonly string[], random: Random): Card[] {
  const faces = shuffled(pool, random).slice(0, PAIRS)
  return shuffled([...faces, ...faces], random).map((face) => ({ face, state: 'down' as CardState }))
}

export class MemoryRound {
  readonly cards: Card[]
  score = 0
  tries = 0
  pairs = 0
  streak = 0
  bestStreak = 0
  /** The first card of a try, while it waits for the second. */
  #first: number | null = null
  /** A wrong pair still showing, and for how much longer. */
  #wrong: { cards: [number, number]; left: number } | null = null

  constructor(pool: readonly string[], random: Random = Math.random) {
    if (new Set(pool).size < PAIRS) throw new Error(`memory: need ${PAIRS} different faces`)
    this.cards = deal(pool, random)
  }

  get cleared(): boolean {
    return this.pairs === PAIRS
  }

  /** Put a wrong pair back face down. */
  #hideWrong(out: MemoryEvent[]): void {
    if (!this.#wrong) return
    const [a, b] = this.#wrong.cards
    this.cards[a]!.state = 'down'
    this.cards[b]!.state = 'down'
    out.push({ kind: 'hide', cards: [a, b] })
    this.#wrong = null
  }

  /** Touch a card. Returns everything that happened, in order. */
  flip(i: number): MemoryEvent[] {
    const out: MemoryEvent[] = []
    const card = this.cards[i]
    if (!card || this.cleared) return [{ kind: 'ignored', card: i }]
    // A wrong pair still up goes down the moment the player moves on.
    if (this.#wrong) {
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
      this.streak += 1
      this.bestStreak = Math.max(this.bestStreak, this.streak)
      const points = PAIR_POINTS + STREAK_BONUS * (this.streak - 1)
      this.score += points
      out.push({ kind: 'pair', cards: [a, i], points, streak: this.streak })
    } else {
      this.streak = 0
      this.#wrong = { cards: [a, i], left: PEEK }
      out.push({ kind: 'miss', cards: [a, i] })
    }
    return out
  }

  step(s: number): MemoryEvent[] {
    const out: MemoryEvent[] = []
    if (this.#wrong) {
      this.#wrong.left -= s
      if (this.#wrong.left <= 0) this.#hideWrong(out)
    }
    return out
  }

  /** The board is clear: add the bonus once, and say what it was. */
  finish(secondsLeft: number): number {
    if (!this.cleared) return 0
    const bonus = clearBonus(secondsLeft, this.tries)
    this.score += bonus
    return bonus
  }
}
