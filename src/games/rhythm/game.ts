/**
 * 요미의 리듬 게임 (EUNGARAGE 2.0). The rules are ./round.ts.
 *
 * Three lanes; notes fall to the line on the beat of the garage's own song.
 * The song starts only when the round does — after the visitor has pressed
 * 시작 and the countdown has run — and only if the site's sound is on. With
 * the sound off the round is the same round: the notes and YOMI's beat lamp
 * keep the time. Loaded on demand (./def.ts).
 */
import { L } from '@/systems/i18n'
import { audio } from '@/systems/audio'
import { seededRandom } from '@/scenes/npc'
import { LANES, LEAD, RHYTHM_SECONDS, RhythmRound, SONG, chart, starsFor } from '@/games/rhythm/round'
import { NOTE } from '@/games/v2/icons'
import { frame } from '@/games/v2/art'
import { seedFrom } from '@/games/v2/rand'
import { flash, frameGame, warm } from '@/games/v2/ui'
import type { GameHost, GameInstance } from '@/games/types'
import type { GameInputEvent } from '@/games/input'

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
  #running = false
  #ended = false
  /** The song's own time, in seconds. */
  #t = 0
  #stepAt = 0
  #beat = -1
  #el: HTMLAudioElement | null = null
  #playing = false
  #secondsLeft = RHYTHM_SECONDS

  constructor(host: GameHost) {
    this.#host = host
    const seed = seedFrom('rhythmseed')
    this.#round = new RhythmRound(chart(seed ? seededRandom(seed) : Math.random, RHYTHM_SECONDS))
    warm(DANCE)
    this.#wrap = frameGame(host, 'rhythm', `
      <div class="v2g__top">
        <img class="rhythm__yomi" src="${DANCE[0]}" alt="" width="78" height="70" decoding="async">
        <p class="v2g__line"><b>${L('요미', 'YOMI')}</b> ${L('“이 장면엔 이런 음악이 어때~?” 음표가 선에 닿을 때 눌러요.', '“How about this tune~?” Press as each note reaches the line.')}</p>
        <p class="rhythm__sound" data-sound></p>
      </div>
      <div class="rhythm__stage">
        <span class="rhythm__lamp" aria-hidden="true"></span>
        <img class="rhythm__dancer" src="${DANCE[0]}" alt="" width="180" height="162" decoding="async">
        <div class="rhythm__lanes" style="--line:${LINE * 100}%">
          ${Array.from({ length: LANES }, (_, i) => `<div class="rhythm__lane" data-lane="${i}"><span class="rhythm__target" aria-hidden="true">${NOTE}</span></div>`).join('')}
        </div>
        <p class="rhythm__judge" aria-live="off"></p>
        <p class="rhythm__combo" aria-live="off"></p>
      </div>
      <div class="rhythm__pads">
        ${Array.from({ length: LANES }, (_, i) => `<button type="button" class="rhythm__pad" data-control="l${i}" data-lane="${i}" aria-label="${L(`${i + 1}번 줄`, `Lane ${i + 1}`)}"><b aria-hidden="true">${KEYS[i]}</b></button>`).join('')}
      </div>
      <p class="v2g__toast visually-hidden" role="status"></p>`)
    this.#lanes = [...this.#wrap.querySelectorAll<HTMLElement>('.rhythm__lane')]
    this.#pads = [...this.#wrap.querySelectorAll<HTMLButtonElement>('.rhythm__pad')]
    this.#judge = this.#wrap.querySelector('.rhythm__judge')!
    this.#combo = this.#wrap.querySelector('.rhythm__combo')!
    this.#yomi = this.#wrap.querySelector('.rhythm__yomi')!
    this.#dancer = this.#wrap.querySelector('.rhythm__dancer')!
    this.#lamp = this.#wrap.querySelector('.rhythm__lamp')!
    this.#sound = this.#wrap.querySelector('[data-sound]')!
    this.#paintSound()
    this.#draw()
  }

  #paintSound(): void {
    const on = audio.enabled
    this.#sound.dataset['on'] = String(on)
    this.#sound.textContent = on
      ? L('♪ 차고의 노래 (GARAGE 88.1)', '♪ The garage’s song (GARAGE 88.1)')
      : L('소리 꺼짐 — 화면의 박자를 보고 해요', 'Sound off — follow the beat on screen')
  }

  // ── The song ───────────────────────────────────────────────────────────

  /** Only from `start`: after 시작 and the countdown. Never before. */
  #playSong(at: number): void {
    if (!audio.enabled) return
    if (!songEl) {
      songEl = new Audio()
      songEl.preload = 'auto'
      audio.mixer.assign(songEl, 'music')
    }
    const el = songEl
    this.#el = el
    if (!el.src.endsWith(SONG.src)) el.src = SONG.src
    audio.mixer.level(el, 0.5)
    // The room's own music steps out while the song plays; the world puts
    // it back when the game is left (src/app/world.ts).
    audio.leaveRoom(200)
    audio.stopWorld(200)
    try { el.currentTime = at } catch { /* not seekable yet: from the top */ }
    void el.play().then(() => {
      if (!this.#running || this.#ended) el.pause()
      else this.#playing = true
    }).catch(() => {
      // Refused (no gesture this browser will count, or no file): the
      // round goes on in silence, on its own clock.
      this.#playing = false
    })
  }

  #stopSong(): void {
    this.#playing = false
    this.#el?.pause()
  }

  start(): void {
    this.#running = true
    this.#t = 0
    this.#stepAt = performance.now()
    this.#paintSound()
    this.#playSong(0)
  }

  pause(): void {
    this.#running = false
    this.#stopSong()
  }

  resume(): void {
    this.#running = true
    this.#stepAt = performance.now()
    this.#playSong(this.#t)
  }

  destroy(): void {
    this.#running = false
    this.#stopSong()
    this.#el = null
    this.#wrap.remove()
  }

  /** The song's time right now, between two frames. */
  #now(): number {
    return this.#t + Math.min(0.05, Math.max(0, (performance.now() - this.#stepAt) / 1000))
  }

  onInput(e: GameInputEvent): void {
    if (!this.#running || this.#ended) return
    if (e.kind !== 'PRESS' || !e.control?.startsWith('l')) return
    const lane = Number(e.control.slice(1))
    if (!(lane >= 0 && lane < LANES)) return
    const ev = this.#round.press(lane, this.#now())
    flash(this.#pads[lane], 'is-pressed')
    if (ev.kind === 'hit') {
      this.#notes.get(ev.note)?.remove()
      this.#notes.delete(ev.note)
      flash(this.#lanes[lane], ev.judgement === 'perfect' ? 'is-perfect' : 'is-good')
      this.#say(ev.judgement === 'perfect' ? 'PERFECT' : 'GOOD', ev.judgement)
      this.#host.sfx('rhythm_hit', 0.16)
    }
    this.#host.hud(this.#round.score, this.#secondsLeft)
  }

  #say(text: string, kind: string): void {
    this.#judge.textContent = text
    this.#judge.dataset['kind'] = kind
    flash(this.#judge, 'is-on')
  }

  step(dt: number, secondsLeft: number): void {
    if (!this.#running || this.#ended) return
    this.#secondsLeft = secondsLeft
    const s = Math.min(dt, 64) / 1000
    this.#t += s
    this.#stepAt = performance.now()
    // With the song playing, its clock is the clock: drift is eased out, a
    // jump (a stall, a seek) is taken at once.
    const el = this.#el
    if (el && this.#playing && !el.paused && el.readyState >= 2) {
      const d = el.currentTime - this.#t
      if (Math.abs(d) > 0.25) this.#t = el.currentTime
      else this.#t += d * 0.12
    }
    for (const ev of this.#round.advance(this.#t)) {
      if (ev.kind === 'miss') {
        this.#notes.get(ev.note)?.classList.add('is-missed')
        this.#say('MISS', 'miss')
      }
    }
    const beat = Math.floor((this.#t - SONG.offset) / BEAT)
    if (beat !== this.#beat && this.#t >= SONG.offset) {
      this.#beat = beat
      flash(this.#lamp, 'is-beat')
      if (!this.#host.reduced) this.#yomi.src = this.#dancer.src = DANCE[beat % DANCE.length]!
    }
    this.#draw()
    this.#host.hud(this.#round.score, secondsLeft)
    this.#host.root.dataset['t'] = this.#t.toFixed(2)
    this.#host.root.dataset['hits'] = String(this.#round.perfect + this.#round.good)
    this.#host.root.dataset['audio'] = this.#playing ? 'on' : 'off'
    if (secondsLeft <= 0) this.#finish()
  }

  #draw(): void {
    const t = this.#t
    const seen = new Set<number>()
    for (const n of this.#round.visible(t)) {
      seen.add(n.id)
      let el = this.#notes.get(n.id)
      if (!el) {
        el = document.createElement('span')
        el.className = 'rhythm__note'
        el.innerHTML = NOTE
        el.dataset['note'] = String(n.id)
        el.dataset['time'] = n.time.toFixed(3)
        this.#lanes[n.lane]?.append(el)
        this.#notes.set(n.id, el)
      }
      // 0 at the top, LINE at the line, a little past it after.
      const y = (1 - (n.time - t) / LEAD) * LINE
      el.style.top = `${(y * 100).toFixed(2)}%`
    }
    for (const [id, el] of this.#notes) {
      if (seen.has(id)) continue
      el.remove()
      this.#notes.delete(id)
    }
    const c = this.#round.combo
    this.#combo.textContent = c >= 3 ? `${c} COMBO` : ''
  }

  #finish(): void {
    if (this.#ended) return
    this.#ended = true
    this.#running = false
    this.#stopSong()
    const r = this.#round
    this.#host.end({
      score: r.score,
      reason: 'time',
      detail: L(`PERFECT ${r.perfect} · GOOD ${r.good} · MISS ${r.missed} · 최고 ${r.bestCombo}콤보`, `PERFECT ${r.perfect} · GOOD ${r.good} · MISS ${r.missed} · best combo ${r.bestCombo}`),
      stars: starsFor(r.score, r.max),
      success: true,
    })
  }
}
