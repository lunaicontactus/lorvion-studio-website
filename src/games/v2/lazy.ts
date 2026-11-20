/**
 * A game whose code is fetched when it is opened (EUNGARAGE 2.0).
 *
 * The garage's own chunk has a budget (e2e/perf-k.spec.ts) and is nearly at
 * it, and the arcade's games are a room most visits never open. So each new
 * game is listed by a small description — its name, its hint, its controls —
 * and the game itself is a separate file, fetched the moment the game is
 * opened: while the start screen is up, long before 3, 2, 1 is over.
 *
 * The runner sees an ordinary game. Until the real one has arrived the calls
 * are remembered (started? paused?) and handed over when it does; a frame
 * before it has arrived is simply not a frame for anybody.
 */
import { L } from '@/systems/i18n'
import type { GameDef, GameHost, GameInstance } from '@/games/types'
import type { GameInputEvent } from '@/games/input'

export interface GameModule {
  readonly create: (host: GameHost) => GameInstance
}

export type GameMeta = Omit<GameDef, 'mount'>

export function lazyGame(meta: GameMeta, load: () => Promise<GameModule>): GameDef {
  return { ...meta, mount: (host) => new LazyGame(host, load) }
}

class LazyGame implements GameInstance {
  #real: GameInstance | null = null
  #started = false
  #paused = false
  #dead = false
  readonly #wait: HTMLElement

  constructor(host: GameHost, load: () => Promise<GameModule>) {
    this.#wait = document.createElement('p')
    this.#wait.className = 'v2g-loading'
    this.#wait.setAttribute('role', 'status')
    this.#wait.textContent = L('불러오는 중…', 'Loading…')
    host.root.append(this.#wait)
    const attempt = (left: number): void => {
      load().then((m) => {
        if (this.#dead) return
        this.#wait.remove()
        const real = m.create(host)
        this.#real = real
        if (this.#started) {
          real.start()
          if (this.#paused) real.pause()
        }
      }).catch(() => {
        if (this.#dead) return
        if (left > 0) setTimeout(() => attempt(left - 1), 800)
        else this.#wait.textContent = L('게임을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.', 'The game could not be loaded. Please try again in a moment.')
      })
    }
    attempt(2)
  }

  start(): void {
    this.#started = true
    this.#paused = false
    this.#real?.start()
  }

  pause(): void {
    this.#paused = true
    this.#real?.pause()
  }

  resume(): void {
    this.#paused = false
    this.#real?.resume()
  }

  destroy(): void {
    this.#dead = true
    this.#wait.remove()
    this.#real?.destroy()
    this.#real = null
  }

  step(dt: number, secondsLeft: number): void {
    this.#real?.step?.(dt, secondsLeft)
  }

  onInput(event: GameInputEvent): void {
    this.#real?.onInput?.(event)
  }
}
