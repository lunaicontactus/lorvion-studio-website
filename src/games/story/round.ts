/**
 * 포코의 이야기 퍼즐 — the rules, with no pictures (EUNGARAGE 2.0).
 *
 * A short story's panels, shuffled. Touch them in the order they happen:
 * each touch puts that panel in the next empty place, and touching a placed
 * panel takes it back (with any after it). When every place is filled the
 * story is checked: right, and it is points and the next story; wrong, and
 * the panels that were already in the right place stay, the rest come back,
 * and the story is worth a little less. Several stories, the first ones
 * shorter; whatever is left of the clock at the end is a bonus.
 *
 * Pure: a seed in, the same stories in the same shuffles out.
 */
import { shuffled, type Random } from '@/games/v2/rand'

export const STORY_SECONDS = 90
export const STORY_ROUNDS = 5
/** How long a finished story stays on show. */
export const BETWEEN = 1.2
export const PANEL_POINTS = 50
export const MISTAKE_COST = 20

export interface StoryLike {
  readonly panels: readonly unknown[]
}

export type StoryEvent =
  | { readonly kind: 'place'; readonly panel: number; readonly slot: number }
  | { readonly kind: 'undo'; readonly removed: readonly number[] }
  | { readonly kind: 'right'; readonly points: number }
  | { readonly kind: 'wrong'; readonly kept: number }
  | { readonly kind: 'wait' }

export function pointsFor(panels: number, mistakes: number): number {
  return Math.max(40, PANEL_POINTS * panels - MISTAKE_COST * mistakes)
}

export function starsFor(score: number): number {
  return score >= 900 ? 3 : score >= 650 ? 2 : score >= 300 ? 1 : 0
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

/** The stories for a round: the short ones first, then the long. */
export function lineUp<T extends StoryLike>(stories: readonly T[], rounds: number, random: Random): T[] {
  const mixed = shuffled(stories, random)
  const short = mixed.filter((s) => s.panels.length <= 3)
  const long = mixed.filter((s) => s.panels.length > 3)
  return [...short, ...long].slice(0, rounds)
}

export class StoryRound<T extends StoryLike = StoryLike> {
  readonly #random: Random
  readonly stories: T[]
  index = 0
  /** What is shown, in shown order: each an index into the story's panels. */
  shown: number[] = []
  /** What has been placed, in order: indices into `shown`. */
  placed: number[] = []
  score = 0
  mistakes = 0
  #roundMistakes = 0
  solved = 0
  between = 0

  constructor(stories: readonly T[], random: Random = Math.random, rounds = STORY_ROUNDS) {
    this.#random = random
    this.stories = lineUp(stories, rounds, random)
    this.#deal()
  }

  get story(): T | undefined {
    return this.stories[this.index]
  }

  get finished(): boolean {
    return this.index >= this.stories.length
  }

  #deal(): void {
    const s = this.story
    this.shown = s ? scramble(s.panels.length, this.#random) : []
    this.placed = []
    this.#roundMistakes = 0
    this.between = 0
  }

  /** Touch the panel shown at `at` (0-based). */
  pick(at: number): StoryEvent {
    if (this.between > 0 || this.finished) return { kind: 'wait' }
    if (at < 0 || at >= this.shown.length) return { kind: 'wait' }
    const where = this.placed.indexOf(at)
    if (where >= 0) {
      const removed = this.placed.slice(where)
      this.placed = this.placed.slice(0, where)
      return { kind: 'undo', removed }
    }
    this.placed.push(at)
    if (this.placed.length < this.shown.length) return { kind: 'place', panel: at, slot: this.placed.length - 1 }
    // Every place filled: is it the story?
    const order = this.placed.map((p) => this.shown[p]!)
    if (order.every((v, k) => v === k)) {
      const points = pointsFor(order.length, this.#roundMistakes)
      this.score += points
      this.solved += 1
      this.between = 0.0001 + BETWEEN
      return { kind: 'right', points }
    }
    this.mistakes += 1
    this.#roundMistakes += 1
    let kept = 0
    while (kept < order.length && order[kept] === kept) kept++
    this.placed = this.placed.slice(0, kept)
    return { kind: 'wrong', kept }
  }

  /** Time passes; returns true when the next story has been dealt. */
  step(s: number): boolean {
    if (this.between <= 0) return false
    this.between -= s
    if (this.between > 0) return false
    this.between = 0
    this.index += 1
    this.#deal()
    return true
  }

  /** Every story told: the clock's leftover as a bonus, once. */
  finish(secondsLeft: number): number {
    if (!this.finished) return 0
    const bonus = Math.max(0, Math.floor(secondsLeft)) * 4
    this.score += bonus
    return bonus
  }
}
