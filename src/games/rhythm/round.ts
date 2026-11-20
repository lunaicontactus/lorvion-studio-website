/**
 * 요미의 리듬 게임 — the rules, with no sound and no pictures (EUNGARAGE 2.0).
 *
 * The song is the garage's own track (GARAGE 88.1 on the radio). Its beat
 * was measured off the file itself: 82 beats a minute, the first at 0.445 s
 * (onset-strength comb over the whole track, refined to ±0.02 BPM). The notes
 * sit on those beats — every other beat to begin with, every beat after a
 * few bars, a quick half-beat now and then near the end — in three lanes.
 *
 * Timing is judged against the song's own clock, which is the audio when
 * there is audio and the round's clock when the sound is off: the notes fall
 * to the line on the beat either way, so it plays the same in silence.
 *
 * Pure: a seed in, the same chart out.
 */
import type { Random } from '@/games/v2/rand'

export const RHYTHM_SECONDS = 40
export const LANES = 3
export const SONG = { src: '/assets/audio/music/garage.m4a', bpm: 82, offset: 0.445 } as const
/** How early a note appears above the line, in seconds. */
export const LEAD = 1.7
/** The windows, in seconds either side of the beat. */
export const WINDOW = { perfect: 0.075, good: 0.15, late: 0.2 } as const
export const POINTS = { perfect: 100, good: 50 } as const

export interface Note {
  readonly id: number
  readonly time: number
  readonly lane: number
  hit: 'perfect' | 'good' | 'miss' | null
}

export type Judgement = 'perfect' | 'good'

export type RhythmEvent =
  | { readonly kind: 'hit'; readonly note: number; readonly lane: number; readonly judgement: Judgement; readonly points: number; readonly combo: number; readonly offset: number }
  | { readonly kind: 'miss'; readonly note: number; readonly lane: number }
  | { readonly kind: 'empty'; readonly lane: number }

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

/**
 * The chart. The first note comes after a short lead-in so the eye can find
 * the lanes; nothing is placed in the last second, so the final note is
 * always judged before the clock ends the round.
 */
export function chart(random: Random, seconds = RHYTHM_SECONDS, bpm: number = SONG.bpm, offset: number = SONG.offset): Note[] {
  const period = 60 / bpm
  const out: Note[] = []
  let id = 0
  let last = 1
  const lane = (): number => {
    // Mostly a step away from the last lane, sometimes the same: playable
    // with one thumb as well as three fingers.
    const r = random()
    const next = r < 0.25 ? last : r < 0.62 ? (last + 1) % LANES : (last + LANES - 1) % LANES
    last = next
    return next
  }
  for (const [k, t] of beats(2.4, seconds - 1.2, bpm, offset).entries()) {
    const quiet = t < 9
    if (quiet && k % 2 === 1) continue
    out.push({ id: ++id, time: t, lane: lane(), hit: null })
    // A half-beat after, now and then, once the song is going.
    if (t > 18 && t + period / 2 < seconds - 1.2 && random() < 0.28) {
      out.push({ id: ++id, time: t + period / 2, lane: lane(), hit: null })
    }
  }
  return out
}

/** The most a chart can score: every note perfect, every combo bonus. */
export function maxScore(notes: readonly Note[]): number {
  let s = 0
  for (let i = 0; i < notes.length; i++) s += POINTS.perfect + comboBonus(i + 1)
  return s
}

export function comboBonus(combo: number): number {
  return Math.min(combo, 20) * 2
}

export function starsFor(score: number, max: number): number {
  if (max <= 0) return 0
  const k = score / max
  return k >= 0.8 ? 3 : k >= 0.55 ? 2 : k >= 0.25 ? 1 : 0
}

export class RhythmRound {
  readonly notes: Note[]
  score = 0
  combo = 0
  bestCombo = 0
  perfect = 0
  good = 0
  missed = 0

  constructor(notes: Note[]) {
    this.notes = notes
  }

  get max(): number {
    return maxScore(this.notes)
  }

  /** A lane pressed at song time `t`. */
  press(lane: number, t: number): RhythmEvent {
    let best: Note | null = null
    for (const n of this.notes) {
      if (n.hit || n.lane !== lane) continue
      const d = Math.abs(n.time - t)
      if (d > WINDOW.good) continue
      if (!best || d < Math.abs(best.time - t)) best = n
    }
    if (!best) return { kind: 'empty', lane }
    const offset = t - best.time
    const judgement: Judgement = Math.abs(offset) <= WINDOW.perfect ? 'perfect' : 'good'
    best.hit = judgement
    this.combo += 1
    this.bestCombo = Math.max(this.bestCombo, this.combo)
    if (judgement === 'perfect') this.perfect += 1
    else this.good += 1
    const points = POINTS[judgement] + comboBonus(this.combo)
    this.score += points
    return { kind: 'hit', note: best.id, lane, judgement, points, combo: this.combo, offset }
  }

  /** The song has reached `t`: every note now too late is a miss. */
  advance(t: number): RhythmEvent[] {
    const out: RhythmEvent[] = []
    for (const n of this.notes) {
      if (n.hit || t - n.time <= WINDOW.late) continue
      n.hit = 'miss'
      this.missed += 1
      this.combo = 0
      out.push({ kind: 'miss', note: n.id, lane: n.lane })
    }
    return out
  }

  /** Notes to draw at song time `t`: coming down, or just past the line. */
  visible(t: number): Note[] {
    return this.notes.filter((n) => n.time - t <= LEAD && t - n.time <= 0.35 && n.hit !== 'perfect' && n.hit !== 'good')
  }
}
