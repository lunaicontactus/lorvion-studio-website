/**
 * 임레븐의 간식 찾기 — the rules, with no pictures (EUNGARAGE 2.0).
 *
 * REVEN has hidden a treat somewhere in the room. Every spot the player
 * sniffs that is not the treat shows REVEN's paw prints instead: they point
 * the way to the treat, and the more prints, the closer it is (three: right
 * next to it, two: nearly, one: still far). One clue is on the floor to
 * begin with. A few sniffs per room; find it with sniffs to spare for more
 * points, run out and REVEN finds it herself. Then the next, bigger room,
 * until the clock is done.
 *
 * Pure: a seed in, the same rooms out.
 */
import type { Random } from '@/games/v2/rand'

export const TREAT_SECONDS = 60
/** How long a found (or lost) treat stays on show before the next room. */
export const BETWEEN = 1.3

export type Dir = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'
/** Degrees clockwise from up, for turning a paw print. */
export const ANGLE: Readonly<Record<Dir, number>> = { n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315 }

export interface Clue {
  readonly dir: Dir
  /** 3 next to it, 2 nearly, 1 far. */
  readonly warmth: 1 | 2 | 3
}

export interface Level {
  readonly size: number
  readonly sniffs: number
}

/** Room by room: a bigger floor, a sniff or so more. */
export function levelFor(n: number): Level {
  if (n <= 1) return { size: 4, sniffs: 5 }
  if (n === 2) return { size: 5, sniffs: 6 }
  return { size: 6, sniffs: 7 }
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

export function clueFor(from: number, treat: number, size: number): Clue {
  const fx = from % size
  const fy = Math.floor(from / size)
  const tx = treat % size
  const ty = Math.floor(treat / size)
  return { dir: dirTo(fx, fy, tx, ty), warmth: warmthOf(fx, fy, tx, ty) }
}

export type TreatEvent =
  | { readonly kind: 'clue'; readonly cell: number; readonly clue: Clue }
  | { readonly kind: 'found'; readonly cell: number; readonly points: number }
  | { readonly kind: 'lost'; readonly treat: number }
  | { readonly kind: 'again'; readonly cell: number }
  | { readonly kind: 'wait' }

export function pointsFor(level: number, sniffsLeft: number): number {
  return 100 + 30 * sniffsLeft + 20 * (level - 1)
}

export function starsFor(score: number): number {
  return score >= 1800 ? 3 : score >= 1000 ? 2 : score >= 400 ? 1 : 0
}

export class TreatRound {
  readonly #random: Random
  level = 0
  size = 4
  sniffs = 0
  treat = 0
  score = 0
  found = 0
  lost = 0
  /** Clues showing on the floor, by square. */
  clues = new Map<number, Clue>()
  /** The room is done (found or lost) and the next comes after BETWEEN. */
  between = 0
  /** How the last room ended, while it is on show. */
  outcome: 'found' | 'lost' | null = null

  constructor(random: Random = Math.random) {
    this.#random = random
    this.next()
  }

  get cells(): number {
    return this.size * this.size
  }

  /** Into the next room: a new floor, the treat hidden, one clue to start. */
  next(): void {
    this.level += 1
    const lv = levelFor(this.level)
    this.size = lv.size
    this.sniffs = lv.sniffs
    this.clues = new Map()
    this.outcome = null
    this.between = 0
    const n = lv.size * lv.size
    this.treat = Math.floor(this.#random() * n)
    // The first clue is at least two squares away, so it is a clue.
    const far = Array.from({ length: n }, (_, i) => i).filter((i) => {
      const d = Math.max(Math.abs((i % lv.size) - (this.treat % lv.size)), Math.abs(Math.floor(i / lv.size) - Math.floor(this.treat / lv.size)))
      return d >= 2
    })
    const start = far[Math.floor(this.#random() * far.length)] ?? (this.treat + 1) % n
    this.clues.set(start, clueFor(start, this.treat, lv.size))
  }

  /** Sniff a square. */
  sniff(cell: number): TreatEvent {
    if (this.outcome) return { kind: 'wait' }
    if (cell < 0 || cell >= this.cells || this.clues.has(cell)) return { kind: 'again', cell }
    this.sniffs -= 1
    if (cell === this.treat) {
      const points = pointsFor(this.level, this.sniffs)
      this.score += points
      this.found += 1
      this.outcome = 'found'
      this.between = BETWEEN
      return { kind: 'found', cell, points }
    }
    const clue = clueFor(cell, this.treat, this.size)
    this.clues.set(cell, clue)
    if (this.sniffs <= 0) {
      this.lost += 1
      this.outcome = 'lost'
      this.between = BETWEEN
      return { kind: 'lost', treat: this.treat }
    }
    return { kind: 'clue', cell, clue }
  }

  /** Time passes; returns true when a new room has begun. */
  step(s: number): boolean {
    if (!this.outcome) return false
    this.between -= s
    if (this.between > 0) return false
    this.next()
    return true
  }
}
