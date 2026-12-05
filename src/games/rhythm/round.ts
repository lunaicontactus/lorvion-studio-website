/**
 * 요미의 리듬 게임 — the rules, with no sound and no pictures (EUNGARAGE 2.0).
 *
 * The song is YOMI's own (11-30): "Dokkaebi Desk Morning", made for the
 * crew in July and never played on the site until now — it used to be the
 * garage's track, so the game sounded like the room it was played in. Its
 * beat was measured off the file itself: 91.49 beats a minute, the first at
 * 0.295 s (onset-strength comb over the whole track, refined to ±0.01 BPM;
 * the same measure reads the garage's song as 82.00 and 0.465 against its
 * known 0.445, so 20 ms is taken off; the two halves of the song agree to
 * 9 ms). Every note sits on one of those beats or exactly between two, in
 * three lanes.
 *
 * The chart builds up: every other beat, then every beat, then half-beats,
 * then — later — chords (two lanes at once). The notes fall faster as the
 * song goes on. Then YOMI's headphones drop: three bars where every half
 * beat is a note and they fall much faster. Get through it for a bonus,
 * twice as much with no miss.
 *
 * PERFECT, GOOD or MISS by how far from the beat. A combo multiplies
 * (×2 from 8, ×3 from 20, ×4 — FEVER — from 40). A life gauge drains on
 * every MISS and on presses with no note near, and fills a little on every
 * hit; empty, and the round is over.
 *
 * Timing is judged against the song's own clock (./clock.ts), which is the
 * audio's playback position when there is audio and real time when the sound
 * is off: the notes fall to the line on the beat either way, at any frame
 * rate, so it plays the same in silence and on a slow machine.
 *
 * Pure: a seed in, the same chart out.
 */
import type { Random } from '@/games/v2/rand'

export const RHYTHM_SECONDS = 60
export const LANES = 3
export const SONG = { src: '/assets/audio/music/desk_morning.m4a', bpm: 91.49, offset: 0.295 } as const
const PERIOD = 60 / SONG.bpm
/** How early a note appears above the line, in seconds, at the start (the slowest fall). */
export const LEAD = 1.7
/** …at the very end of the round. */
export const LEAD_END = 1.1
/** …inside the headphone drop. */
export const LEAD_DROP = 0.8
/**
 * The windows, in seconds either side of the beat. A press past `good` (up to `late`) is a MISS.
 * A note nobody pressed is called missed once the song is `gone` past it — as it leaves the screen
 * (12-05; it was `late`): a press made in time can reach a busy page late (a phone's first touch,
 * ~270 ms), and is judged by when it was made, not shown a MISS first.
 */
export const WINDOW = { perfect: 0.06, good: 0.12, late: 0.2, gone: 0.35 } as const
export const POINTS = { perfect: 100, good: 50 } as const
/** The life gauge. */
export const LIFE = { max: 100, miss: 10, empty: 3, perfect: 3, good: 2 } as const
/**
 * The headphone drop: beats 48 to 60 of the song (three bars, 31.8 s to
 * 39.6 s). Every half beat is a note and the fall is LEAD_DROP.
 */
export const DROP = { from: SONG.offset + 48 * PERIOD, to: SONG.offset + 60 * PERIOD, bonus: 300 } as const

export function inDrop(t: number): boolean {
  return t >= DROP.from - 1e-6 && t < DROP.to - 1e-6
}

/** The combo multiplier: ×1, ×2 from 8, ×3 from 20, ×4 (FEVER) from 40. */
export function multiplier(combo: number): number {
  return combo >= 40 ? 4 : combo >= 20 ? 3 : combo >= 8 ? 2 : 1
}
export const FEVER = 40

export interface Note {
  readonly id: number
  readonly time: number
  readonly lane: number
  /** How long before its beat it appears (it falls faster when this is short). */
  readonly lead: number
  readonly drop: boolean
  /** One of two notes on the same beat. */
  readonly chord: boolean
  hit: 'perfect' | 'good' | 'miss' | null
}

export type Judgement = 'perfect' | 'good'

export type RhythmEvent =
  | { readonly kind: 'hit'; readonly note: number; readonly lane: number; readonly judgement: Judgement; readonly points: number; readonly combo: number; readonly mult: number; readonly offset: number }
  | { readonly kind: 'miss'; readonly note: number; readonly lane: number; readonly early?: boolean }
  | { readonly kind: 'empty'; readonly lane: number }
  | { readonly kind: 'dropStart' }
  | { readonly kind: 'dropEnd'; readonly bonus: number; readonly clean: boolean }
  | { readonly kind: 'out' }

