/**
 * 요미의 리듬 게임 (EUNGARAGE 2.0). The rules are ./round.ts.
 *
 * Three lanes; notes fall to the line on the beat of the garage's own song,
 * faster and denser as it goes, with a life gauge, a combo multiplier and
 * YOMI's headphone drop (the lane line pulses on every half beat while it
 * lasts).
 * The song starts only when the round does — after the visitor has pressed
 * 시작 and the countdown has run — and only if the site's sound is on. With
 * the sound off the round is the same round: the notes and YOMI's beat lamp
 * keep the time. Loaded on demand (./def.ts).
 */
import { L } from '@/systems/i18n'
import { audio, trimFor } from '@/systems/audio'
import { sound } from '@/systems/sound'
import { seededRandom } from '@/scenes/npc'
import { FEVER, LANES, LIFE, RHYTHM_SECONDS, RhythmRound, SONG, chart, starsFor } from '@/games/rhythm/round'
import { SongClock } from '@/games/rhythm/clock'
import type { SongReading } from '@/games/rhythm/clock'
import { NOTE } from '@/games/v2/icons'
import { frame } from '@/games/v2/art'
import { seedFrom } from '@/games/v2/rand'
import './rhythm.css'
import { flash, floatText, frameGame, warm } from '@/games/v2/ui'
import type { GameHost, GameInstance } from '@/games/types'
import type { GameInputEvent } from '@/games/input'
import { setText } from '@/games/text'

const KEYS = ['←', '↓', '→'] as const
const BEAT = 60 / SONG.bpm
const DANCE = Array.from({ length: 6 }, (_, i) => frame('yomi', 'wave', 'front', i + 1))
/** Where the line is, as a share of the lane's height. */
const LINE = 0.84

/** One element for the song, for as long as the page lives (the mixer keeps what it is given). */
let songEl: HTMLAudioElement | null = null

export const create = (host: GameHost): GameInstance => new RhythmGame(host)

class RhythmGame implements GameInstance {
  readonly #host: GameHost
  readonly #round: RhythmRound
  readonly #wrap: HTMLElement
  readonly #lanes: HTMLElement[]
  readonly #pads: HTMLButtonElement[]
  readonly #notes = new Map<number, HTMLElement>()
  readonly #judge: HTMLElement
  readonly #combo: HTMLElement
  readonly #yomi: HTMLImageElement
  readonly #dancer: HTMLImageElement
  readonly #lamp: HTMLElement
  readonly #sound: HTMLElement
  readonly #stage: HTMLElement
  readonly #line: HTMLElement
  readonly #say: HTMLElement
  readonly #mult: HTMLElement
  readonly #life: HTMLElement
  readonly #lifeFill: HTMLElement
  readonly #toast: HTMLElement
  #half = -1
  #fever = false
  #running = false
  #ended = false
  /** The song's own time, in seconds, as this frame shows it (./clock.ts). */
  #t = 0
  /** The one clock: the song while it plays, real time while it does not (./clock.ts). */
  readonly #clock = new SongClock()
  #presses = 0
  #beat = -1
  #el: HTMLAudioElement | null = null
  /**
   * The song has been asked to play (and not stopped or refused since). Read from then on, not from
   * when play()'s promise settles: Linux WebKit plays for seconds before it does (CI, 12-05), and the
   * clock waits on the song's own time anyway.
   */
  #asked = false
  /** Which ask is the latest: an older play()'s late answer (a pause cuts it short) is not this one's. */
  #ask = 0
  #secondsLeft = RHYTHM_SECONDS

