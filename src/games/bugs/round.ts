/**
 * 김로드의 버그 잡기 — the rules, with no pictures (EUNGARAGE 2.0, 11-28 fast cut).
 *
 * Nine little screens and three hearts. Bugs pop up for a moment: squash one
 * and it is points. A runner bug (blue) does not wait — leave it a moment and
 * it hops to another screen, once, before it gets away. Now and then a boss
 * bug (big, crowned) turns up: it takes three quick taps. Working code
 * (green) and NUNU's build badge (yellow) pop up too — tap either and a heart
 * is gone; let a boss get away and so is one. No hearts and the round is over.
 *
 * Squash eight in a row with no slip (no wrong tap, nothing let go) and it is
 * BUILD PASSED: a bonus, every bug on screen squashed at once, and from then
 * on the streak's multiplier goes up (×2, then ×3 at sixteen).
 *
 * Much faster towards the end: things come about 2.4 times as often and stay
 * on screen a good deal shorter. Pure: time in seconds, a seed in, the same
 * round out.
 */
export const CELLS = 9
export const HEARTS = 3
/** Clean squashes in a row for a BUILD PASSED. */
export const PASS_AT = 8
export const PASS_BONUS = 50
export const BOSS_HP = 3
/** How fast the round is at its end, against its start. */
export const PACE_END = 2.4
/** A screen that was just emptied stays empty this long, so a double tap never lands on what comes next. */
export const COOL = 0.28

export type Kind = 'bug' | 'runner' | 'boss' | 'code' | 'build'

export const POINTS: Readonly<Record<'bug' | 'runner' | 'boss', number>> = { bug: 10, runner: 20, boss: 60 }

export interface Pop {
  readonly id: number
  cell: number
  readonly kind: Kind
  /** Seconds left on screen. */
  left: number
  /** Taps a boss still needs. */
  hp?: number
  /** A runner that has already hopped once. */
  hopped?: boolean
}

export type BugEvent =
  | { readonly kind: 'squash'; readonly cell: number; readonly what: 'bug' | 'runner' | 'boss'; readonly points: number; readonly streak: number; readonly mult: number }
  /** A boss hit, not yet down. */
  | { readonly kind: 'hit'; readonly cell: number; readonly hp: number }
  | { readonly kind: 'oops'; readonly cell: number; readonly what: Kind; readonly hearts: number }
  | { readonly kind: 'pass'; readonly bonus: number; readonly cells: readonly number[]; readonly points: number }
  | { readonly kind: 'hop'; readonly from: number; readonly cell: number }
  | { readonly kind: 'escape'; readonly cell: number; readonly what: Kind; readonly hearts: number; readonly cost: boolean }
  | { readonly kind: 'crash' }
  | { readonly kind: 'empty'; readonly cell: number }

/** The streak's multiplier: ×1, ×2 from the first BUILD PASSED, ×3 from the second. */
export function multiplier(streak: number): number {
  return 1 + Math.min(2, Math.floor(streak / PASS_AT))
}

export function starsFor(score: number): number {
  return score >= 2400 ? 3 : score >= 800 ? 2 : score >= 150 ? 1 : 0
}

export class BugRound {
  readonly #random: () => number
  score = 0
  streak = 0
  bestStreak = 0
  squashed = 0
  mistakes = 0
  escaped = 0
  bosses = 0
  passes = 0
  hearts = HEARTS
  over = false
  pops: Pop[] = []
  #t = 0
  #next = 0.45
  #id = 0
  #bossAt = 12
  /** The streak at which the next BUILD PASSED comes. */
  #nextPass = PASS_AT
  /** Round time until which each screen stays empty. */
  #cool: number[] = Array.from({ length: CELLS }, () => 0)
  readonly #length: number

  constructor(opts: { random?: () => number; seconds?: number } = {}) {
    this.#random = opts.random ?? Math.random
    this.#length = opts.seconds ?? 45
  }

  get time(): number {
    return this.#t
  }

  /** 1 at the start, PACE_END by the end. */
  get pace(): number {
    return 1 + Math.min(this.#t / this.#length, 1) * (PACE_END - 1)
  }

  #free(): number[] {
    return Array.from({ length: CELLS }, (_, i) => i).filter((i) => this.#cool[i]! <= this.#t && !this.pops.some((p) => p.cell === i))
  }

  #breakStreak(): void {
    this.streak = 0
    this.#nextPass = PASS_AT
  }

