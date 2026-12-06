/**
 * Runs one mini-game at a time, in front of the room.
 *
 * The things every game would otherwise have to remember are done here once:
 * a ready screen with the controls on it, pausing the moment the tab or the
 * window loses focus and resuming only when asked, the result with the best
 * score for this browser, and getting back to the garage with nothing left
 * ticking. A game is mounted into a box and told start / pause / resume /
 * destroy; that is the whole contract (src/games/types.ts).
 *
 * The layer is fixed over everything, takes every touch it is given so the
 * page underneath cannot scroll or zoom while a thumb is on a button, and is
 * removed from the document — not hidden — between games.
 */
import { audio } from '@/systems/audio'
import { sound } from '@/systems/sound'
import { L } from '@/systems/i18n'
import { motion } from '@/systems/motion'
import { ticker } from '@/systems/tick'
import { RoundClock } from '@/games/clock'
import { GameInput } from '@/games/input'
import { GameStateMachine, type GameState } from '@/games/state'
import { bestFor, persistent, record } from '@/games/scores'
import type { GameDef, GameInstance, GameResult } from '@/games/types'
import { ARCADE } from '@/data/arcade'
import { setText } from '@/games/text'

export type RunnerState = GameState

/** How long "3, 2, 1" takes, and how long each number is up. */
const COUNT_FROM = 3
const COUNT_STEP = 700

export interface RunnerHost {
  /**
   * A game opened or closed: the room should stop or start behind it. The id
   * comes with it because not every game wants the same room — one of them
   * is played *in* the garage and needs it left alive behind the layer.
   */
  readonly onOpenChange?: (open: boolean, gameId: string) => void
  /**
   * Where leaving the game goes back to, as the button says it (PHASE 10):
   * the garage when the game was opened from the room, the playground when
   * it was opened from one of its buildings.
   */
  readonly exitLabel?: () => string
  /**
   * Leaving is a way out of a world, not a click that makes things vanish
   * (WORLD 2.1): when this is given, quitting hands the actual `close` to it,
   * and it decides when — after the screen has been covered, say.
   */
  readonly leave?: (close: () => void) => Promise<void>
  /** The arcade machine's menu opened or closed (EUNGARAGE 2.0). */
  readonly onPickerChange?: (open: boolean) => void
}

const REASON_LABEL: Record<GameResult['reason'], string> = {
  time: L('시간 종료', 'Time up'),
  caught: L('발각', 'Caught'),
  quit: L('중단', 'Stopped'),
  done: L('완료', 'Clear'),
}

/**
 * The shell's own stylesheet for the start screen's pictures, the pause
 * button and the arcade's cartridge look (src/games/v2/arcade2.css). Fetched
 * with the first game opened, not with every page: the site's main
 * stylesheet has a budget (e2e/perf-k.spec.ts) and the games are a room most
 * visits never open.
 */
