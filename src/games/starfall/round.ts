/**
 * 별똥별 받기 — the rules, with no pictures (EUNGARAGE 2.0, 11-28 fast cut).
 *
 * Stars fall; the catcher walks left and right along the roof and catches
 * them. A plain star is 10, a pink wish-star 50 — and a wish-star pulls: for
 * a few seconds every star drifts towards MOMO (the magnet). Catch star after
 * star and the multiplier climbs (×2 at five in a row, ×3 at ten, up to ×5);
 * one star landing on the roof and it is back to ×1.
 *
 * Rain clouds and little lightning bolts fall too. Walk into one and a heart
 * is gone (and a moment of blinking safety follows); three and the round is
 * over. Everything falls faster and comes thicker as the minute goes on.
 *
 * Units are the pixel screen's (240 × 160). Pure: a seed in, the same round out.
 */
export const FIELD = { w: 240, h: 160, floor: 148 } as const
export const CATCHER = { halfWidth: 13, reach: 22, speed: 150 } as const
export const HEARTS = 3
/** Seconds the catcher blinks, untouchable, after a hit. */
export const SAFE = 1.1
/** Seconds a wish-star's magnet lasts. */
export const MAGNET = 4
/** Sideways pull of the magnet, screen pixels per second. */
export const PULL = 95
export const PACE_END = 2.4
export const SECONDS = 60

export type HazardKind = 'cloud' | 'bolt'
/** Half the width of what each hazard hits with. */
export const HAZARD_HALF: Readonly<Record<HazardKind, number>> = { cloud: 10, bolt: 4 }

export interface FallingStar {
  readonly id: number
  x: number
  y: number
  readonly vy: number
  readonly wish: boolean
}

export interface Hazard {
  readonly id: number
  readonly kind: HazardKind
  x: number
  y: number
  readonly vy: number
}

export type StarfallEvent =
  | { readonly kind: 'catch'; readonly x: number; readonly y: number; readonly points: number; readonly wish: boolean; readonly chain: number; readonly mult: number }
  | { readonly kind: 'miss'; readonly x: number; readonly chain: number }
  | { readonly kind: 'hit'; readonly x: number; readonly y: number; readonly what: HazardKind; readonly hearts: number }
  | { readonly kind: 'over' }

/** The multiplier for `chain` catches in a row (counting the one just made). */
export function multiplier(chain: number): number {
  return Math.min(5, 1 + Math.floor(chain / 5))
}

export function starsFor(score: number): number {
  return score >= 3000 ? 3 : score >= 1400 ? 2 : score >= 300 ? 1 : 0
}

export class StarfallRound {
  readonly #random: () => number
  readonly #length: number
  x: number = FIELD.w / 2
  /** -1, 0 or 1. */
  facing = 1
  vx = 0
  score = 0
  caught = 0
  wishes = 0
  missed = 0
  /** Catches in a row, since the last star that hit the roof. */
  chain = 0
  bestChain = 0
  hearts = HEARTS
  hits = 0
  /** Seconds of magnet left, and of blinking safety. */
  magnet = 0
  safe = 0
  over = false
  stars: FallingStar[] = []
  hazards: Hazard[] = []
  #t = 0
  #next = 0.4
  #nextHazard = 3.2
  #id = 0
  #left = false
  #right = false
  /** Pointer target, when the player steers by finger or mouse. */
  #goal: number | null = null

  constructor(opts: { random?: () => number; seconds?: number } = {}) {
    this.#random = opts.random ?? Math.random
    this.#length = opts.seconds ?? SECONDS
  }

  get time(): number {
    return this.#t
  }

  get mult(): number {
    return multiplier(this.chain)
  }

  control(name: string, down: boolean): void {
    if (name === 'left') this.#left = down
    if (name === 'right') this.#right = down
    if (down) this.#goal = null
  }

  /** Walk towards a point on the floor (a finger, a mouse). */
  aim(x: number | null): void {
    this.#goal = x === null ? null : Math.max(CATCHER.halfWidth, Math.min(FIELD.w - CATCHER.halfWidth, x))
  }

