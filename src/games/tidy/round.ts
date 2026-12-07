/**
 * 모모의 차고 정리 대작전 — the rules, with no pictures (EUNGARAGE 2.0, 12-07).
 *
 * MOMO has left the garage in a mess. Each wave puts a pile of things on the floor — game-making
 * tools, star stickers, cassettes, ribbons, game packs — and a row of boxes, one for each kind.
 * Every thing put in its own box scores, and things put away right one after another build a combo
 * that multiplies the points (×2 from 5, ×3 from 10, FEVER ×4 from 20). A thing put in the wrong box
 * stays on the floor, the combo is gone and the round loses two seconds. A clear floor is a wave
 * done: a bonus, and the next wave has more things, and from the third wave every kind has a box.
 *
 * REVEN's twist (from wave 2): now and then she slinks in and, unless she is shooed in time, knocks
 * something already put away back onto the floor (or, with nothing put away yet, nudges a thing on
 * the floor). Shooing her is worth a little bonus.
 *
 * Nothing here depends on music or on how many frames are drawn: a sort is judged by which thing
 * went into which box, and time only matters for the round's length and REVEN's visits, both
 * counted in seconds the runner hands over (`step`).
 *
 * Pure: a seed in, the same garage out.
 */
import type { Random } from '@/games/v2/rand'

export const TIDY_SECONDS = 60
/** Every kind of thing, in the order of their boxes. */
export const KINDS = ['tool', 'sticker', 'cassette', 'ribbon', 'pack'] as const
export type Kind = (typeof KINDS)[number]
/** Colours a thing can come in (only the picture changes; the box is by kind). */
export const TINTS = 4
/** Points for a thing put away, before the combo. */
export const POINTS = 10
/** A floor cleared: this many points times the wave's number. */
export const WAVE_BONUS = 40
/** Shooing REVEN before she knocks anything over. */
export const SHOO_BONUS = 30
/** Seconds off the round for a thing put in the wrong box. */
export const WRONG_PENALTY = 2
/** How long a cleared floor shows MOMO's happy dance before the next pile. */
export const BETWEEN = 1.4
/** How long REVEN is on show before she knocks something over. */
export const REVEN_WARN = 1.8
/** Seconds between REVEN's visits (a random length in this range, from the wave she first comes). */
export const REVEN_GAP: readonly [number, number] = [8, 12]
/** The first wave REVEN comes in. */
export const REVEN_FROM = 2
/** Places on the floor: a grid of COLS × ROWS, one thing per place. */
export const COLS = 4
export const ROWS = 3
export const PLACES = COLS * ROWS

export interface Thing {
  readonly id: number
  readonly kind: Kind
  readonly tint: number
  /** Which place on the floor (0 … PLACES − 1). */
  place: number
}

export interface Wave {
  /** The kinds that have a box this wave, in box order. */
  readonly kinds: readonly Kind[]
  /** How many things are on the floor at the start. */
  readonly things: number
}

/** Wave by wave: more boxes (3, 4, then all 5), then more things (6, 8, 10, then 12). */
export function waveFor(n: number): Wave {
  const boxes = Math.min(KINDS.length, n + 2)
  const things = Math.min(PLACES, 4 + n * 2)
  return { kinds: KINDS.slice(0, boxes), things }
}

/** The combo's multiplier: ×1, ×2 from 5, ×3 from 10, ×4 (FEVER) from 20 in a row. */
export function multiplier(combo: number): number {
  return combo >= 20 ? 4 : combo >= 10 ? 3 : combo >= 5 ? 2 : 1
}

/**
 * Nought to three stars for a score. Bots (test/tidy.test.ts, 40 rounds each, median): a novice
 * (1.6 s a thing, 15 % wrong) 620 → ★, a casual player (1.1 s, 8 %) 1470 → ★★, a good one (0.8 s,
 * 4 %) 2500 → ★★★.
 */
export function starsFor(score: number): number {
  return score >= 2400 ? 3 : score >= 1200 ? 2 : score >= 400 ? 1 : 0
}

export type SortEvent =
  | { readonly kind: 'right'; readonly thing: Thing; readonly box: number; readonly points: number; readonly combo: number; readonly mult: number; readonly cleared: boolean; readonly bonus: number }
  | { readonly kind: 'wrong'; readonly thing: Thing; readonly box: number; readonly right: number }
  | { readonly kind: 'none' }

export type RevenEvent =
  | { readonly kind: 'arrive' }
  | { readonly kind: 'knock'; readonly thing: Thing; readonly from: number }
  | { readonly kind: 'nudge'; readonly thing: Thing }
  | { readonly kind: 'leave' }

export class TidyRound {
  readonly #random: Random
  /** The wave being played (1-based). */
  wave = 0
  kinds: readonly Kind[] = []
  /** What is on the floor now. */
  floor: Thing[] = []
  /** What has been put away this wave, box by box (an index into `kinds`). */
  boxes: Thing[][] = []
  score = 0
  combo = 0
  bestCombo = 0
  sorted = 0
  wrong = 0
  waves = 0
  shooed = 0
  knocked = 0
  /** Seconds of MOMO's dance left before the next pile (0: playing). */
  between = 0
  /** REVEN: seconds until she comes (when away) or until she knocks (when here). */
  reven: 'away' | 'here' = 'away'
  revenIn = 0
  #next = 1

