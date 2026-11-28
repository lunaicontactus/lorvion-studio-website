/**
 * 임레븐의 간식 찾기 — the rules, with no pictures (EUNGARAGE 2.0, fun pass 11-28).
 *
 * REVEN hides a treat; every square sniffed that is not it shows her paw
 * prints, more prints the closer (three: right next to it, two: nearly, one:
 * far). Only three prints point the way; two and one only say how far. Each
 * sniff also says whether it was warmer or colder than the print before.
 * One clue is on the floor to begin with.
 *
 * Treat after treat until the clock is done, each with fewer sniffs than the
 * one before (and a bigger floor). Run out of sniffs on a treat and a heart
 * goes; three and the round is over ('caught').
 *
 * REVEN's own twist: prints getting colder three in a row (the last print,
 * then two sniffs each farther off) and she pounces, and moves the treat to
 * a square next to where it was. Every print on the floor is then an old
 * one — still about where the treat *was*.
 *
 * A quick find is worth more (×2 inside FAST, ×1.5 inside QUICK), and treats
 * found in a row build a streak that multiplies too (FEVER from three).
 *
 * Pure: a seed in, the same rooms out.
 */
import type { Random } from '@/games/v2/rand'

export const TREAT_SECONDS = 60
export const HEARTS = 3
/** How long a found (or lost) treat stays on show before the next. */
export const BETWEEN = 1.1
/**
 * Sniffs colder in a row that make REVEN pounce. Two, so that with the
 * floor's last print they are three prints getting colder in a row. (Three
 * sniffs were tried: the bots found the treat first and REVEN pounced about
 * once in ten rounds — a twist nobody would ever see.)
 */
export const COLD_RUN = 2
/** Found within this many seconds: ×2. */
export const FAST = 4
/** Within this many: ×1.5. */
export const QUICK = 8
/** Treats found in a row that make FEVER. */
export const FEVER_STREAK = 3

export type Dir = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'
/** Degrees clockwise from up, for turning a paw print. */
export const ANGLE: Readonly<Record<Dir, number>> = { n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315 }

export interface Clue {
  /** Which way the prints point; none when the treat is far (one faint print). */
  readonly dir: Dir | null
  /** 3 next to it, 2 nearly, 1 far. */
  readonly warmth: 1 | 2 | 3
}

export interface Level {
  readonly size: number
  readonly sniffs: number
}

/** Treat by treat: a bigger floor, and fewer sniffs. */
export function levelFor(n: number): Level {
  const size = n <= 1 ? 5 : n <= 3 ? 6 : 7
  const sniffs = n <= 1 ? 6 : n <= 6 ? 5 : n <= 9 ? 4 : 3
  return { size, sniffs }
}