  #lose(): number {
    this.hearts = Math.max(0, this.hearts - 1)
    if (this.hearts === 0) this.over = true
    return this.hearts
  }

  #life(kind: Kind): number {
    const k = Math.pow(this.pace, 0.85)
    switch (kind) {
      case 'bug': return (1.4 - this.#random() * 0.3) / k
      // A runner sits only a moment before it hops (and then a moment more).
      case 'runner': return 0.75 / k
      case 'boss': return Math.max(1.5, 2.6 / k)
      default: return (1.6 - this.#random() * 0.3) / k
    }
  }

  step(s: number): BugEvent[] {
    const out: BugEvent[] = []
    if (this.over) return out
    this.#t += s
    for (const p of this.pops) p.left -= s
    for (const p of this.pops.filter((q) => q.left <= 0)) {
      // A runner's first time out: it hops to another free screen.
      if (p.kind === 'runner' && !p.hopped) {
        const free = this.#free().filter((c) => c !== p.cell)
        if (free.length > 0) {
          const from = p.cell
          this.#cool[from] = this.#t + COOL
          p.cell = free[Math.floor(this.#random() * free.length)]!
          p.hopped = true
          p.left = 0.62 / Math.pow(this.pace, 0.85)
          out.push({ kind: 'hop', from, cell: p.cell })
          continue
        }
      }
      if (p.kind === 'bug' || p.kind === 'runner' || p.kind === 'boss') {
        this.escaped += 1
        this.#breakStreak()
        const cost = p.kind === 'boss'
        out.push({ kind: 'escape', cell: p.cell, what: p.kind, hearts: cost ? this.#lose() : this.hearts, cost })
        if (this.over) out.push({ kind: 'crash' })
      }
      this.#cool[p.cell] = this.#t + COOL * 0.5
    }
    this.pops = this.pops.filter((p) => p.left > 0)
    if (this.over) return out
    this.#next -= s
    while (this.#next <= 0) {
      const free = this.#free()
      if (free.length > 0) {
        const cell = free[Math.floor(this.#random() * free.length)]!
        const r = this.#random()
        const late = Math.min(this.#t / this.#length, 1)
        // Decoys grow a little as the round goes on; runners from the sixth second.
        const code = 0.17 + 0.06 * late
        const build = 0.07 + 0.04 * late
        const runner = this.#t < 6 ? 0 : 0.16 + 0.08 * late
        let kind: Kind = r < code ? 'code' : r < code + build ? 'build' : r < code + build + runner ? 'runner' : 'bug'
        if (this.#t >= this.#bossAt && !this.pops.some((p) => p.kind === 'boss')) {
          kind = 'boss'
          this.#bossAt = this.#t + 7 + this.#random() * 5
        }
        this.pops.push({ id: ++this.#id, cell, kind, left: this.#life(kind), ...(kind === 'boss' ? { hp: BOSS_HP } : {}) })
      }
      this.#next += (0.6 - this.#random() * 0.2) / this.pace
    }
    return out
  }

  /** A squash for points, at the streak as it is after it. */
  #squash(p: Pop): BugEvent & { kind: 'squash' } {
    this.streak += 1
    this.bestStreak = Math.max(this.bestStreak, this.streak)
    this.squashed += 1
    const what = p.kind as 'bug' | 'runner' | 'boss'
    if (what === 'boss') this.bosses += 1
    const mult = multiplier(this.streak - 1)
    const points = POINTS[what] * mult
    this.score += points
    this.#cool[p.cell] = this.#t + COOL
    return { kind: 'squash', cell: p.cell, what, points, streak: this.streak, mult }
  }

  /**
   * A press on a cell. Returns what it did; a BUILD PASSED it set off comes
   * second, with every bug it squashed besides.
   */
  hit(cell: number): BugEvent[] {
    const p = this.over ? undefined : this.pops.find((q) => q.cell === cell)
    if (!p) return [{ kind: 'empty', cell }]
    if (p.kind === 'boss' && (p.hp ?? 1) > 1) {
      p.hp = (p.hp ?? 1) - 1
      // Each hit holds it a moment longer, so three quick taps always do it.
      p.left = Math.max(p.left, 0.45)
      return [{ kind: 'hit', cell, hp: p.hp }]
    }
    this.pops = this.pops.filter((q) => q !== p)
    if (p.kind === 'code' || p.kind === 'build') {
      this.#breakStreak()
      this.mistakes += 1
      this.#cool[cell] = this.#t + COOL
      const hearts = this.#lose()
      const out: BugEvent[] = [{ kind: 'oops', cell, what: p.kind, hearts }]
      if (this.over) out.push({ kind: 'crash' })
      return out
    }
    const out: BugEvent[] = [this.#squash(p)]
    if (this.streak >= this.#nextPass) {
      this.passes += 1
      const bonus = PASS_BONUS * multiplier(this.streak - 1)
      this.score += bonus
      // Every bug on screen goes with it (a boss too); the decoys stay.
      const swept = this.pops.filter((q) => q.kind === 'bug' || q.kind === 'runner' || q.kind === 'boss')
      this.pops = this.pops.filter((q) => !swept.includes(q))
      let points = bonus
      for (const q of swept) {
        const ev = this.#squash(q)
        points += ev.points
      }
      this.#nextPass = (Math.floor(this.streak / PASS_AT) + 1) * PASS_AT
      out.push({ kind: 'pass', bonus, cells: swept.map((q) => q.cell), points })
    }
    return out
  }
}
