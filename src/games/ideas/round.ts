/**
 * 모모의 아이디어 모으기 — the rules, with no pictures (EUNGARAGE 2.0, 11-28 fast cut).
 *
 * Ideas pop up over MOMO's desk in nine places: light bulbs (10), stars (20)
 * and now and then a golden idea (50) that does not stay long. Catch them one
 * after another and the combo grows: from 5 in a row every catch counts
 * double. Twelve in a row and it is FEVER — five seconds in which the board
 * floods with bulbs, no clouds come, every catch is ×3, and MOMO's laptop
 * gets one spark of battery back.
 *
 * The laptop has three sparks. A golden idea left to fade costs one; so does
 * every fourth (MISS_EVERY) ordinary idea left to fade, and so does touching the sleepy
 * cloud (which also ends the combo). No sparks left and the round is over.
 * Any idea left to fade ends the combo too.
 *
 * The round gets much faster: ideas come about 2.4 times as often by the end
 * and stay a good deal shorter, so more of them are up at once. Pure: seconds
 * in, a seed in, the same round out.
 */
import type { Random } from '@/games/v2/rand'

export const SLOTS = 9
/** One round, in seconds. */
export const IDEAS_SECONDS = 45

export type IdeaKind = 'bulb' | 'star' | 'big' | 'cloud'

export const POINTS: Readonly<Record<Exclude<IdeaKind, 'cloud'>, number>> = { bulb: 10, star: 20, big: 50 }
/** Seconds between two catches that still count as "in a row". */
export const COMBO_WINDOW = 1.6
/** MOMO's laptop battery: sparks at the start, and the most it holds. */
export const SPARKS = 4
/** Every this many ordinary ideas left to fade costs a spark (a golden one always does). */
export const MISS_EVERY = 4
/** Catches in a row, outside a fever, that start one. */
export const FEVER_AT = 12
export const FEVER_SECONDS = 5
export const FEVER_MULT = 3
/** How fast the round is at its end, against its start. */
export const PACE_END = 2.2

/** How long each kind stays, in seconds, at the start of the round. */
const LIFE: Readonly<Record<IdeaKind, number>> = { bulb: 1.8, star: 1.45, big: 1.15, cloud: 2.4 }
/** A golden idea never stays less than this: missing one costs a spark, so it must stay catchable. */
const BIG_FLOOR = 0.82
/** A fever bulb's stay, and how often they come. */
const FEVER_LIFE = 1.1
const FEVER_EVERY = 0.13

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
  /** Came in a fever: costs nothing if it fades. */
  readonly fever?: boolean
}

export type IdeaEvent =
  | {
    readonly kind: 'catch'; readonly slot: number; readonly what: Exclude<IdeaKind, 'cloud'>; readonly points: number
    readonly combo: number; readonly mult: number; readonly fever: boolean; readonly feverStart: boolean
  }
  | { readonly kind: 'cloud'; readonly slot: number; readonly sparks: number }
  /** An idea gone by itself; `cost` when it took a spark with it. */
  | { readonly kind: 'fade'; readonly slot: number; readonly what: IdeaKind; readonly cost: boolean }
  | { readonly kind: 'empty'; readonly slot: number }
  | { readonly kind: 'spawn'; readonly slot: number; readonly what: IdeaKind }
  | { readonly kind: 'feverEnd' }
  /** The battery is flat: the round is over. */
  | { readonly kind: 'flat' }

/** The combo's own multiplier for `n` in a row (a fever is ×3 over it all). */
export function multiplier(n: number): number {
  return n >= 5 ? 2 : 1
}

export function starsFor(score: number): number {
  return score >= 4000 ? 3 : score >= 1400 ? 2 : score >= 350 ? 1 : 0
}

export class IdeaRound {
  readonly #random: Random
  readonly #length: number
  score = 0
  combo = 0
  bestCombo = 0
  caught = 0
  clouds = 0
  /** Ordinary ideas left to fade, all round. */
  misses = 0
  sparks = SPARKS
  /** Catches in a row towards the next fever. */
  charge = 0
  /** Seconds of fever left; 0 when there is none. */
  fever = 0
  fevers = 0
  over = false
  ideas: Idea[] = []
  #t = 0
  /** When the last catch was, in round seconds. */
  #lastCatch = -Infinity
  #next = 0.3
  #id = 0

  constructor(opts: { random?: Random; seconds?: number } = {}) {
    this.#random = opts.random ?? Math.random
    this.#length = opts.seconds ?? IDEAS_SECONDS
  }

  get time(): number {
    return this.#t
  }

