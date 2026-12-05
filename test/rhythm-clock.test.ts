import { describe, expect, it } from 'vitest'
import { SYNC, SongClock } from '@/games/rhythm/clock'
import type { SongReading } from '@/games/rhythm/clock'
import { RhythmRound, WINDOW, chart } from '@/games/rhythm/round'
import { RoundClock } from '@/games/clock'
import { seededRandom } from '@/scenes/npc'

/**
 * The rhythm game's clock is the song (src/games/rhythm/clock.ts, 12-05). A song is simulated as a
 * position over time that can start late, stall and be moved; each frame reads it the way the
 * browsers do — Chromium hands out a `currentTime` up to ~12 ms old (the same for a whole task),
 * WebKit a live one (measured 12-05) — and the frames come 15, 20, 30 or 60 times a second, unevenly.
 * What the frames draw by, and where presses land, is then held against where the song really was.
 */

/** A song: where it really is at a moment (ms). Plays at rate 1 between the events it is given. */
class Song {
  #segments: { from: number; to: number; at: number }[] = []
  #stalls: { from: number; to: number }[] = []
  /** Start (or move) the song so it is at `pos` seconds at moment `at`. */
  play(pos: number, at: number): this {
    this.#segments.push({ from: at, to: Number.POSITIVE_INFINITY, at: pos })
    const prev = this.#segments.at(-2)
    if (prev) prev.to = at
    return this
  }
  /** Buffering: no sound and no movement from `from` to `to`. */
  stall(from: number, to: number): this {
    this.#stalls.push({ from, to })
    return this
  }
  stalled(p: number): boolean {
    return this.#stalls.some((s) => p >= s.from && p < s.to)
  }
  /** Where it really is at moment `p` (seconds); before it starts, where it will start. */
  at(p: number): number {
    let seg = this.#segments[0]!
    for (const s of this.#segments) if (p >= s.from) seg = s
    if (p < seg.from) return seg.at
    let gone = p - seg.from
    for (const s of this.#stalls) {
      if (s.to <= seg.from || s.from >= p) continue
      gone -= Math.min(p, s.to) - Math.max(seg.from, s.from)
    }
    return seg.at + gone / 1000
  }
  started(p: number): boolean {
    return p >= this.#segments[0]!.from
  }
}

/**
 * A frame's reading, as a browser gives it: `stale` ms old (Chromium). The element says it plays
 * throughout (asked to, never paused); before it starts and while it is stalled it has no data
 * ahead (`readyState` < 3).
 */
function reading(song: Song, p: number, stale: number): SongReading {
  const q = p - stale
  return { time: song.at(q), flowing: true, ready: song.started(q) && !song.stalled(q) }
}

/** A deterministic random for the frame jitter and the stale readings. */
function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

interface Frame { p: number; t: number; truth: number; mode: string }

/** Frames at `fps` from `from` to `to` ms, each reading the song and asking the clock what to draw. */
function run(clock: SongClock, song: Song, fps: number, from: number, to: number, browser: 'chromium' | 'webkit', seed = 1, each?: (p: number) => void): Frame[] {
  const r = rng(seed)
  const out: Frame[] = []
  for (let p = from; p < to; p += 1000 / fps + (r() - 0.5) * 3) {
    each?.(p)
    clock.read(reading(song, p, browser === 'chromium' ? r() * 12 : 0), p)
    out.push({ p, t: clock.now(p), truth: song.at(p), mode: clock.mode })
  }
  return out
}

const ms = (s: number): number => s * 1000
const sorted = (a: number[]): number[] => [...a].sort((x, y) => x - y)
const median = (a: number[]): number => sorted(a)[a.length >> 1]!

describe('the clock follows the song at any frame rate', () => {
  for (const fps of [15, 20, 30, 60]) {
    for (const browser of ['chromium', 'webkit'] as const) {
      it(`${fps} fps, ${browser}: every frame within a few ms of the song, none ever going back`, () => {
        const clock = new SongClock()
        // Asked to play from 0 at 1000 ms; it starts sounding 140 ms later.
        clock.follow(0, 1000)
        const song = new Song().play(0, 1140)
        const frames = run(clock, song, fps, 1000, 61_000, browser, fps)
        // Until it is heard, the clock waits at 0.
        for (const f of frames.filter((x) => x.p < 1140)) expect(f.t).toBe(0)
        const steady = frames.filter((x) => x.p > 2200)
        const off = steady.map((f) => Math.abs(ms(f.t - f.truth)))
        expect(median(off)).toBeLessThan(browser === 'chromium' ? 3 : 0.5)
        expect(Math.max(...off)).toBeLessThan(browser === 'chromium' ? 13 : 0.5)
        for (let i = 1; i < frames.length; i++) expect(frames[i]!.t).toBeGreaterThanOrEqual(frames[i - 1]!.t)
      })
    }
  }

  it('the old clock (a capped frame at a time, eased 12% to the song) is what fell behind', () => {
    // Kept here as the measure the new one is held to: at 15 fps it runs ~20 ms late as a rule
    // (median 19.6 ms in this model; 27.6 ms measured in Chromium, e2e/v2/rhythm-sync.spec.ts).
    const song = new Song().play(0, 0)
    let t = 0
    const off: number[] = []
    for (let p = 0, last = 0; p < 30_000; last = p, p += 1000 / 15) {
      t += Math.min(p - last, 64) / 1000
      const d = song.at(p) - t
      if (Math.abs(d) > 0.25) t = song.at(p)
      else t += d * 0.12
      if (p > 5000) off.push(Math.abs(ms(t - song.at(p))))
    }
    expect(median(off)).toBeGreaterThan(15)
  })
})

describe('buffering, stopping and starting again', () => {
  it('a stall: the notes wait with the song, then go on with it — never ahead of what is heard by more than a frame', () => {
    for (const fps of [15, 60]) {
      const clock = new SongClock()
      clock.follow(0, 0)
      const song = new Song().play(0, 50).stall(20_000, 20_900)
      const frames = run(clock, song, fps, 0, 30_000, 'chromium', 3)
      const during = frames.filter((f) => f.p >= 20_000 && f.p < 20_900)
      for (const f of during) expect(ms(f.t - f.truth)).toBeLessThan(1000 / fps + 13)
      const after = frames.filter((f) => f.p > 21_500)
      expect(Math.max(...after.map((f) => Math.abs(ms(f.t - f.truth))))).toBeLessThan(13)
      for (let i = 1; i < frames.length; i++) expect(frames[i]!.t).toBeGreaterThanOrEqual(frames[i - 1]!.t)
    }
  })

  it('a song that slips later as it starts (WebKit, ~380 ms over its first second): followed within a few ms', () => {
    for (const fps of [15, 60]) {
      const clock = new SongClock()
      clock.follow(0, 0)
      // Real time from 100 ms, except that from 400 to 900 ms it plays at a quarter speed.
      const truth = (p: number): number => p < 100 ? 0 : p < 400 ? (p - 100) / 1000 : p < 900 ? 0.3 + (p - 400) / 4000 : 0.425 + (p - 900) / 1000
      const r = rng(fps)
      let worst = 0
      for (let p = 0; p < 10_000; p += 1000 / fps) {
        clock.read({ time: truth(p - r() * 12), flowing: p >= 100 }, p)
        const t = clock.now(p)
        if (p > 1100) worst = Math.max(worst, Math.abs(ms(t - truth(p))))
      }
      expect(worst, `${fps} fps`).toBeLessThan(13)
    }
  })

  it('a song that says it is playing but has stopped moving is a stall too', () => {
    const clock = new SongClock()
    clock.follow(0, 0)
    const r = rng(9)
    let worst = 0
    for (let p = 0; p < 20_000; p += 1000 / 30) {
      // From 10 s to 11 s the element keeps saying "flowing" with a frozen time.
      const frozen = p >= 10_000 && p < 11_000
      const truth = frozen ? 10 : p < 11_000 ? p / 1000 : p / 1000 - 1
      clock.read({ time: truth - (frozen ? 0 : r() * 0.012), flowing: true }, p)
      const t = clock.now(p)
      worst = Math.max(worst, ms(t - truth))
      if (p > 12_000) expect(Math.abs(ms(t - truth))).toBeLessThan(13)
    }
    // Ahead of the frozen song by at most the time it takes to call it stuck.
    expect(worst).toBeLessThan(SYNC.stuck + 40)
  })

  it('a song that will not come back: the round goes on in real time and asks for the song where the round is', () => {
    const clock = new SongClock()
    clock.follow(0, 0)
    let p = 0
    const step = 1000 / 30
    for (; p < 5000; p += step) clock.read({ time: p / 1000, flowing: true }, p)
    const at5 = clock.now(p)
    // Gone: nothing flowing from 5 s.
    for (; p < 5000 + SYNC.holdMax + 100; p += step) clock.read({ time: 5, flowing: false }, p)
    expect(clock.mode).toBe('lost')
    const ask = clock.seekTo(p)
    expect(ask).not.toBeNull()
    expect(ask!).toBeGreaterThanOrEqual(at5)
    // Not asked again straight away.
    expect(clock.seekTo(p + 100)).toBeNull()
    // Real time on, while lost.
    const a = clock.now(p)
    expect(clock.now(p + 500) - a).toBeCloseTo(0.5, 3)
    // It comes back where it was asked to be: the song is the clock again.
    const back = p + 300
    const t0 = ask!
    for (let q = back; q < back + 2000; q += step) clock.read({ time: t0 + (q - back) / 1000, flowing: true }, q)
    expect(clock.mode).toBe('song')
    const end = back + 2000
    expect(Math.abs(ms(clock.now(end + 1000) - (t0 + (end + 1000 - back) / 1000)))).toBeLessThan(400)
  })

  it('a lost song that comes back playing from an old place is asked straight back to where the round is', () => {
    const clock = new SongClock()
    clock.follow(0, 0)
    let p = 0
    for (; p < 3000; p += 33) clock.read({ time: p / 1000, flowing: true }, p)
    for (; p < 3000 + SYNC.holdMax + 100; p += 33) clock.read({ time: 3, flowing: false }, p)
    expect(clock.mode).toBe('lost')
    const first = clock.seekTo(p)!
    expect(clock.seekTo(p + 33)).toBeNull()
    // It comes back 1.5 s later — from the old ask, 1.5 s behind the round — and plays on from there.
    p += 1500
    clock.read({ time: first, flowing: true }, p)
    clock.read({ time: first + 0.033, flowing: true }, p + 33)
    const again = clock.seekTo(p + 66)
    expect(again, 'asked again at once, not 2 s on').not.toBeNull()
    expect(again! - first).toBeGreaterThan(1.4)
  })

  it('a song that says it plays but never moves (no sound output) is not taken back: the round runs on, never held on it again', () => {
    const clock = new SongClock()
    clock.follow(0, 0)
    let p = 0
    const step = 1000 / 30
    for (; p < 4000; p += step) clock.read({ time: p / 1000, flowing: true }, p)
    for (; p < 4000 + SYNC.holdMax + 100; p += step) clock.read({ time: 4, flowing: false }, p)
    expect(clock.mode).toBe('lost')
    // From here the element says it is playing; its time is wherever it was last put, and stays there.
    let at = 4
    const start = clock.now(p)
    const p0 = p
    let asks = 0
    let held = 0
    let last = clock.now(p)
    for (; p < p0 + 30_000; p += step) {
      const to = clock.seekTo(p)
      if (to !== null) {
        at = to
        asks++
      }
      clock.read({ time: at, flowing: true }, p)
      const t = clock.now(p)
      if (p > p0 && t - last < 1e-9) held++
      last = t
    }
    expect(clock.mode, 'still going on without it').toBe('lost')
    expect(clock.now(p) - start, 'real time all the while').toBeCloseTo((p - p0) / 1000, 1)
    expect(held, 'no frame held on the song').toBe(0)
    expect(asks, 'asked back at the usual pace, not every frame').toBeLessThanOrEqual(30_000 / SYNC.reseek + 1)
    // Once it really plays where it was asked, it is the clock again — heard at once, nothing held.
    // (Wherever it last was asked to be, first: behind the round by then, so asked again at once.)
    let from = p
    for (let q = p; q < p + 1000; q += step) {
      const to = clock.seekTo(q)
      if (to !== null) {
        at = to
        from = q
      }
      clock.read({ time: at + (q - from) / 1000, flowing: true }, q)
    }
    expect(clock.mode).toBe('song')
    expect(clock.waiting).toBe(false)
  })

  it('an engine that says it has no data ahead while the song plays (Linux WebKit): followed by its moving time, never held', () => {
    for (const fps of [7, 15, 30, 60]) {
      const clock = new SongClock()
      clock.follow(0, 0)
      const step = 1000 / fps
      let worst = 0
      let held = 0
      let last = -1
      for (let p = 0; p < 20_000; p += step) {
        const truth = Math.max(0, p - 300) / 1000
        clock.read({ time: truth, flowing: true, ready: false }, p)
        const t = clock.now(p)
        if (p > 1000) {
          worst = Math.max(worst, Math.abs(ms(t - truth)))
          if (t <= last) held++
        }
        last = t
      }
      expect(clock.mode).toBe('song')
      expect(held, `${fps} fps: frames held`).toBe(0)
      expect(worst, `${fps} fps: ms off the song`).toBeLessThan(1)
    }
  })

  it('a song that starts on from where it was asked (Linux WebKit: ~1 s on, CI 12-05) and plays steadily: followed where it is, at once', () => {
    for (const fps of [7, 15, 30, 60]) {
      const clock = new SongClock()
      clock.follow(0, 0)
      const step = 1000 / fps
      let worst = 0
      let last = -1
      for (let p = 0; p < 20_000; p += step) {
        const truth = 1.1 + p / 1000
        clock.read({ time: truth, flowing: true, ready: true }, p)
        const t = clock.now(p)
        expect(t, `${fps} fps: never back`).toBeGreaterThanOrEqual(last)
        last = t
        if (p > SYNC.settle + 2 * step) {
          expect(clock.mode).toBe('song')
          expect(clock.waiting, `${fps} fps: following by ${Math.round(p)} ms`).toBe(false)
          worst = Math.max(worst, Math.abs(ms(t - truth)))
        }
      }
      expect(worst, `${fps} fps: ms off the song`).toBeLessThan(1)
    }
  })

  it('a song far from where it was asked (the move did not take) is not followed there: waited on, then asked back', () => {
    const clock = new SongClock()
    clock.follow(0, 0)
    let p = 0
    for (; p < SYNC.holdMax + 100; p += 33) clock.read({ time: 30 + p / 1000, flowing: true }, p)
    expect(clock.mode).toBe('lost')
    expect(clock.seekTo(p)).not.toBeNull()
  })

  it('lost: a song still on its way to the last ask (settling, its time anywhere) is not asked again every frame', () => {
    const clock = new SongClock()
    clock.follow(0, 0)
    let p = 0
    for (; p < 3000; p += 33) clock.read({ time: p / 1000, flowing: true }, p)
    for (; p < 3000 + SYNC.holdMax + 100; p += 33) clock.read({ time: 3, flowing: false }, p)
    expect(clock.mode).toBe('lost')
    const first = clock.seekTo(p)!
    // Moving, far from the ask, and saying it is not settled (Linux WebKit: seeking, little data).
    let asks = 0
    const p0 = p
    for (p += 33; p < p0 + SYNC.reseek - 50; p += 33) {
      clock.read({ time: 9 + (p - p0) / 1000, flowing: true, ready: false }, p)
      if (clock.seekTo(p) !== null) asks++
    }
    expect(asks, 'the ask left to finish').toBe(0)
    // Settled where it was asked: the clock again.
    const back = p
    for (; p < back + 600; p += 33) clock.read({ time: first + (p - p0) / 1000, flowing: true, ready: true }, p)
    expect(clock.mode).toBe('song')
  })

  it('pause and resume: still while paused, then on the song again from exactly where it stopped', () => {
    for (const fps of [15, 30, 60]) {
      const clock = new SongClock()
      clock.follow(0, 0)
      const song = new Song().play(0, 80)
      run(clock, song, fps, 0, 12_000, 'chromium', 5)
      clock.stop(12_000)
      const held = clock.now(12_000)
      expect(Math.abs(ms(held - song.at(12_000)))).toBeLessThan(13)
      expect(clock.now(15_000)).toBe(held)
      // Resumed 5 s later: asked to play from where it stopped, it sounds 200 ms after.
      clock.follow(held, 17_000)
      const again = new Song().play(held, 17_200)
      const frames = run(clock, again, fps, 17_000, 25_000, 'chromium', 6)
      for (const f of frames.filter((x) => x.p < 17_200)) expect(f.t).toBe(held)
      for (const f of frames.filter((x) => x.p > 18_300)) expect(Math.abs(ms(f.t - f.truth))).toBeLessThan(13)
    }
  })

  it('a restart from the top: the old position still reported for a moment is not believed', () => {
    const clock = new SongClock()
    clock.follow(0, 0)
    for (let p = 0; p < 30_000; p += 33) clock.read({ time: p / 1000, flowing: true }, p)
    // 처음부터: asked from 0 at 30 s; the element goes on saying 30.0… for two frames, then 0.
    clock.follow(0, 30_000)
    clock.read({ time: 30.01, flowing: true }, 30_033)
    clock.read({ time: 30.04, flowing: true }, 30_066)
    expect(clock.now(30_066)).toBe(0)
    for (let p = 30_100; p < 33_000; p += 33) clock.read({ time: (p - 30_100) / 1000, flowing: true }, p)
    expect(Math.abs(ms(clock.now(33_000) - 2.9))).toBeLessThan(2)
  })

  it('no song (the sound off, refused, over): real time, never a capped frame at a time', () => {
    const clock = new SongClock()
    clock.follow(0, 0)
    clock.wall(0)
    // 15 fps and a 400 ms hitch: real time all the same.
    expect(clock.now(1000)).toBeCloseTo(1, 6)
    expect(clock.now(1400)).toBeCloseTo(1.4, 6)
    expect(clock.when(1350, 1400)).toBeCloseTo(1.35, 6)
  })
})

describe('a press is placed by when it was made', () => {
  /**
   * A whole round with a perfect player: every note pressed at the moment the song reaches it,
   * the key handed to the page at the next frame plus up to `late` ms (a busy page), placed by
   * its own timestamp. Inputs are handed over before the frame's step, as browsers do.
   */
  function round(fps: number, late: number, browser: 'chromium' | 'webkit', seed: number): { perfect: number; good: number; missed: number; worst: number } {
    const notes = chart(seededRandom(seed), 60)
    const r = new RhythmRound(notes)
    const clock = new SongClock()
    const start = 500
    clock.follow(0, start)
    const song = new Song().play(0, start + 120)
    const rand = rng(seed * 7)
    // When each press happens (ms), and when the page gets it.
    const presses = notes.map((n) => {
      const at = start + 120 + n.time * 1000
      return { lane: n.lane, at, got: at + rand() * late }
    }).sort((a, b) => a.got - b.got)
    let next = 0
    let worst = 0
    let last = start
    for (let p = start; p < start + 61_000; p += 1000 / fps + (rand() - 0.5) * 3) {
      // A frame takes its time: what arrived meanwhile is handed over at its start, before the step.
      while (next < presses.length && Math.max(presses[next]!.got, last) <= p) {
        const k = presses[next++]!
        const ev = r.press(k.lane, clock.when(k.at, p))
        if (ev.kind === 'hit') worst = Math.max(worst, Math.abs(ev.offset) * 1000)
      }
      clock.read(reading(song, p, browser === 'chromium' ? rand() * 12 : 0), p)
      r.advance(clock.now(p))
      last = p
    }
    return { perfect: r.perfect, good: r.good, missed: r.missed, worst }
  }

  for (const fps of [15, 20, 30, 60]) {
    it(`${fps} fps, each key reaching the page up to 120 ms late: every note PERFECT`, () => {
      for (const seed of [3, 7, 11]) {
        for (const browser of ['chromium', 'webkit'] as const) {
          const res = round(fps, 120, browser, seed)
          expect(res.missed, `${browser} seed ${seed}`).toBe(0)
          expect(res.good, `${browser} seed ${seed}`).toBe(0)
          expect(res.worst, `${browser} seed ${seed}: worst press, ms off`).toBeLessThan(WINDOW.perfect * 1000 / 4)
        }
      }
    })
  }

  it('a press is never placed after now, nor before the clock last started', () => {
    const clock = new SongClock()
    clock.follow(10, 0)
    for (let p = 0; p < 3000; p += 33) clock.read({ time: 10 + Math.max(0, p - 100) / 1000, flowing: true }, p)
    expect(clock.when(5000, 3000)).toBeLessThanOrEqual(clock.now(3000))
    expect(clock.when(-5000, 3000)).toBe(10)
  })
})

describe('the round clock gives back what the game waited', () => {
  it('give: never past the round, not when stopped or over', () => {
    const c = new RoundClock(60)
    c.give(1000)
    expect(c.left).toBe(60)
    c.start()
    c.step(64)
    c.give(64)
    expect(c.left).toBe(60)
    c.step(30)
    c.give(10)
    expect(c.left).toBeCloseTo(59.98, 6)
    c.give(1e9)
    expect(c.left).toBe(60)
    c.pause()
    c.step(64)
    c.give(64)
    expect(c.left).toBe(60)
  })
})