  /** How fast things fall and how often, by how far into the round we are. */
  get pace(): number {
    return 1 + Math.min(this.#t / this.#length, 1) * (PACE_END - 1)
  }

  step(s: number): StarfallEvent[] {
    const out: StarfallEvent[] = []
    if (this.over) return out
    this.#t += s
    this.magnet = Math.max(0, this.magnet - s)
    this.safe = Math.max(0, this.safe - s)
    // Steering: keys win; otherwise walk to the pointer.
    let dir = (this.#right ? 1 : 0) - (this.#left ? 1 : 0)
    if (dir === 0 && this.#goal !== null) {
      const d = this.#goal - this.x
      dir = Math.abs(d) < 2 ? 0 : Math.sign(d)
    }
    this.vx = dir * CATCHER.speed
    if (dir !== 0) this.facing = dir
    this.x = Math.max(CATCHER.halfWidth, Math.min(FIELD.w - CATCHER.halfWidth, this.x + this.vx * s))
    // New stars.
    this.#next -= s
    while (this.#next <= 0) {
      const wish = this.#random() < 0.08
      this.stars.push({
        id: ++this.#id,
        x: 10 + this.#random() * (FIELD.w - 20),
        y: -6,
        vy: (36 + this.#random() * 26) * this.pace * (wish ? 1.2 : 1),
        wish,
      })
      this.#next += (0.8 - this.#random() * 0.3) / this.pace
    }
    // New clouds and bolts: from the third second, then thicker and thicker.
    this.#nextHazard -= s
    while (this.#nextHazard <= 0) {
      const late = Math.min(this.#t / this.#length, 1)
      const kind: HazardKind = this.#random() < 0.35 + 0.25 * late ? 'bolt' : 'cloud'
      this.hazards.push({
        id: ++this.#id,
        kind,
        x: 12 + this.#random() * (FIELD.w - 24),
        y: -8,
        vy: (kind === 'bolt' ? 70 : 40 + this.#random() * 14) * (0.85 + 0.15 * this.pace) * (1 + late * 0.35),
      })
      this.#nextHazard += (2.4 - this.#random() * 0.6) / Math.pow(this.pace, 1.25)
    }
    // Fall, pull, catch, miss.
    const keep: FallingStar[] = []
    for (const st of this.stars) {
      st.y += st.vy * s
      if (this.magnet > 0 && st.y > 0) {
        const d = this.x - st.x
        st.x += Math.sign(d) * Math.min(Math.abs(d), PULL * s)
      }
      const atHands = st.y >= FIELD.floor - CATCHER.reach && st.y <= FIELD.floor - 4
      if (atHands && Math.abs(st.x - this.x) <= CATCHER.halfWidth + 3) {
        this.chain += 1
        this.bestChain = Math.max(this.bestChain, this.chain)
        const mult = multiplier(this.chain)
        const points = (st.wish ? 50 : 10) * mult
        this.score += points
        this.caught += 1
        if (st.wish) {
          this.wishes += 1
          this.magnet = MAGNET
        }
        out.push({ kind: 'catch', x: st.x, y: st.y, points, wish: st.wish, chain: this.chain, mult })
        continue
      }
      if (st.y > FIELD.floor + 4) {
        this.missed += 1
        out.push({ kind: 'miss', x: st.x, chain: this.chain })
        this.chain = 0
        continue
      }
      keep.push(st)
    }
    this.stars = keep
    // Fall and hit: a hazard at the catcher's height and within her width.
    const left: Hazard[] = []
    for (const hz of this.hazards) {
      hz.y += hz.vy * s
      const atBody = hz.y >= FIELD.floor - CATCHER.reach && hz.y <= FIELD.floor - 2
      if (atBody && this.safe <= 0 && Math.abs(hz.x - this.x) <= CATCHER.halfWidth - 2 + HAZARD_HALF[hz.kind]) {
        this.hits += 1
        this.hearts = Math.max(0, this.hearts - 1)
        this.safe = SAFE
        out.push({ kind: 'hit', x: hz.x, y: hz.y, what: hz.kind, hearts: this.hearts })
        if (this.hearts === 0) {
          this.over = true
          out.push({ kind: 'over' })
        }
        continue
      }
      if (hz.y > FIELD.floor + 6) continue
      left.push(hz)
    }
    this.hazards = left
    return out
  }
}