/** The beat times of the song between two moments. */
export function beats(from: number, to: number, bpm: number = SONG.bpm, offset: number = SONG.offset): number[] {
  const period = 60 / bpm
  const out: number[] = []
  for (let k = Math.max(0, Math.ceil((from - offset) / period - 1e-9)); ; k++) {
    const t = offset + k * period
    if (t > to) break
    out.push(t)
  }
  return out
}

/** The fall at a moment of the song: 1.7 s, down to 1.1 s by the end; 0.8 s in the drop. */
export function leadAt(t: number, seconds = RHYTHM_SECONDS): number {
  if (inDrop(t)) return LEAD_DROP
  const k = Math.min(1, Math.max(0, (t - 6) / (seconds - 6)))
  return LEAD + (LEAD_END - LEAD) * k
}

/**
 * The chart. The first note comes after a short lead-in so the eye can find
 * the lanes; nothing is placed in the last 1.2 s, so the final note is
 * always judged before the clock ends the round.
 *
 * No note ever appears before one ahead of it (spawn times never go back),
 * so a note can never overtake another — after the drop the fall eases back
 * to its pace instead of jumping.
 */
export function chart(random: Random, seconds = RHYTHM_SECONDS, bpm: number = SONG.bpm, offset: number = SONG.offset): Note[] {
  const period = 60 / bpm
  const end = seconds - 1.2
  const out: Note[] = []
  let id = 0
  let last = 1
  let spawn = -Infinity
  const lane = (): number => {
    // Mostly a step away from the last lane, sometimes the same: playable
    // with one thumb as well as three fingers.
    const r = random()
    const next = r < 0.22 ? last : r < 0.61 ? (last + 1) % LANES : (last + LANES - 1) % LANES
    last = next
    return next
  }
  const add = (time: number, chord: boolean): void => {
    const lead = Math.max(0.5, Math.min(leadAt(time, seconds), time - spawn))
    spawn = Math.max(spawn, time - lead)
    const drop = inDrop(time)
    if (!chord) {
      out.push({ id: ++id, time, lane: lane(), lead, drop, chord: false, hit: null })
      return
    }
    const a = lane()
    const b = (a + 1 + Math.floor(random() * (LANES - 1))) % LANES
    last = b
    out.push({ id: ++id, time, lane: Math.min(a, b), lead, drop, chord: true, hit: null })
    out.push({ id: ++id, time, lane: Math.max(a, b), lead, drop, chord: true, hit: null })
  }
  for (const [k, t] of beats(2.4, end, bpm, offset).entries()) {
    const half = t + period / 2
    if (inDrop(t)) {
      // The drop: every beat and every half beat, single notes.
      add(t, false)
      if (half < DROP.to - 1e-6 && half <= end) add(half, false)
      continue
    }
    if (t < 12) {
      if (k % 2 === 0) add(t, false)
      continue
    }
    const chordChance = t < 24 ? 0 : t < DROP.from ? 0.12 : 0.26
    add(t, random() < chordChance)
    const halfChance = t < 24 ? 0 : t < DROP.from ? 0.3 : 0.42
    if (half <= end && !inDrop(half) && random() < halfChance) add(half, false)
  }
  return out
}

/** The most a chart can score: every note perfect, the drop clean. */
export function maxScore(notes: readonly Note[]): number {
  let s = 0
  for (let i = 0; i < notes.length; i++) s += POINTS.perfect * multiplier(i + 1)
  return s + (notes.some((n) => n.drop) ? DROP.bonus * 2 : 0)
}

/**
 * Stars, by the share of the most there is. A round that ran out of life
 * is one star at most. (The thresholds come from a bot at a few skill
 * levels: test/arcade-crew.test.ts.)
 */
export const STARS = { one: 0.06, two: 0.25, three: 0.6 } as const
export function starsFor(score: number, max: number, out = false): number {
  if (max <= 0) return 0
  const k = score / max
  const s = k >= STARS.three ? 3 : k >= STARS.two ? 2 : k >= STARS.one ? 1 : 0
  return out ? Math.min(1, s) : s
}

export class RhythmRound {
  readonly notes: Note[]
  score = 0
  combo = 0
  bestCombo = 0
  perfect = 0
  good = 0
  missed = 0
  life: number = LIFE.max
  /** The drop: not yet, under way, or over (and how it went). */
  drop: 'before' | 'on' | 'done' = 'before'
  dropMisses = 0
  dropBonus = 0
  readonly #hasDrop: boolean
  /**
   * Notes called missed because the song went past them (not because a press was off), with what
   * that cost. A press is judged by when it was made (./clock.ts): one made on the beat that the
   * page is handed late — a phone's first touch on a busy page comes ~270 ms after it was made
   * (measured on CI 12-05) — finds its note already called missed, and takes the miss back.
   */
  readonly #passed = new Map<number, { combo: number; lost: number }>()