let shellCss: Promise<unknown> | null = null
const loadShellCss = (): Promise<unknown> =>
  (shellCss ??= import('@/games/v2/arcade2.css').catch((err: unknown) => {
    shellCss = null
    throw err
  }))

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export class GameRunner {
  #root: HTMLElement
  #host: RunnerHost
  #machine = new GameStateMachine((to) => this.#onState(to))
  #def: GameDef | null = null
  #game: GameInstance | null = null
  #layer: HTMLElement | null = null
  #box: HTMLElement | null = null
  #overlay: HTMLElement | null = null
  #hudScore: HTMLElement | null = null
  #hudTime: HTMLElement | null = null
  #pauseBtn: HTMLButtonElement | null = null
  #picker: HTMLElement | null = null
  #lastFocus: HTMLElement | null = null
  #offs: (() => void)[] = []
  /** The round clock, for games that let the runner drive them. */
  #clock: RoundClock | null = null
  #input: GameInput | null = null
  /** The one subscription. Everything in a round is stepped from here. */
  #tick: (() => void) | null = null
  #countLeft = 0
  /** The number last shown in "3, 2, 1", so each one ticks once. */
  #lastCount = 0
  #score = 0

  constructor(root: HTMLElement, host: RunnerHost = {}) {
    this.#root = root
    this.#host = host
  }

  get state(): RunnerState {
    return this.#machine.state
  }

  /** Seconds on the round clock, or null for a game that keeps its own. */
  get secondsLeft(): number | null {
    return this.#clock ? this.#clock.left : null
  }

  get #state(): RunnerState {
    return this.#machine.state
  }

  /**
   * The pause button exists while there is something to pause — a thumb's
   * way to the pause screen, beside the ✕ — and is gone otherwise.
   */
  #onState(to: RunnerState): void {
    if (this.#layer) this.#layer.dataset['state'] = to
    const want = to === 'PLAYING' || to === 'COUNTDOWN'
    if (want && !this.#pauseBtn && this.#layer) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'game__quit game__pause'
      btn.dataset['gamePause'] = ''
      btn.setAttribute('aria-label', L('일시정지', 'Pause'))
      btn.innerHTML = '<span aria-hidden="true">Ⅱ</span>'
      btn.addEventListener('click', () => this.pause())
      this.#layer.querySelector('[data-game-quit]')?.before(btn)
      this.#pauseBtn = btn
    } else if (!want && this.#pauseBtn) {
      // Focus on it goes to the shell, not to the page behind.
      if (document.activeElement === this.#pauseBtn) this.#layer?.querySelector<HTMLElement>('[data-game-shell]')?.focus()
      this.#pauseBtn.remove()
      this.#pauseBtn = null
    }
  }

  /** The arcade machine's menu is up (EUNGARAGE 2.0). */
  get isPicking(): boolean {
    return !!this.#picker
  }

  /**
   * The arcade machine in the garage: its games as cartridges, one press to
   * play. Not a game state — nothing runs behind it — just a menu in the
   * same layer, gone the moment a game is chosen or the visitor leaves.
   */
  pick(defs: readonly GameDef[], heading = L('차고 아케이드', 'Garage arcade')): void {
    if (this.isOpen) return
    this.#closePicker(false)
    this.#lastFocus = document.activeElement as HTMLElement | null
    const layer = document.createElement('div')
    layer.className = 'game-layer game-picker-layer'
    layer.dataset['skin'] = 'v2'
    layer.style.opacity = '0'
    const shown = (): void => { layer.style.opacity = '' }
    void loadShellCss().then(shown, shown)
    setTimeout(shown, 2500)
    layer.innerHTML = `
      <div class="game game-picker" role="dialog" aria-modal="true" aria-labelledby="gamePickerTitle" tabindex="-1" data-game-picker>
        <header class="game__bar">
          <h2 class="game__title" id="gamePickerTitle">${esc(heading)}</h2>
          <span></span><span></span>
          <button class="game__quit" type="button" data-picker-close aria-label="${L('닫기', 'Close')}">✕</button>
        </header>
        <ul class="game-picker__list">${defs.map((d) => `
          <li><button type="button" class="game-picker__cart" data-pick="${esc(d.id)}">
            ${d.who ? `<img src="/assets/images/crew-mochi/${esc(d.who)}/${esc(d.who)}_portrait.webp" alt="" width="64" height="64" loading="lazy" decoding="async">` : ''}
            <b>${d.title}</b><small>${bestFor(d.id) ? L(`최고 ${bestFor(d.id)}점`, `Best ${bestFor(d.id)}`) : L(`${d.seconds}초`, `${d.seconds} s`)}</small>
          </button></li>`).join('')}
        </ul>
      </div>`
    const onClick = (e: MouseEvent): void => {
      const t = e.target as HTMLElement
      if (t.closest('[data-picker-close]')) return this.#closePicker()
      const id = t.closest<HTMLElement>('[data-pick]')?.dataset['pick']
      const def = id ? defs.find((d) => d.id === id) : undefined
      if (def) {
        const back = this.#lastFocus
        this.#closePicker(false)
        this.open(def)
        // Leaving the game goes back to where the visitor was before the menu.
        this.#lastFocus = back
      }
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      this.#closePicker()
    }
    layer.addEventListener('click', onClick)
    document.addEventListener('keydown', onKey, true)
    this.#pickerOff = () => document.removeEventListener('keydown', onKey, true)
    this.#root.append(layer)
    this.#root.hidden = false
    this.#picker = layer
    this.#host.onPickerChange?.(true)
    layer.querySelector<HTMLElement>('[data-pick]')?.focus()
  }

  #pickerOff: (() => void) | null = null

  #closePicker(restore = true): void {
    if (!this.#picker) return
    this.#pickerOff?.()
    this.#pickerOff = null
    this.#picker.remove()
    this.#picker = null
    if (!this.isOpen) this.#root.hidden = true
    this.#host.onPickerChange?.(false)
    if (restore) {
      this.#lastFocus?.focus()
      this.#lastFocus = null
    }
  }

  get isOpen(): boolean {
    return this.#state !== 'CLOSED'
  }

  open(def: GameDef): void {
    if (this.isOpen) this.close()
    this.#closePicker(false)
    this.#def = def
    this.#lastFocus = document.activeElement as HTMLElement | null
    const touch = matchMedia('(hover: none), (pointer: coarse)').matches
    const layer = document.createElement('div')
    layer.className = 'game-layer'
    layer.dataset['game'] = def.id
    if (def.skin) layer.dataset['skin'] = def.skin
    // Unseen until the shell's stylesheet is in (a moment, once), so the
    // start screen never shows half-dressed. Opacity, not visibility: the
    // shell takes focus straight away and a hidden element cannot.
    layer.style.opacity = '0'
    const shown = (): void => { layer.style.opacity = '' }
    void loadShellCss().then(shown, shown)
    setTimeout(shown, 2500)
    layer.innerHTML = `
      <div class="game" role="dialog" aria-modal="true" aria-labelledby="gameTitle" tabindex="-1" data-game-shell>
        <header class="game__bar">
          <h2 class="game__title" id="gameTitle">${def.title}</h2>
          <div class="game__hud" aria-live="off">
            <span class="game__hudItem"><span class="game__hudLabel">${L('점수', 'Score')}</span><b data-game-score>0</b></span>
            <span class="game__hudItem"><span class="game__hudLabel">${L('남은 시간', 'Time')}</span><b data-game-time>${def.seconds}</b></span>
          </div>
          <button class="game__quit game__sound" type="button" data-game-sound></button>
          <button class="game__quit" type="button" data-game-quit aria-label="${L('게임 나가기', 'Leave the game')}">✕</button>
        </header>
        <div class="game__box" data-game-box></div>
        <div class="game__overlay" data-game-overlay hidden></div>
      </div>`
    this.#root.append(layer)
    this.#root.hidden = false
    this.#layer = layer
    this.#box = layer.querySelector('[data-game-box]')!
    this.#overlay = layer.querySelector('[data-game-overlay]')!
    this.#hudScore = layer.querySelector('[data-game-score]')!
    this.#hudTime = layer.querySelector('[data-game-time]')!

    // The page must not move under a thumb that is on a button.
    const swallow = (e: Event): void => {
      if (e.cancelable) e.preventDefault()
    }
    layer.addEventListener('touchmove', swallow, { passive: false })
    layer.addEventListener('wheel', swallow, { passive: false })
    this.#offs.push(() => {
      layer.removeEventListener('touchmove', swallow)
      layer.removeEventListener('wheel', swallow)
    })

    layer.querySelector('[data-game-quit]')!.addEventListener('click', () => this.#quit())

    // The game covers the page, and with it the nav's sound switch: a game
    // opened from a link with the sound off needs its own (11-26). Same
    // preference as the nav's — the press is the gesture that unlocks audio.
    const soundBtn = layer.querySelector<HTMLButtonElement>('[data-game-sound]')!
    const paintSound = (on: boolean): void => {
      soundBtn.setAttribute('aria-pressed', String(on))
      soundBtn.dataset['state'] = on ? 'on' : 'off'
      soundBtn.setAttribute('aria-label', on ? L('소리 끄기', 'Turn sound off') : L('소리 켜기', 'Turn sound on'))
      soundBtn.innerHTML = `<span aria-hidden="true">${on ? '🔊' : '🔇'}</span>`
    }
    paintSound(sound.enabled)
    const onSound = (): void => {
      void sound.toggle().then(() => {
        paintSound(sound.enabled)
        if (sound.enabled) audio.unlock()
      })
    }
    soundBtn.addEventListener('click', onSound)
    const offSound = sound.subscribe(paintSound)
    this.#offs.push(() => {
      soundBtn.removeEventListener('click', onSound)
      offSound()
    })

    // Losing the tab or the window is a pause, never a silent loss. Coming
    // back is a button, not automatic: the visitor came back to a paused game
    // and may not be ready for it to be running.
    const onVis = (): void => {
      if (document.visibilityState !== 'visible') this.pause()
    }
    const onBlur = (): void => this.pause()
    document.addEventListener('visibilitychange', onVis)
    addEventListener('blur', onBlur)
    this.#offs.push(() => {
      document.removeEventListener('visibilitychange', onVis)
      removeEventListener('blur', onBlur)
    })

    const onKey = (e: KeyboardEvent): void => {
      if (this.#state === 'CLOSED') return
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        if (this.#state === 'PLAYING') this.pause()
        else this.#quit()
        return
      }
      if ((e.key === 'Enter' || e.key === ' ') && this.#state === 'READY') {
        e.preventDefault()
        this.#countdown()
      }
    }
    // Capture, so the room's own key handling never sees a game key.
    document.addEventListener('keydown', onKey, true)
    this.#offs.push(() => document.removeEventListener('keydown', onKey, true))

    this.#mount(touch)
    this.#machine.to('READY')
    this.#host.onOpenChange?.(true, def.id)
    this.#ready(touch)
    layer.querySelector<HTMLElement>('[data-game-shell]')?.focus()
  }

  #mount(touch: boolean): void {
    if (!this.#def || !this.#box) return
    const def = this.#def
    this.#box.textContent = ''
    this.#score = 0
    this.#hud(0, def.seconds)
    this.#game = def.mount({
      root: this.#box,
      reduced: motion.reduced,
      touch,
      end: (r) => this.#result(r),
      sfx: (name, volume) => {
        audio.play(name, volume)
        // POKO turning round is the cue that matters; the music steps back
        // for a moment so it is never lost under it.
        if (name === 'poko_turn') audio.duck(1400)
      },
      hud: (score, seconds) => {
        this.#score = score
        this.#hud(score, seconds)
      },
      wait: (ms) => {
        this.#clock?.give(ms)
      },
      penalty: (ms) => {
        this.#clock?.take(ms)
        if (this.#clock) this.#hud(this.#score, this.#clock.left)
      },
    })
    // A game that implements `step` is driven by the runner: it gets the
    // shared clock and the shared input, and starts no timer and adds no
    // listener of its own. One that does not is on its own for both, which
    // is how `build` has always worked.
    if (this.#game.step) {
      this.#clock = new RoundClock(def.seconds)
      this.#input = new GameInput({
        root: this.#box,
        ...(def.holdKeys ? { holdKeys: def.holdKeys } : {}),
        ...(def.controlKeys ? { controls: def.controlKeys } : {}),
        on: (event) => {
          // Never while paused, counting down or finished. The manager
          // already stops sending when disabled; this is the second lock,
          // because an input that reaches a game that is not running is the
          // bug that makes a paused game scoreable.
          if (this.#state !== 'PLAYING') return
          this.#game?.onInput?.(event)
        },
      })
      this.#input.setEnabled(false)
    }
  }

  /**
   * One subscription for the whole round: the countdown, the clock and the
   * game's own frame, in that order. Started when a round starts and dropped
   * the moment it is not needed, so nothing is subscribed while a result is
   * on screen or a game is closed.
   */
  #run(): void {
    if (this.#tick) return
    this.#tick = ticker.subscribe((info) => this.#frame(info.delta), 40)
  }

  #stop(): void {
    this.#tick?.()
    this.#tick = null
  }

  #frame(delta: number): void {
    const dt = Math.min(delta, 64)
    if (this.#state === 'COUNTDOWN') {
      this.#countLeft -= dt
      const n = Math.ceil(this.#countLeft / COUNT_STEP)
      this.#countdownFace(n)
      if (this.#countLeft <= 0) this.#begin()
      return
    }
    if (this.#state !== 'PLAYING') return
    const clock = this.#clock
    if (clock) {
      const over = clock.step(dt)
      this.#hud(this.#score, clock.left)
      this.#game?.step?.(dt, clock.left)
      if (over && this.#state === 'PLAYING') {
        this.#result({
          score: this.#score,
          reason: 'time',
          detail: L(`${this.#def?.seconds ?? 0}초를 채웠습니다`, `You played all ${this.#def?.seconds ?? 0} seconds`),
          success: true,
        })
      }
      return
    }
    this.#game?.step?.(dt, 0)
  }

  #hud(score: number, seconds: number): void {
    // Called every frame by a game that runs on frames: only a number that changed is written (./text.ts).
    setText(this.#hudScore, String(score))
    setText(this.#hudTime, String(Math.max(0, Math.ceil(seconds))))
  }

  #show(html: string): void {
    if (!this.#overlay) return
    this.#overlay.innerHTML = html
    this.#overlay.hidden = false
    // The pause screen deliberately has no autofocus: the visitor was very
    // likely holding Space when the window went, and a focused 계속 button
    // would take that as a click. Resuming is a decision, so it is a click or
    // a Tab-and-Enter, never the key that was already down.
    const auto = this.#overlay.querySelector<HTMLElement>('[data-autofocus]')
    if (auto) auto.focus()
    else this.#layer?.querySelector<HTMLElement>('[data-game-shell]')?.focus()
  }

  #hide(): void {
    if (this.#overlay) {
      this.#overlay.hidden = true
      this.#overlay.innerHTML = ''
    }
  }

  #ready(touch: boolean): void {
    const def = this.#def!
    const best = bestFor(def.id) || undefined
    // The start screen (EUNGARAGE 2.0): the studio's mark, whose game it is,
    // the name, then how to play — for every game, pixel or pastel.
    const who = def.who ? `<img class="game__who" src="/assets/images/crew-mochi/${esc(def.who)}/${esc(def.who)}_portrait.webp" alt="" width="96" height="96" decoding="async">` : ''
    this.#show(`
      <div class="game__card game__card--ready" data-game-ready>
        <div class="game__intro">
          <img class="game__mark" src="/assets/images/brand/v3/icon-128.png" alt="EUNGARAGE" width="56" height="56" decoding="async">
          ${who}
          <p class="game__name">${def.title}</p>
        </div>
        <p class="game__howto">${L('이렇게 놀아요', 'How to play')}</p>
        <p class="game__hint">${def.hint}</p>
        <ul class="game__controls">
          ${def.controls.map((c) => `<li><kbd>${touch ? c.touch : c.keys}</kbd><span>${c.does}</span></li>`).join('')}
        </ul>
        <p class="game__meta">${L(`${def.seconds}초 한 판`, `${def.seconds}-second round`)}${best !== undefined ? L(` · 최고 ${best}점`, ` · best ${best}`) : ''}</p>
        <div class="game__actions">
          <button class="game__btn game__btn--primary" type="button" data-game-start data-autofocus>${L('시작', 'Start')}</button>
          <button class="game__btn" type="button" data-game-exit>${this.#exitLabel()}</button>
        </div>
      </div>`)
    this.#overlay!.querySelector('[data-game-start]')!.addEventListener('click', () => this.#countdown())
    this.#overlay!.querySelector('[data-game-exit]')!.addEventListener('click', () => this.#quit())
  }

  /**
   * Three, two, one.
   *
   * Not decoration: the round starts on a key or a tap, and starting the
   * clock on the same gesture means the first second of every round is spent
   * finding out where everything is. It is also the one place a game can be
   * safely re-entered from — a retry goes through it, so nothing has to
   * decide whether a fresh round is "resumed".
   */
  #countdown(): void {
    if (!this.#game) return
    if (!this.#machine.to('COUNTDOWN')) return
    // A gesture has happened by now; let the site's player know — and start the game's own song
    // if a link opened the game before any gesture could (11-30).
    audio.wake()
    this.#hide()
    this.#lastCount = 0
    this.#countLeft = motion.reduced ? 1 : COUNT_FROM * COUNT_STEP
    this.#countdownFace(COUNT_FROM)
    this.#run()
  }

  #countdownFace(n: number): void {
    if (!this.#overlay) return
    if (n <= 0) {
      this.#hide()
      return
    }
    if (n !== this.#lastCount) {
      this.#lastCount = n
      audio.play('round_tick', 0.4)
    }
    this.#overlay.hidden = false
    this.#overlay.innerHTML =
      `<p class="game__count" aria-live="assertive" data-game-count>${n}</p>`
  }

  /** The countdown reached zero. */
  #begin(): void {
    if (!this.#machine.to('PLAYING')) return
    this.#hide()
    audio.play('game_start', 0.3)
    this.#clock?.reset()
    this.#clock?.start()
    this.#input?.setEnabled(true)
    this.#game?.start()
  }

  pause(): void {
    if (!this.#machine.is('PLAYING', 'COUNTDOWN')) return
    if (!this.#machine.to('PAUSED')) return
    // Let go of everything held first, and say it was not the player who let
    // go. Somebody who alt-tabs with Space down must not come back still
    // holding it.
    this.#input?.setEnabled(false)
    this.#clock?.pause()
    this.#stop()
    this.#game?.pause()
    this.#show(`
      <div class="game__card" data-game-paused>
        <p class="game__hint">${L('일시정지', 'Paused')}</p>
        <div class="game__actions">
          <button class="game__btn game__btn--primary" type="button" data-game-resume>${L('계속', 'Resume')}</button>
          <button class="game__btn" type="button" data-game-restart>${L('처음부터', 'Restart')}</button>
          <button class="game__btn" type="button" data-game-exit>${L('그만두기', 'Quit')}</button>
        </div>
      </div>`)
    this.#overlay!.querySelector('[data-game-resume]')!.addEventListener('click', () => this.resume())
    this.#overlay!.querySelector('[data-game-restart]')!.addEventListener('click', () => this.#retry())
    this.#overlay!.querySelector('[data-game-exit]')!.addEventListener('click', () => this.#quit())
  }

  resume(): void {
    if (this.#state !== 'PAUSED' || !this.#game) return
    if (!this.#machine.to('PLAYING')) return
    this.#hide()
    this.#clock?.resume()
    this.#input?.setEnabled(true)
    this.#run()
    this.#game.resume()
  }

  #result(r: GameResult): void {
    if (this.#state === 'CLOSED' || !this.#def) return
    if (!this.#machine.to('RESULT')) return
    this.#input?.setEnabled(false)
    this.#clock?.pause()
    this.#stop()
    this.#game?.pause()
    const def = this.#def
    const prev = bestFor(def.id)
    const isRecord = r.score > prev
    const stars = Math.max(0, Math.min(3, r.stars ?? 0))
    const best = r.reason === 'quit' ? prev : record(def.id, r.score, stars).best
    // A round played to the end: the sticker book's pink ribbon (src/systems/stickers.ts).
    if (r.reason !== 'quit') void import('@/systems/stickers').then((m) => m.stickers.award('pink-ribbon')).catch(() => undefined)
    // The round's own verdict, in the user's delivered sounds (PHASE 10):
    // a star for a round worth one, the fail for being caught or for
    // nothing at all. A quit is neither.
    if (r.reason !== 'quit') {
      if (stars > 0) audio.play(ARCADE.some((g) => g.id === def.id && g.where === 'arcade') ? 'game_clear' : 'star_get', 0.36)
      else if (r.reason === 'caught' || r.score === 0) audio.play('game_fail', 0.3)
    }
    this.#show(`
      <div class="game__card" data-game-result data-reason="${r.reason}" data-stars="${stars}" data-score="${r.score}" data-best="${best}">
        <p class="game__reason"><b>${r.reason === 'caught' && ARCADE.some((g) => g.id === def.id && g.where === 'arcade') ? L('게임 오버', 'Game over') : REASON_LABEL[r.reason]}</b> · ${r.detail}</p>
        <p class="game__score"><b data-result-score>${r.score}</b><span>${L('점', 'pts')}</span></p>
        ${stars ? `<p class="game__stars" aria-label="${L(`별 ${stars}개`, `${stars} of 3 stars`)}">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</p>` : ''}
        <p class="game__meta">${isRecord && r.reason !== 'quit' ? L('신기록!', 'New best!') : L(`최고 ${best}점`, `Best ${best}`)}${persistent() ? '' : L(' · 이 브라우저는 기록을 저장하지 않습니다', ' · this browser keeps no records')}</p>
        <div class="game__actions">
          <button class="game__btn game__btn--primary" type="button" data-game-retry data-autofocus>${L('재도전', 'Play again')}</button>
          <button class="game__btn" type="button" data-game-exit>${this.#exitLabel()}</button>
        </div>
      </div>`)
    this.#overlay!.querySelector('[data-game-retry]')!.addEventListener('click', () => this.#retry())
    this.#overlay!.querySelector('[data-game-exit]')!.addEventListener('click', () => this.#quit())
  }

  /** Everything from scratch: a new instance, not a reset of the old one. */
  #retry(): void {
    if (!this.#def) return
    this.#teardownRound()
    this.#game?.destroy()
    this.#game = null
    this.#hide()
    const touch = matchMedia('(hover: none), (pointer: coarse)').matches
    this.#mount(touch)
    this.#countdown()
  }

  /** Everything a round owns, let go of. Called before a retry and on close. */
  #teardownRound(): void {
    this.#stop()
    this.#input?.destroy()
    this.#input = null
    this.#clock = null
  }

  #leaving = false

  #quit(): void {
    const leave = this.#host.leave
    if (!leave) {
      this.close()
      return
    }
    if (this.#leaving) return
    this.#leaving = true
    // Nothing runs, and nothing can be pressed, on the way out.
    this.#input?.setEnabled(false)
    this.#stop()
    void leave(() => this.close()).finally(() => { this.#leaving = false })
  }

  #exitLabel(): string {
    return this.#host.exitLabel?.() ?? L('차고로', 'To the garage')
  }

  close(): void {
    if (this.#state === 'CLOSED') return
    this.#machine.to('CLOSED')
    this.#teardownRound()
    this.#game?.destroy()
    this.#game = null
    for (const off of this.#offs) off()
    this.#offs = []
    this.#layer?.remove()
    this.#layer = null
    this.#pauseBtn = null
    this.#box = null
    this.#overlay = null
    this.#root.hidden = true
    const id = this.#def?.id ?? ''
    this.#def = null
    this.#host.onOpenChange?.(false, id)
    this.#lastFocus?.focus()
    this.#lastFocus = null
  }
}