  constructor(random: Random) {
    this.#random = random
    this.#deal(1)
  }

  /** Which box a kind goes in this wave (−1: none this wave). */
  boxOf(kind: Kind): number {
    return this.kinds.indexOf(kind)
  }

  #pick<T>(xs: readonly T[]): T {
    return xs[Math.floor(this.#random() * xs.length)]!
  }

  /** Free places on the floor, in a random order. */
  #free(): number[] {
    const used = new Set(this.floor.map((t) => t.place))
    const free = Array.from({ length: PLACES }, (_, i) => i).filter((i) => !used.has(i))
    for (let i = free.length - 1; i > 0; i--) {
      const j = Math.floor(this.#random() * (i + 1))
      ;[free[i], free[j]] = [free[j]!, free[i]!]
    }
    return free
  }

  #deal(n: number): void {
    this.wave = n
    const w = waveFor(n)
    this.kinds = w.kinds
    this.boxes = w.kinds.map(() => [])
    this.floor = []
    // Every kind with a box comes at least once; the rest at random.
    const kinds: Kind[] = [...w.kinds]
    while (kinds.length < w.things) kinds.push(this.#pick(w.kinds))
    const places = this.#free()
    for (const kind of kinds) {
      this.floor.push({ id: this.#next++, kind, tint: Math.floor(this.#random() * TINTS), place: places.pop()! })
    }
    if (n >= REVEN_FROM && this.reven === 'away' && this.revenIn <= 0) this.revenIn = this.#gap()
  }

  #gap(): number {
    const [a, b] = REVEN_GAP
    return a + this.#random() * (b - a)
  }

  /** Put the thing with this id in box `box`. */
  sort(id: number, box: number): SortEvent {
    if (this.between > 0) return { kind: 'none' }
    const thing = this.floor.find((t) => t.id === id)
    if (!thing || box < 0 || box >= this.kinds.length) return { kind: 'none' }
    const right = this.boxOf(thing.kind)
    if (box !== right) {
      this.combo = 0
      this.wrong++
      return { kind: 'wrong', thing, box, right }
    }
    this.floor = this.floor.filter((t) => t !== thing)
    this.boxes[box]!.push(thing)
    this.combo++
    this.bestCombo = Math.max(this.bestCombo, this.combo)
    this.sorted++
    const mult = multiplier(this.combo)
    const points = POINTS * mult
    this.score += points
    let bonus = 0
    const cleared = this.floor.length === 0
    if (cleared) {
      bonus = WAVE_BONUS * this.wave
      this.score += bonus
      this.waves++
      this.between = BETWEEN
      // REVEN does not knock over a tidy garage: she goes, and comes back to the next pile.
      if (this.reven === 'here') this.reven = 'away'
      this.revenIn = this.wave + 1 >= REVEN_FROM ? this.#gap() : 0
    }
    return { kind: 'right', thing, box, points, combo: this.combo, mult, cleared, bonus }
  }

  /** The player shooed REVEN. True when she was there to shoo. */
  shoo(): boolean {
    if (this.reven !== 'here' || this.between > 0) return false
    this.reven = 'away'
    this.revenIn = this.#gap()
    this.shooed++
    this.score += SHOO_BONUS
    return true
  }

  /**
   * `s` seconds go by. Returns what REVEN did, if anything, and whether a new pile came (the floor
   * then holds the next wave's things).
   */
  step(s: number): { reven: RevenEvent | null; dealt: boolean } {
    if (this.between > 0) {
      this.between -= s
      if (this.between <= 0) {
        this.between = 0
        this.#deal(this.wave + 1)
        return { reven: null, dealt: true }
      }
      return { reven: null, dealt: false }
    }
    if (this.wave < REVEN_FROM || this.revenIn <= 0) return { reven: null, dealt: false }
    this.revenIn -= s
    if (this.revenIn > 0) return { reven: null, dealt: false }
    if (this.reven === 'away') {
      this.reven = 'here'
      this.revenIn = REVEN_WARN
      return { reven: { kind: 'arrive' }, dealt: false }
    }
    // She was not shooed in time.
    this.reven = 'away'
    this.revenIn = this.#gap()
    const full = this.boxes.map((b, i) => [b, i] as const).filter(([b]) => b.length > 0)
    const free = this.#free()
    if (full.length && free.length) {
      const [box, from] = this.#pick(full)
      const thing = box.pop()!
      thing.place = free[0]!
      this.floor.push(thing)
      this.sorted--
      this.knocked++
      this.combo = 0
      return { reven: { kind: 'knock', thing, from }, dealt: false }
    }
    if (this.floor.length && free.length) {
      const thing = this.#pick(this.floor)
      thing.place = free[0]!
      return { reven: { kind: 'nudge', thing }, dealt: false }
    }
    return { reven: { kind: 'leave' }, dealt: false }
  }
}
