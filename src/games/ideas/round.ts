/**
 * 모모의 아이디어 모으기 — the rules, with no pictures (EUNGARAGE 2.0).
 *
 * Ideas pop up over MOMO's desk in nine places: light bulbs (10), stars (20)
 * and now and then a big golden idea (50) that does not stay long. Catch them
 * one after another without a long gap and the combo grows: from 5 in a row
 * every catch counts double, from 10 in a row triple. A sleepy cloud drifts
 * in too — touch it and the combo is gone, and a little score with it.
 *
 * Faster and busier towards the end of the round. Pure: seconds in, a seed
 * in, the same round out.
 */
import type { Random } from '@/games/v2/rand'

export const SLOTS = 9
/** One round, in seconds. */
export const IDEAS_SECONDS = 45

export type IdeaKind = 'bulb' | 'star' | 'big' | 'cloud'

export const POINTS: Readonly<Record<Exclude<IdeaKind, 'cloud'>, number>> = { bulb: 10, star: 20, big: 50 }
/** What a sleepy cloud costs. */
export const CLOUD_COST = 15
/** Seconds between two catches that still count as "in a row". */
export const COMBO_WINDOW = 2

/** How long each kind stays, in seconds, before the round speeds up. */
const LIFE: Readonly<Record<IdeaKind, number>> = { bulb: 1.9, star: 1.5, big: 1.15, cloud: 2.3 }

export interface Idea {
  readonly id: number
  readonly slot: number
  readonly kind: IdeaKind
  /** Where in its place, 0–1 each way, so the field does not look like a grid. */
  readonly jx: number
  readonly jy: number
  /** Seconds it has left, and had in all. */
  left: number
  readonly life: number
}

export type IdeaEvent =
  | { readonly kind: 'catch'; readonly slot: number; readonly what: Exclude<IdeaKind, 'cloud'>; readonly points: number; readonly combo: number; readonly mult: number }
  | { readonly kind: 'cloud'; readonly slot: number; readonly points: number }
  | { readonly kind: 'fade'; readonly slot: number; readonly what: IdeaKind }
  | { readonly kind: 'empty'; readonly slot: number }
  | { readonly kind: 'spawn'; readonly slot: number; readonly what: IdeaKind }

/** The multiplier for a combo of `n` in a row. */
export function multiplier(n: number): number {
  return n >= 10 ? 3 : n >= 5 ? 2 : 1
}

export function starsFor(score: number): number {
  return score >= 2000 ? 3 : score >= 1000 ? 2 : score >= 300 ? 1 : 0
}

export class IdeaRound {
  readonly #random: Random
  readonly #length: number
  score = 0
  combo = 0
  bestCombo = 0
  caught = 0
  clouds = 0
  ideas: Idea[] = []
  #t = 0
  /** When the last catch was, in round seconds. */
  #lastCatch = -Infinity
  #next = 0.35
  #id = 0

  constructor(opts: { random?: Random; seconds?: number } = {}) {
    this.#random = opts.random ?? Math.random
    this.#length = opts.seconds ?? 45
  }

  get time(): number {
    return this.#t
  }

  /** 1 at the start, 1.7 by the end. */
  get pace(): number {
    return 1 + Math.min(this.#t / this.#length, 1) * 0.7
  }

  /** The combo, as it stands now: a gap longer than the window has ended it. */
  get liveCombo(): number {
    return this.#t - this.#lastCatch <= COMBO_WINDOW ? this.combo : 0
  }

  step(s: number): IdeaEvent[] {
    const out: IdeaEvent[] = []
    this.#t += s
    if (this.combo > 0 && this.#t - this.#lastCatch > COMBO_WINDOW) this.combo = 0
    for (const idea of this.ideas) idea.left -= s
    for (const idea of this.ideas) if (idea.left <= 0) out.push({ kind: 'fade', slot: idea.slot, what: idea.kind })
    this.ideas = this.ideas.filter((i) => i.left > 0)
    this.#next -= s
    while (this.#next <= 0) {
      const free = Array.from({ length: SLOTS }, (_, i) => i).filter((i) => !this.ideas.some((q) => q.slot === i))
      if (free.length > 0) {
        const slot = free[Math.floor(this.#random() * free.length)]!
        const r = this.#random()
        const kind: IdeaKind = r < 0.54 ? 'bulb' : r < 0.8 ? 'star' : r < 0.87 ? 'big' : 'cloud'
        const life = LIFE[kind] / Math.sqrt(this.pace)
        this.ideas.push({ id: ++this.#id, slot, kind, jx: this.#random(), jy: this.#random(), left: life, life })
        out.push({ kind: 'spawn', slot, what: kind })
      }
      this.#next += (0.62 - this.#random() * 0.22) / this.pace
    }
    return out
  }

  /** A press on a place. */
  hit(slot: number): IdeaEvent {
    const idea = this.ideas.find((q) => q.slot === slot)
    if (!idea) return { kind: 'empty', slot }
    this.ideas = this.ideas.filter((q) => q !== idea)
    if (idea.kind === 'cloud') {
      this.clouds += 1
      this.combo = 0
      this.#lastCatch = -Infinity
      const before = this.score
      this.score = Math.max(0, this.score - CLOUD_COST)
      return { kind: 'cloud', slot, points: this.score - before }
    }
    this.combo = this.#t - this.#lastCatch <= COMBO_WINDOW ? this.combo + 1 : 1
    this.#lastCatch = this.#t
    this.bestCombo = Math.max(this.bestCombo, this.combo)
    this.caught += 1
    const mult = multiplier(this.combo)
    const points = POINTS[idea.kind] * mult
    this.score += points
    return { kind: 'catch', slot, what: idea.kind, points, combo: this.combo, mult }
  }
}