  constructor(notes: Note[]) {
    this.notes = notes
    this.#hasDrop = notes.some((n) => n.drop)
  }

  get max(): number {
    return maxScore(this.notes)
  }

  get out(): boolean {
    return this.life <= 0
  }

  get mult(): number {
    return multiplier(this.combo)
  }

  #lose(amount: number, inTheDrop: boolean): void {
    this.life = Math.max(0, this.life - amount)
    if (inTheDrop) this.dropMisses += 1
  }

  #miss(n: Note): void {
    n.hit = 'miss'
    this.missed += 1
    this.combo = 0
    this.#lose(LIFE.miss, n.drop)
  }

  /** A lane pressed at song time `t`. */
  press(lane: number, t: number): RhythmEvent {
    if (this.out) return { kind: 'empty', lane }
    let best: Note | null = null
    for (const n of this.notes) {
      if (n.lane !== lane) continue
      // A note gone past is still there for a press made in time to hit it, and only for that.
      const passed = n.hit === 'miss' && this.#passed.has(n.id)
      if (n.hit && !passed) continue
      const d = Math.abs(n.time - t)
      if (d > (passed ? WINDOW.good : WINDOW.late)) continue
      if (!best || d < Math.abs(best.time - t)) best = n
    }
    if (!best) {
      // Nothing near: a stray press (and the cost of mashing).
      this.life = Math.max(0, this.life - LIFE.empty)
      return { kind: 'empty', lane }
    }
    const offset = t - best.time
    if (Math.abs(offset) > WINDOW.good) {
      this.#miss(best)
      return { kind: 'miss', note: best.id, lane, early: offset < 0 }
    }
    const undo = this.#passed.get(best.id)
    if (undo) {
      // Made in time, handed over late: the miss is taken back — its life, its place in the drop,
      // and the combo it broke (with whatever was hit since carried on from it).
      this.#passed.delete(best.id)
      this.missed -= 1
      this.life = Math.min(LIFE.max, this.life + undo.lost)
      if (best.drop) this.dropMisses = Math.max(0, this.dropMisses - 1)
      this.combo += undo.combo
    }
    const judgement: Judgement = Math.abs(offset) <= WINDOW.perfect ? 'perfect' : 'good'
    best.hit = judgement
    this.combo += 1
    this.bestCombo = Math.max(this.bestCombo, this.combo)
    if (judgement === 'perfect') this.perfect += 1
    else this.good += 1
    this.life = Math.min(LIFE.max, this.life + LIFE[judgement])
    const mult = multiplier(this.combo)
    const points = POINTS[judgement] * mult
    this.score += points
    return { kind: 'hit', note: best.id, lane, judgement, points, combo: this.combo, mult, offset }
  }

  /**
   * The song has reached `t`: every note now too late is a miss; the drop
   * starts and ends; and the gauge may have run out.
   */
  advance(t: number): RhythmEvent[] {
    const out: RhythmEvent[] = []
    if (this.out) return out
    for (const n of this.notes) {
      if (n.hit || t - n.time <= WINDOW.gone) continue
      const before = { combo: this.combo, life: this.life }
      this.#miss(n)
      this.#passed.set(n.id, { combo: before.combo, lost: before.life - this.life })
      out.push({ kind: 'miss', note: n.id, lane: n.lane })
    }
    if (this.#hasDrop && this.drop === 'before' && t >= DROP.from - LEAD_DROP) {
      // When the drop's first notes start to fall.
      this.drop = 'on'
      out.push({ kind: 'dropStart' })
    }
    if (this.drop === 'on' && !this.out && t >= DROP.to + WINDOW.gone) {
      this.drop = 'done'
      const clean = this.dropMisses === 0
      this.dropBonus = DROP.bonus * (clean ? 2 : 1)
      this.score += this.dropBonus
      out.push({ kind: 'dropEnd', bonus: this.dropBonus, clean })
    }
    if (this.out) out.push({ kind: 'out' })
    return out
  }

  /** Notes to draw at song time `t`: coming down, or just past the line. */
  visible(t: number): Note[] {
    return this.notes.filter((n) => n.time - t <= n.lead && t - n.time <= WINDOW.gone && n.hit !== 'perfect' && n.hit !== 'good')
  }
}
