/**
 * 요미의 리듬 게임 — the round's clock is the song (12-05).
 *
 * The round used to keep time of its own: a frame's worth at a time (never more than 64 ms) eased
 * 12% a frame towards the song. At 60 frames a second that is the song give or take a few ms; below
 * 20 it fell 30–60 ms behind, so the notes reached the line late and a press on the beat was judged
 * late (measured 12-05, e2e/v2/rhythm-sync.spec.ts). Now there is one clock and it is the song:
 *
 * - While the song plays, the clock is where the song is. Each frame's reading of `currentTime`
 *   gives the moment the song was at 0 (now − currentTime); the freshest of the last second's is
 *   taken, because Chromium hands out the same `currentTime` for a whole task (up to ~12 ms old)
 *   and WebKit a live one. Any moment, a frame's or a key's, is then a song time — at any frame
 *   rate, with nothing added up frame by frame.
 * - A press is placed by when the key went down (the event's own timestamp), not by when a busy
 *   page got round to it.
 * - While the song is not moving — starting, buffering, just moved — the clock waits where it is:
 *   the notes wait with the music rather than run on without it. Waiting too long (a song that
 *   will not come), the round goes on by the wall clock and asks for the song to be put back where
 *   the round is.
 * - With no song (the sound off, playback refused, the song over) the clock is the wall clock: real
 *   time, never a frame's capped share of it.
 * - What a frame draws by never goes backwards; a press may be placed earlier than the last frame
 *   (it was made earlier), never later than now.
 *
 * Pure: no element, no timer. The game reads its song element into a `SongReading` each frame and
 * passes `performance.now()` along; a test does the same with numbers.
 */

/** What the song element said, read once in a frame. */
export interface SongReading {
  /** `currentTime`, in seconds. */
  readonly time: number
  /** Playing, as far as the element says: not paused, not ended. */
  readonly flowing: boolean
  /**
   * Settled with data ahead of it (`readyState` ≥ 3, not seeking); absent is taken as yes. Only a
   * hint: a song that is not ready and has not moved is held at once (Chromium and Safari drop it
   * the moment they run dry or move), but one whose time moves is followed whatever it says (Linux
   * WebKit's song played at real time while saying `seeking`, measured on CI 12-05).
   */
  readonly ready?: boolean
}

export const SYNC = {
  /** A reading this far (s) from the running estimate is the song having moved: start again from it. */
  jump: 0.04,
  /** How far back (ms) the freshest reading is looked for. */
  window: 1000,
  /**
   * Every reading of the last `slipWindow` ms later than the estimate by more than `slip` ms — more
   * than a stale read can be (Chromium's are up to ~12 ms old) — is the song running late: follow it.
   * WebKit's song slips ~380 ms over its first second of play (measured 12-05).
   */
  slip: 15,
  slipWindow: 150,
  /** A song said to be flowing whose time has not changed for this long (ms) is stuck. */
  stuck: 200,
  /**
   * Waiting on the song longer than this (ms), the round goes on without it. Long enough for any
   * ordinary buffering to be waited out with the notes still (a stall is the song's, not the
   * player's); past it the song is taken as gone.
   */
  holdMax: 8000,
  /** Lost, the song is asked back to where the round is no more often than this (ms). */
  reseek: 2000,
  /** After a reseek, the song is taken back as the clock if it is this close (s). */
  rejoin: 0.5,
  /**
   * A song that plays on steadily from somewhere other than where it was asked — within this many
   * seconds of it, seen going for `settle` ms — is where it says: followed there, not waited on.
   * Linux WebKit's song starts ~1 s on from where it was asked, and plays on from there in real
   * time (measured on CI, 12-05); a browser that still reports where it was before a move does so
   * for a frame or two, never steadily for that long.
   */
  astray: 2,
  settle: 300,
} as const

export type ClockMode =
  /** Paused or not started: still. */
  | 'stopped'
  /** On the song: waiting for it to be heard, or following it. */
  | 'song'
  /** No song: real time. */
  | 'wall'
  /** The song should be playing and has not come: real time, and asking for it back. */
  | 'lost'