/** Which way from one square to another, on a grid with y going down. */
export function dirTo(fx: number, fy: number, tx: number, ty: number): Dir {
  const dx = tx - fx
  const dy = ty - fy
  // Eight ways, by the angle; ties go to the straight direction.
  const a = (Math.atan2(dx, -dy) * 180) / Math.PI
  const k = ((Math.round(a / 45) % 8) + 8) % 8
  return (['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const)[k]!
}

export function warmthOf(fx: number, fy: number, tx: number, ty: number): 1 | 2 | 3 {
  const d = Math.max(Math.abs(tx - fx), Math.abs(ty - fy))
  return d <= 1 ? 3 : d === 2 ? 2 : 1
}

/** Squares apart, counting diagonals as one (a king's move). */
export function distance(a: number, b: number, size: number): number {
  return Math.max(Math.abs((a % size) - (b % size)), Math.abs(Math.floor(a / size) - Math.floor(b / size)))
}

/** Straight-line distance, squared: finer than `distance`, for warmer and colder. */
export function reach(a: number, b: number, size: number): number {
  const dx = (a % size) - (b % size)
  const dy = Math.floor(a / size) - Math.floor(b / size)
  return dx * dx + dy * dy
}

export function clueFor(from: number, treat: number, size: number): Clue {
  const fx = from % size
  const fy = Math.floor(from / size)
  const tx = treat % size
  const ty = Math.floor(treat / size)
  const warmth = warmthOf(fx, fy, tx, ty)
  return { dir: warmth === 3 ? dirTo(fx, fy, tx, ty) : null, warmth }
}

export type Trend = 'warmer' | 'colder' | 'same'

export type TreatEvent =
  | { readonly kind: 'clue'; readonly cell: number; readonly clue: Clue; readonly trend: Trend; readonly cold: number }
  | { readonly kind: 'pounce'; readonly cell: number; readonly clue: Clue }
  | { readonly kind: 'found'; readonly cell: number; readonly points: number; readonly speed: number; readonly streak: number }
  | { readonly kind: 'lost'; readonly treat: number; readonly hearts: number }
  | { readonly kind: 'again'; readonly cell: number }
  | { readonly kind: 'wait' }

/** ×2 quick, ×1.5 fairly quick, ×1 otherwise. */
export function speedFor(seconds: number): number {
  return seconds <= FAST ? 2 : seconds <= QUICK ? 1.5 : 1
}

/** For treats already found in a row: ×1, ×1.25 … up to ×2. */
export function streakMult(streak: number): number {
  return 1 + 0.25 * Math.min(4, Math.max(0, streak))
}

export function pointsFor(level: number, sniffsLeft: number, seconds = QUICK + 1, streak = 0): number {
  return Math.round((100 + 40 * sniffsLeft + 20 * (level - 1)) * speedFor(seconds) * streakMult(streak))
}

export function starsFor(score: number): number {
  return score >= 8000 ? 3 : score >= 3500 ? 2 : score >= 300 ? 1 : 0
}

export class TreatRound {
  readonly #random: Random
  level = 0
  size = 4
  sniffs = 0
  /** The sniffs this treat began with. */
  budget = 0
  treat = 0
  score = 0
  found = 0
  lost = 0
  hearts = HEARTS
  streak = 0
  bestStreak = 0
  pounces = 0
  /** Seconds since this treat was hidden (only while hunting). */
  elapsed = 0
  /** Sniffs colder in a row so far. */
  cold = 0
  /** Clues showing on the floor, by square. */
  clues = new Map<number, Clue>()
  /** The squares whose prints are from before REVEN moved the treat. */
  stale = new Set<number>()
  /** The treat is done (found or lost) and the next comes after BETWEEN. */
  between = 0
  /** How the last treat ended, while it is on show. */
  outcome: 'found' | 'lost' | null = null
  /** No hearts left. */
  over = false
  #last = 0

  constructor(random: Random = Math.random) {
    this.#random = random
    this.next()
  }

  get cells(): number {
    return this.size * this.size
  }

  get fever(): boolean {
    return this.streak >= FEVER_STREAK
  }

  /** The next treat: a new floor, the treat hidden, one clue to start. */
  next(): void {
    this.level += 1
    const lv = levelFor(this.level)
    this.size = lv.size
    this.sniffs = lv.sniffs
    this.budget = lv.sniffs
    this.clues = new Map()
    this.stale = new Set()
    this.outcome = null
    this.between = 0
    this.elapsed = 0
    this.cold = 0
    const n = lv.size * lv.size
    this.treat = Math.floor(this.#random() * n)
    // The first clue is at least two squares away, so it is a clue.
    const far = Array.from({ length: n }, (_, i) => i).filter((i) => distance(i, this.treat, lv.size) >= 2)
    const start = far[Math.floor(this.#random() * far.length)] ?? (this.treat + 1) % n
    this.clues.set(start, clueFor(start, this.treat, lv.size))
    this.#last = reach(start, this.treat, lv.size)
  }

  /** REVEN moves the treat to a square next to it that has not been sniffed. */
  #pounce(): void {
    const near = Array.from({ length: this.cells }, (_, i) => i).filter((i) => distance(i, this.treat, this.size) === 1 && !this.clues.has(i))
    if (near.length) this.treat = near[Math.floor(this.#random() * near.length)]!
    for (const c of this.clues.keys()) this.stale.add(c)
    this.pounces += 1
    this.cold = 0
  }

  /** Sniff a square. */
  sniff(cell: number): TreatEvent {
    if (this.outcome || this.over) return { kind: 'wait' }
    if (cell < 0 || cell >= this.cells || this.clues.has(cell)) return { kind: 'again', cell }
    this.sniffs -= 1
    if (cell === this.treat) {
      const speed = speedFor(this.elapsed)
      const streak = this.streak
      const points = pointsFor(this.level, this.sniffs, this.elapsed, streak)
      this.score += points
      this.found += 1
      this.streak += 1
      this.bestStreak = Math.max(this.bestStreak, this.streak)
      this.outcome = 'found'
      this.between = BETWEEN
      return { kind: 'found', cell, points, speed, streak: this.streak }
    }
    const clue = clueFor(cell, this.treat, this.size)
    this.clues.set(cell, clue)
    if (this.sniffs <= 0) {
      this.lost += 1
      this.hearts -= 1
      this.streak = 0
      this.outcome = 'lost'
      this.between = BETWEEN + 0.4
      if (this.hearts <= 0) this.over = true
      return { kind: 'lost', treat: this.treat, hearts: this.hearts }
    }
    const d = reach(cell, this.treat, this.size)
    const trend: Trend = d > this.#last ? 'colder' : d < this.#last ? 'warmer' : 'same'
    if (trend === 'colder') this.cold += 1
    if (trend === 'warmer') this.cold = 0
    this.#last = d
    if (this.cold >= COLD_RUN) {
      this.#pounce()
      this.#last = reach(cell, this.treat, this.size)
      return { kind: 'pounce', cell, clue }
    }
    return { kind: 'clue', cell, clue, trend, cold: this.cold }
  }

  /** Time passes; returns true when a new treat has been hidden. */
  step(s: number): boolean {
    if (this.over) return false
    if (!this.outcome) {
      this.elapsed += s
      return false
    }
    this.between -= s
    if (this.between > 0) return false
    this.next()
    return true
  }
}