  /** 1 at the start, PACE_END by the end: how often ideas come. */
  get pace(): number {
    return 1 + Math.min(this.#t / this.#length, 1) * (PACE_END - 1)
  }

  get inFever(): boolean {
    return this.fever > 0
  }

  /** The combo, as it stands now: a gap longer than the window has ended it. */
  get liveCombo(): number {
    return this.#t - this.#lastCatch <= COMBO_WINDOW ? this.combo : 0
  }

  /** What a catch is multiplied by right now. */
  get mult(): number {
    return this.inFever ? FEVER_MULT : multiplier(this.liveCombo)
  }

  #breakCombo(): void {
    this.combo = 0
    this.charge = 0
    this.#lastCatch = -Infinity
  }

  /** One spark gone; true when that was the last. */
  #spend(out: IdeaEvent[]): void {
    this.sparks = Math.max(0, this.sparks - 1)
    if (this.sparks === 0 && !this.over) {
      this.over = true
      out.push({ kind: 'flat' })
    }
  }

  step(s: number): IdeaEvent[] {
    const out: IdeaEvent[] = []
    if (this.over) return out
    this.#t += s
    if (this.fever > 0) {
      this.fever = Math.max(0, this.fever - s)
      if (this.fever === 0) out.push({ kind: 'feverEnd' })
    }
    if (this.combo > 0 && this.#t - this.#lastCatch > COMBO_WINDOW) this.#breakCombo()
    for (const idea of this.ideas) idea.left -= s
    for (const idea of this.ideas.filter((i) => i.left <= 0)) {
      let cost = false
      if (idea.kind !== 'cloud' && !idea.fever) {
        this.#breakCombo()
        if (idea.kind === 'big') cost = true
        else {
          this.misses += 1
          cost = this.misses % MISS_EVERY === 0
        }
      }
      out.push({ kind: 'fade', slot: idea.slot, what: idea.kind, cost })
      if (cost) this.#spend(out)
    }
    this.ideas = this.ideas.filter((i) => i.left > 0)
    if (this.over) return out
    this.#next -= s
    while (this.#next <= 0) {
      const free = Array.from({ length: SLOTS }, (_, i) => i).filter((i) => !this.ideas.some((q) => q.slot === i))
      if (free.length > 0) {
        const slot = free[Math.floor(this.#random() * free.length)]!
        const r = this.#random()
        const fever = this.inFever
        // Clouds come a little more often as the round speeds up.
        const cloud = 0.11 + 0.06 * (this.pace - 1) / (PACE_END - 1)
        const kind: IdeaKind = fever
          ? (r < 0.7 ? 'bulb' : 'star')
          : r < 0.54 ? 'bulb' : r < 0.8 ? 'star' : r < 1 - cloud ? 'big' : 'cloud'
        const life = fever ? FEVER_LIFE
          : kind === 'big' ? Math.max(BIG_FLOOR, LIFE.big / Math.pow(this.pace, 0.6))
          : LIFE[kind] / Math.pow(this.pace, 0.75)
        this.ideas.push({ id: ++this.#id, slot, kind, jx: this.#random(), jy: this.#random(), left: life, life, ...(fever ? { fever: true } : {}) })
        out.push({ kind: 'spawn', slot, what: kind })
      }
      this.#next += this.inFever ? FEVER_EVERY : (0.6 - this.#random() * 0.22) / this.pace
    }
    return out
  }

  /** A press on a place. */
  hit(slot: number): IdeaEvent {
    const idea = this.over ? undefined : this.ideas.find((q) => q.slot === slot)
    if (!idea) return { kind: 'empty', slot }
    this.ideas = this.ideas.filter((q) => q !== idea)
    if (idea.kind === 'cloud') {
      this.clouds += 1
      this.#breakCombo()
      const out: IdeaEvent[] = []
      this.#spend(out)
      return { kind: 'cloud', slot, sparks: this.sparks }
    }
    this.combo = this.#t - this.#lastCatch <= COMBO_WINDOW ? this.combo + 1 : 1
    this.#lastCatch = this.#t
    this.bestCombo = Math.max(this.bestCombo, this.combo)
    this.caught += 1
    const fever = this.inFever
    const mult = fever ? FEVER_MULT : multiplier(this.combo)
    const points = POINTS[idea.kind] * mult
    this.score += points
    let feverStart = false
    if (!fever) {
      this.charge += 1
      if (this.charge >= FEVER_AT) {
        feverStart = true
        this.charge = 0
        this.fever = FEVER_SECONDS
        this.fevers += 1
        this.sparks = Math.min(SPARKS, this.sparks + 1)
        // The sleepy clouds blow away; the next bulb comes at once.
        this.ideas = this.ideas.filter((q) => q.kind !== 'cloud')
        this.#next = 0
      }
    }
    return { kind: 'catch', slot, what: idea.kind, points, combo: this.combo, mult, fever, feverStart }
  }
}