export class SongClock {
  #mode: ClockMode = 'stopped'
  /** The clock at `#at` (ms): what is held while stopped or waiting, and where real time runs from. */
  #t = 0
  #at = 0
  /** The moment (ms) the song was at 0, while it is heard. */
  #zero: number | null = null
  #samples: { at: number; z: number }[] = []
  /** The song has been heard moving since the clock last started following it. */
  #heard = false
  #lastTime = Number.NaN
  #lastChange = 0
  /** Since when (ms) the clock has been waiting on the song; null while it is heard. */
  #holdSince: number | null = null
  /** The most a frame has been given: frames never go back. */
  #out = 0
  /** Where it (re)started: no press is placed before it. */
  #since = 0
  #askedAt = Number.NEGATIVE_INFINITY
  #asked: number | null = null
  /**
   * Where the song was asked to play from, and when (ms), until it is heard there. A browser may
   * still report where it was before the move for a frame or two; a reading is only believed once
   * it is somewhere the song can be (from there, no further on than the time since).
   */
  #from: { t: number; at: number } | null = null
  /** Lost: the last reading of a song said to be flowing, to see whether it really moves. */
  #seen: { time: number; at: number } | null = null
  /** Readings from somewhere else than `#from` allows, steady with each other: since when, and the last. */
  #astray: { since: number; z: number; time: number; n: number } | null = null

  get mode(): ClockMode {
    return this.#mode
  }

  /** Waiting on the song: started, buffering or moved, and not yet heard going. */
  get waiting(): boolean {
    return this.#mode === 'song' && this.#holdSince !== null
  }

  /** Still at song time `t` (paused, or before the start). */
  stop(now: number): void {
    const t = this.now(now)
    this.#mode = 'stopped'
    this.#reset(t, now)
  }

  /** Run on the song from `t`, which it has just been asked to play from: wait there until it is heard. */
  follow(t: number, now: number): void {
    this.#mode = 'song'
    this.#reset(t, now)
    this.#holdSince = now
    this.#from = { t, at: now }
  }

  /** Run without the song from where the clock is (the sound off, playback refused, the song over). */
  wall(now: number): void {
    const t = this.now(now)
    this.#mode = 'wall'
    this.#reset(t, now)
  }