  constructor(host: GameHost) {
    this.#host = host
    const seed = seedFrom('rhythmseed')
    this.#round = new RhythmRound(chart(seed ? seededRandom(seed) : Math.random, RHYTHM_SECONDS))
    warm(DANCE)
    this.#wrap = frameGame(host, 'rhythm', `
      <div class="v2g__top">
        <img class="rhythm__yomi" src="${DANCE[0]}" alt="" width="78" height="70" decoding="async">
        <p class="v2g__line"><b>${L('요미', 'YOMI')}</b> <span data-say>${L('“이 장면엔 이런 음악이 어때~?” 음표가 선에 닿을 때 눌러요.', '“How about this tune~?” Press as each note reaches the line.')}</span></p>
        <p class="rhythm__sound" data-sound></p>
      </div>
      <div class="rhythm__meters">
        <div class="rhythm__life" role="meter" aria-label="${L('체력', 'Life')}" aria-valuemin="0" aria-valuemax="${LIFE.max}" aria-valuenow="${LIFE.max}">
          <span class="rhythm__heart" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z" fill="currentColor"/></svg></span>
          <span class="rhythm__bar"><i data-life-fill></i></span>
        </div>
        <span class="rhythm__mult" data-mult data-on="false">×1</span>
      </div>
      <div class="rhythm__stage">
        <span class="rhythm__lamp" aria-hidden="true"></span>
        <img class="rhythm__dancer" src="${DANCE[0]}" alt="" width="180" height="162" decoding="async">
        <div class="rhythm__lanes" style="--line:${LINE * 100}%">
          ${Array.from({ length: LANES }, (_, i) => `<div class="rhythm__lane" data-lane="${i}"><span class="rhythm__target" aria-hidden="true">${NOTE}</span></div>`).join('')}
          <span class="rhythm__line" aria-hidden="true"></span>
        </div>
        <p class="rhythm__judge" aria-live="off"></p>
        <p class="rhythm__combo" aria-live="off"></p>
      </div>
      <div class="rhythm__pads">
        ${Array.from({ length: LANES }, (_, i) => `<button type="button" class="rhythm__pad" data-control="l${i}" data-lane="${i}" aria-label="${L(`${i + 1}번 줄`, `Lane ${i + 1}`)}"><b aria-hidden="true">${KEYS[i]}</b></button>`).join('')}
      </div>
      <p class="v2g__toast rhythm__toast" role="status"></p>`)
    this.#lanes = [...this.#wrap.querySelectorAll<HTMLElement>('.rhythm__lane')]
    this.#pads = [...this.#wrap.querySelectorAll<HTMLButtonElement>('.rhythm__pad')]
    this.#judge = this.#wrap.querySelector('.rhythm__judge')!
    this.#combo = this.#wrap.querySelector('.rhythm__combo')!
    this.#yomi = this.#wrap.querySelector('.rhythm__yomi')!
    this.#dancer = this.#wrap.querySelector('.rhythm__dancer')!
    this.#lamp = this.#wrap.querySelector('.rhythm__lamp')!
    this.#sound = this.#wrap.querySelector('[data-sound]')!
    this.#stage = this.#wrap.querySelector('.rhythm__stage')!
    this.#line = this.#wrap.querySelector('.rhythm__line')!
    this.#say = this.#wrap.querySelector('[data-say]')!
    this.#mult = this.#wrap.querySelector('[data-mult]')!
    this.#life = this.#wrap.querySelector('.rhythm__life')!
    this.#lifeFill = this.#wrap.querySelector('[data-life-fill]')!
    this.#toast = this.#wrap.querySelector('.rhythm__toast')!
    this.#paintSound()
    this.#paintMeters()
    this.#draw()
    // The sound switch (the game's own 🔊, or the nav's) reaches the song too (11-30): its player is
    // the round's, not the site's, so the site's switch alone left it playing. Off: the song stops and
    // the round goes on in real time. On: the song again, from where the round is.
    // The lanes' height, for the notes' transform (12-06: a note moved by `top` re-laid out and
    // repainted the lane every frame; by transform it is only moved). Same place on screen as before.
    this.#laneH = this.#lanes[0]?.clientHeight ?? 0
    if (typeof ResizeObserver !== 'undefined' && this.#lanes[0]) {
      this.#sized = new ResizeObserver(() => {
        this.#laneH = this.#lanes[0]?.clientHeight ?? 0
        this.#draw()
      })
      this.#sized.observe(this.#lanes[0])
    }
    this.#offSound = sound.subscribe(() => {
      this.#paintSound()
      if (!this.#running || this.#ended) {
        if (!audio.enabled) this.#stopSong()
        return
      }
      const now = performance.now()
      if (!audio.enabled) {
        this.#stopSong()
        this.#clock.wall(now)
      } else {
        this.#playSong(this.#clock.now(now))
      }
    })
  }

  #offSound: () => void
  #laneH = 0
  #sized: ResizeObserver | null = null

  #paintSound(): void {
    const on = audio.enabled
    this.#sound.dataset['on'] = String(on)
    this.#sound.textContent = on
      ? L('♪ 요미의 노래 (Dokkaebi Desk Morning)', '♪ Yomi’s song (Dokkaebi Desk Morning)')
      : L('소리 꺼짐 — 화면의 박자를 보고 해요', 'Sound off — follow the beat on screen')
  }

  // ── The song ───────────────────────────────────────────────────────────

  /**
   * Only from `start`, `resume` and the sound switch: after 시작 and the countdown, never before.
   * The clock waits at `at` until the song is heard there; with no song it runs in real time.
   */
  #playSong(at: number): void {
    const now = performance.now()
    if (!audio.enabled) {
      this.#clock.wall(now)
      return
    }
    if (!songEl) {
      songEl = new Audio()
      songEl.preload = 'auto'
      audio.mixer.assign(songEl, 'music')
    }
    const el = songEl
    this.#el = el
    if (!el.src.endsWith(SONG.src)) el.src = SONG.src
    audio.mixer.level(el, 0.5 * trimFor(SONG.src))
    // The room's own music steps out while the song plays; the world puts
    // it back when the game is left (src/app/world.ts). The same song played
    // on the ready card (11-30) is cut, not faded: it starts again from the
    // top on the beat, and two of it at once for 200 ms is an echo.
    audio.leaveRoom(200)
    audio.stopWorld(0)
    // Moved only if it is not there already (a start from the top, a resume from where it paused):
    // a needless seek is a wait, and Linux WebKit keeps saying `seeking` long after one (CI, 12-05).
    if (Math.abs(el.currentTime - at) > 0.05) {
      try { el.currentTime = at } catch { /* not seekable yet: from the top, and the clock finds it there */ }
    }
    this.#clock.follow(at, now)
    this.#asked = true
    const ask = ++this.#ask
    void el.play().then(() => {
      if (ask !== this.#ask) return
      if (!this.#running || this.#ended) el.pause()
    }).catch(() => {
      if (ask !== this.#ask) return
      // Refused (no gesture this browser will count, or no file): the
      // round goes on in silence, in real time, from where it is.
      this.#asked = false
      if (this.#running && !this.#ended && this.#el === el) this.#clock.wall(performance.now())
    })
  }

  /** What the song says this frame, for the clock. */
  #reading(): SongReading | null {
    const el = this.#el
    if (!el || !this.#asked) return null
    return { time: el.currentTime, flowing: !el.paused && !el.ended, ready: el.readyState >= 3 && !el.seeking }
  }

  #stopSong(): void {
    this.#asked = false
    this.#ask++
    this.#el?.pause()
  }

  start(): void {
    this.#running = true
    this.#t = 0
    this.#paintSound()
    this.#playSong(0)
  }

  pause(): void {
    this.#running = false
    this.#clock.stop(performance.now())
    this.#t = this.#clock.now(performance.now())
    this.#stopSong()
  }

  resume(): void {
    this.#running = true
    this.#playSong(this.#t)
  }

  destroy(): void {
    this.#running = false
    this.#sized?.disconnect()
    this.#offSound()
    this.#stopSong()
    this.#el = null
    this.#wrap.remove()
  }

  onInput(e: GameInputEvent): void {
    if (!this.#running || this.#ended) return
    if (e.kind !== 'PRESS' || !e.control?.startsWith('l')) return
    const lane = Number(e.control.slice(1))
    if (!(lane >= 0 && lane < LANES)) return
    const r = this.#round
    // When the key went down, not when a busy page got to it (./clock.ts).
    const now = performance.now()
    const at = e.at !== undefined && e.at <= now + 1 && now - e.at < 1000 ? e.at : now
    const ev = r.press(lane, this.#clock.when(at, now))
    flash(this.#pads[lane], 'is-pressed')
    if (ev.kind === 'hit') {
      this.#notes.get(ev.note)?.remove()
      this.#notes.delete(ev.note)
      flash(this.#lanes[lane], ev.judgement === 'perfect' ? 'is-perfect' : 'is-good')
      this.#judgeText(ev.judgement === 'perfect' ? 'PERFECT' : 'GOOD', ev.judgement)
      this.#host.sfx('rhythm_hit', 0.16)
      this.#host.root.dataset['press'] = `${++this.#presses}:${ev.judgement}:${(ev.offset * 1000).toFixed(1)}:${ev.note}`
      if (ev.mult >= 4 && !this.#fever) this.#feverOn()
    } else if (ev.kind === 'miss') {
      this.#notes.get(ev.note)?.classList.add('is-missed')
      this.#missed(lane, ev.early ? L('너무 빨라요', 'Too early') : '')
    } else {
      // A press with no note near: a little life, so mashing never pays.
      flash(this.#pads[lane], 'is-empty')
    }
    this.#paintMeters()
    this.#host.hud(r.score, this.#secondsLeft)
    if (r.out) this.#finish()
  }

  #judgeText(text: string, kind: string): void {
    this.#judge.textContent = text
    this.#judge.dataset['kind'] = kind
    flash(this.#judge, 'is-on')
  }

  #missed(lane: number, why: string): void {
    this.#judgeText(why ? `MISS · ${why}` : 'MISS', 'miss')
    flash(this.#lanes[lane], 'is-miss')
    flash(this.#life, 'is-hurt')
    if (this.#fever) this.#feverOff()
  }

  #feverOn(): void {
    this.#fever = true
    this.#stage.classList.add('is-fever')
    this.#toast.textContent = L(`FEVER! ${FEVER}콤보 — 점수 ×4`, `FEVER! ${FEVER} combo — points ×4`)
    floatText(this.#stage, 'FEVER ×4', 'is-gold rhythm__big', 1000)
    this.#host.sfx('star_get', 0.22)
  }

  #feverOff(): void {
    this.#fever = false
    this.#stage.classList.remove('is-fever')
  }

  #paintMeters(): void {
    const r = this.#round
    const life = Math.round(r.life)
    this.#lifeFill.style.width = `${(life / LIFE.max) * 100}%`
    this.#life.setAttribute('aria-valuenow', String(life))
    this.#life.dataset['low'] = String(life <= 30)
    setText(this.#mult, `×${r.mult}`)
    this.#mult.dataset['on'] = String(r.mult > 1)
    this.#mult.dataset['hot'] = String(r.mult >= 4)
    this.#host.root.dataset['life'] = String(life)
  }

  step(dt: number, secondsLeft: number): void {
    if (!this.#running || this.#ended) return
    // The song is the clock (./clock.ts): read where it is, and draw and judge by that.
    const now = performance.now()
    const clock = this.#clock
    const el = this.#el
    // The song is a little shorter than the round (59.6 s of 60): past its end, real time.
    if (el && el.ended && (clock.mode === 'song' || clock.mode === 'lost')) clock.wall(now)
    clock.read(this.#reading(), now)
    const to = clock.seekTo(now)
    if (to !== null && el) {
      // It stalled and has not come back: put it where the round is.
      try { el.currentTime = to } catch { /* not seekable: it is found wherever it plays */ }
      if (el.paused && audio.enabled) void el.play().catch(() => undefined)
    }
    const before = this.#t
    this.#t = clock.now(now)
    // The round's clock is the shell's and runs a frame at a time; what the song did not move
    // (waiting for it to start or to buffer) is given back, so the round never ends ahead of its song.
    const behind = Math.min(dt, 64) - (this.#t - before) * 1000
    if (behind > 0) this.#host.wait?.(behind)
    // …and it ends with the song's own minute, which a slow machine (whose shell clock runs slow) reaches first.
    const left = Math.max(0, Math.min(secondsLeft, RHYTHM_SECONDS - this.#t))
    this.#secondsLeft = left
    for (const ev of this.#round.advance(this.#t)) {
      if (ev.kind === 'miss') {
        this.#notes.get(ev.note)?.classList.add('is-missed')
        this.#missed(ev.lane, '')
      } else if (ev.kind === 'dropStart') {
        this.#stage.classList.add('is-drop')
        this.#say.textContent = L('“앗, 헤드폰이…!” 음표가 훨씬 빨라져요. 버텨요!', '“Oh no, my headphones…!” The notes speed up. Hang on!')
        this.#toast.textContent = L('헤드폰 드롭! 끝까지 버티면 보너스', 'Headphone drop! Survive it for a bonus')
        this.#host.sfx('round_tick', 0.3)
      } else if (ev.kind === 'dropEnd') {
        this.#stage.classList.remove('is-drop')
        this.#say.textContent = L('“휴, 다시 썼다~” 끝까지 가 봐요!', '“Phew, got them back on~” Keep going!')
        const text = ev.clean ? L(`완벽한 드롭! +${ev.bonus}`, `Clean drop! +${ev.bonus}`) : L(`드롭 통과! +${ev.bonus}`, `Drop survived! +${ev.bonus}`)
        this.#toast.textContent = text
        floatText(this.#stage, text, 'is-gold rhythm__big', 1200)
        this.#host.sfx('star_get', 0.26)
      }
    }
    this.#paintMeters()
    if (this.#round.out) {
      this.#draw()
      this.#finish()
      return
    }
    const half = Math.floor((this.#t - SONG.offset) / (BEAT / 2))
    if (half !== this.#half && this.#t >= SONG.offset) {
      this.#half = half
      if (this.#round.drop === 'on') {
        // Reduced motion: no pulse, the line changes colour on every half beat instead.
        if (this.#host.reduced) this.#line.classList.toggle('is-alt', half % 2 === 0)
        else flash(this.#line, 'is-pulse')
      }
    }
    const beat = Math.floor((this.#t - SONG.offset) / BEAT)
    if (beat !== this.#beat && this.#t >= SONG.offset) {
      this.#beat = beat
      flash(this.#lamp, 'is-beat')
      if (!this.#host.reduced) this.#yomi.src = this.#dancer.src = DANCE[beat % DANCE.length]!
    }
    this.#draw()
    this.#host.hud(this.#round.score, left)
    this.#host.root.dataset['t'] = this.#t.toFixed(3)
    this.#host.root.dataset['tAt'] = now.toFixed(1)
    this.#host.root.dataset['hits'] = String(this.#round.perfect + this.#round.good)
    // The round's song is playing: asked for and not paused — whether or not play() has settled yet
    // (Linux WebKit plays for seconds before it does, CI 12-05).
    this.#host.root.dataset['audio'] = this.#asked && el !== null && !el.paused ? 'on' : 'off'
    this.#host.root.dataset['clock'] = clock.waiting ? 'waiting' : clock.mode
    if (left <= 0) this.#finish()
  }

  #draw(): void {
    const t = this.#t
    const seen = new Set<number>()
    for (const n of this.#round.visible(t)) {
      seen.add(n.id)
      let el = this.#notes.get(n.id)
      if (!el) {
        el = document.createElement('span')
        el.className = `rhythm__note${n.drop ? ' is-fast' : ''}${n.chord ? ' is-chord' : ''}`
        el.innerHTML = NOTE
        el.dataset['note'] = String(n.id)
        el.dataset['time'] = n.time.toFixed(3)
        this.#lanes[n.lane]?.append(el)
        this.#notes.set(n.id, el)
      }
      // 0 at the top, LINE at the line, a little past it after: as a share of the lane's height,
      // moved by transform (the note stays at top 0; its CSS `translate` still centres it).
      const y = (1 - (n.time - t) / n.lead) * LINE
      el.style.transform = `translate3d(0, ${(y * this.#laneH).toFixed(1)}px, 0)`
    }
    for (const [id, el] of this.#notes) {
      if (seen.has(id)) continue
      el.remove()
      this.#notes.delete(id)
    }
    const c = this.#round.combo
    setText(this.#combo, c >= 3 ? `${c} COMBO` : '')
    this.#combo.dataset['hot'] = String(c >= FEVER)
  }

  #finish(): void {
    if (this.#ended) return
    this.#ended = true
    this.#running = false
    this.#stopSong()
    const r = this.#round
    const out = r.out
    if (out) {
      this.#host.sfx('game_fail', 0.24)
      this.#say.textContent = L('“헉, 박자를 놓쳤어…” 다시 해 봐요!', '“Oops, I lost the beat…” Try again!')
    }
    const tally = L(`PERFECT ${r.perfect} · GOOD ${r.good} · MISS ${r.missed} · 최고 ${r.bestCombo}콤보`, `PERFECT ${r.perfect} · GOOD ${r.good} · MISS ${r.missed} · best combo ${r.bestCombo}`)
    const drop = r.dropBonus ? L(` · 드롭 +${r.dropBonus}`, ` · drop +${r.dropBonus}`) : ''
    this.#host.hud(r.score, out ? this.#secondsLeft : 0)
    this.#host.end({
      score: r.score,
      reason: out ? 'caught' : 'time',
      detail: out
        ? L(`체력이 바닥났어요 · ${tally}`, `Out of life · ${tally}`)
        : `${tally}${drop}`,
      stars: starsFor(r.score, r.max, out),
      success: !out,
    })
  }
}