  #reset(t: number, now: number): void {
    this.#t = t
    this.#at = now
    this.#out = t
    this.#since = t
    this.#zero = null
    this.#samples = []
    this.#heard = false
    this.#lastTime = Number.NaN
    this.#lastChange = now
    this.#holdSince = null
    this.#asked = null
    this.#from = null
    this.#seen = null
    this.#astray = null
  }

  /**
   * A frame's reading of the song (`null`: no element, or not playing). Only on the song, or lost
   * and looking for it; ignored otherwise.
   */
  read(r: SongReading | null, now: number): void {
    if (this.#mode === 'lost') {
      if (!r || !r.flowing) {
        this.#seen = null
        return
      }
      // A song said to be playing is only taken as playing once its time is seen to move, at no more
      // than the time since: one whose sound is not going anywhere (no output to play to — an audio
      // device that has not started, a context the system suspended) says it plays and stays put,
      // and taking it back would hold the notes on it again, and again.
      const prev = this.#seen
      const moving = prev !== null && r.time > prev.time && r.time <= prev.time + (now - prev.at) / 1000 + 0.25
      this.#seen = { time: r.time, at: now }
      if (!moving || this.#asked === null) return
      if (Math.abs(r.time - this.#value(now)) > SYNC.rejoin) {
        // Playing again, but from where it was asked to be a while ago (it came back late): ask for it
        // where the round is now, at once, rather than let it play behind the notes until the next ask —
        // unless it says it is still on its way to the last ask (settling): a move asked again every
        // frame never ends, and Linux WebKit's take a while (CI, 12-05).
        if (r.ready !== false) this.#askedAt = Number.NEGATIVE_INFINITY
        return
      }
      // Back where it was asked to be and going: the song is the clock again, heard already.
      const t = this.#value(now)
      this.#mode = 'song'
      this.#reset(t, now)
      this.#holdSince = now
      this.#from = { t: r.time, at: now }
      this.#lastTime = prev.time
      if (this.#hear(r, now)) this.#holdSince = null
      return
    }
    if (this.#mode !== 'song') return
    if (!this.#hear(r, now)) {
      if (this.#holdSince === null) {
        // Stopped being heard: hold where the frames have got to.
        this.#t = this.#out
        this.#at = now
        this.#holdSince = now
      } else if (now - this.#holdSince > SYNC.holdMax) {
        // It is not coming. Go on without it, from where the round is, and ask for it back.
        this.#mode = 'lost'
        this.#t = this.#out
        this.#at = now
        this.#holdSince = null
        this.#askedAt = Number.NEGATIVE_INFINITY
        this.#asked = null
      }
      return
    }
    this.#holdSince = null
  }

  /** Take a reading in. True when the song is heard going and the clock now follows it. */
  #hear(r: SongReading | null, now: number): boolean {
    if (!r || !r.flowing) return false
    if (this.#from) {
      const f = this.#from
      if (r.time < f.t - 0.25 || r.time > f.t + (now - f.at) / 1000 + 0.25) {
        const before = this.#steadyElsewhere(r, now)
        if (before === null) return false
        // Playing, steadily, from where it is: that is the song, seen moving.
        this.#lastTime = before
        this.#from = null
        this.#astray = null
      } else {
        this.#astray = null
      }
    }
    if (r.time !== this.#lastTime) {
      // Seen to move: since the last reading, or already on from where it was asked to play.
      if (!Number.isNaN(this.#lastTime) || (this.#from && r.time > this.#from.t + 0.002)) this.#heard = true
      this.#lastTime = r.time
      this.#lastChange = now
    } else if (r.ready === false || now - this.#lastChange > SYNC.stuck) {
      // Not moving: out of data (at once), or said to be playing and stuck.
      return false
    }
    // Only once it has been seen to move: a song asked to play reports flowing a moment before it does.
    if (!this.#heard) return false
    this.#from = null
    const z = now - r.time * 1000
    if (this.#zero === null || Math.abs(z - this.#zero) > SYNC.jump * 1000) {
      this.#samples = []
    }
    this.#samples.push({ at: now, z })
    while (this.#samples.length > 1 && now - this.#samples[0]!.at > SYNC.window) this.#samples.shift()
    let zero = Number.POSITIVE_INFINITY
    let recent = Number.POSITIVE_INFINITY
    for (const s of this.#samples) {
      zero = Math.min(zero, s.z)
      if (now - s.at <= SYNC.slipWindow) recent = Math.min(recent, s.z)
    }
    if (recent - zero > SYNC.slip) {
      // The song is running late: the older, earlier readings no longer say where it is.
      this.#samples = this.#samples.filter((s) => now - s.at <= SYNC.slipWindow)
      zero = recent
    }
    this.#zero = zero
    return true
  }

  /**
   * A reading from somewhere `#from` does not allow. Once such readings, near where the song was
   * asked to be (`SYNC.astray`), have gone on steadily — each later than the last, all with the
   * same zero — for `SYNC.settle` ms: the time of the one before this. Until then, null.
   */
  #steadyElsewhere(r: SongReading, now: number): number | null {
    const f = this.#from!
    const z = now - r.time * 1000
    const o = this.#astray
    const near = Math.abs(r.time - (f.t + (now - f.at) / 1000)) <= SYNC.astray
    if (!near) {
      this.#astray = null
      return null
    }
    if (!o || r.time <= o.time || Math.abs(z - o.z) > SYNC.jump * 1000) {
      this.#astray = { since: now, z, time: r.time, n: 1 }
      return null
    }
    this.#astray = { since: o.since, z: o.z, time: r.time, n: o.n + 1 }
    return o.n + 1 >= 3 && now - o.since >= SYNC.settle ? o.time : null
  }

  /** The song time at `now` with nothing held back: what the song (or the wall) says. */
  #value(now: number): number {
    switch (this.#mode) {
      case 'stopped':
        return this.#t
      case 'wall':
      case 'lost':
        return this.#t + Math.max(0, now - this.#at) / 1000
      case 'song':
        if (this.#holdSince !== null || this.#zero === null) return this.#t
        return (now - this.#zero) / 1000
    }
  }

  /** The time a frame drawn at `now` shows. Never earlier than the last frame's. */
  now(now: number): number {
    const v = this.#value(now)
    if (this.#mode !== 'stopped' && v > this.#out) this.#out = v
    return this.#mode === 'stopped' ? v : this.#out
  }

  /**
   * The song time of a press: when the key went down (`at`, the event's own timestamp, on
   * `performance.now()`'s clock), read at `now`. Never later than now, never before the clock last
   * started (a press from before a pause is not this round's).
   */
  when(at: number, now: number): number {
    const top = this.now(now)
    let v: number
    if (this.#mode === 'song' && this.#zero !== null && (this.#holdSince === null || at < this.#holdSince)) v = (at - this.#zero) / 1000
    else if (this.#mode === 'wall' || this.#mode === 'lost') v = this.#t + (at - this.#at) / 1000
    else v = top
    return Math.max(this.#since, Math.min(top, v))
  }

  /**
   * Lost: where the song should be moved to so it plays where the round is, at most every few
   * seconds; null when there is nothing to ask. The caller moves the song there.
   */
  seekTo(now: number): number | null {
    if (this.#mode !== 'lost' || now - this.#askedAt < SYNC.reseek) return null
    this.#askedAt = now
    this.#asked = this.#value(now)
    return this.#asked
  }
}
