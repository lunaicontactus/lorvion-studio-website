/**
 * 임레븐의 간식 찾기 (EUNGARAGE 2.0). The rules are ./round.ts.
 *
 * The room is a grid of real buttons (click, tap, Tab + Enter, or the arrow
 * keys then Enter). A sniffed square shows REVEN's paw prints, turned the
 * way the treat lies, and says so in words. Loaded on demand (./def.ts).
 */
import { L } from '@/systems/i18n'
import { seededRandom } from '@/scenes/npc'
import { ANGLE, TREAT_SECONDS, TreatRound, starsFor, type Clue, type Dir } from '@/games/treat/round'
import { DECOR, PAW, TREAT } from '@/games/v2/icons'
import { frame } from '@/games/v2/art'
import { seedFrom } from '@/games/v2/rand'
import { chosen, flash, floatText, frameGame, warm } from '@/games/v2/ui'
import type { GameHost, GameInstance } from '@/games/types'
import type { GameInputEvent } from '@/games/input'

const DIR_NAME: Readonly<Record<Dir, readonly [string, string]>> = {
  n: ['위쪽', 'up'], ne: ['오른쪽 위', 'up and right'], e: ['오른쪽', 'right'], se: ['오른쪽 아래', 'down and right'],
  s: ['아래쪽', 'down'], sw: ['왼쪽 아래', 'down and left'], w: ['왼쪽', 'left'], nw: ['왼쪽 위', 'up and left'],
}
const WARM_NAME: Readonly<Record<1 | 2 | 3, readonly [string, string]>> = {
  1: ['아직 멀어요', 'still far'], 2: ['가까워요', 'getting close'], 3: ['바로 옆이에요!', 'right next to it!'],
}
const SIT = frame('reven', 'sit', 'front', 1)
const WAVE = frame('reven', 'wave', 'front', 3)
const LOOK = frame('reven', 'look', 'front', 2)

export const create = (host: GameHost): GameInstance => new TreatGame(host)

class TreatGame implements GameInstance {
  readonly #host: GameHost
  readonly #round: TreatRound
  readonly #wrap: HTMLElement
  readonly #room: HTMLElement
  readonly #toast: HTMLElement
  readonly #reven: HTMLImageElement
  readonly #status: HTMLElement
  readonly #decorSeed: () => number
  #cells: HTMLButtonElement[] = []
  #running = false
  #ended = false
  #secondsLeft = TREAT_SECONDS

  constructor(host: GameHost) {
    this.#host = host
    const seed = seedFrom('treatseed')
    this.#round = new TreatRound(seed ? seededRandom(seed) : Math.random)
    this.#decorSeed = seededRandom(seed ?? Math.floor(Math.random() * 1e6) + 1)
    warm([SIT, WAVE, LOOK])
    this.#wrap = frameGame(host, 'treat', `
      <div class="v2g__top">
        <img class="treat__reven" src="${LOOK}" alt="" width="70" height="63" decoding="async">
        <p class="v2g__line"><b>${L('임레븐', 'REVEN')}</b> ${L('“냐~♡” 발자국이 가리키는 쪽으로 가 보세요. 발자국이 많을수록 가까워요.', '“Nya~♡” Follow where the paw prints point. More prints means closer.')}</p>
        <p class="treat__status" aria-live="off"></p>
      </div>
      <div class="treat__room" role="group" aria-label="${L('레븐의 방', 'Reven’s room')}"></div>
      <p class="v2g__toast" role="status"></p>`)
    this.#room = this.#wrap.querySelector('.treat__room')!
    this.#toast = this.#wrap.querySelector('.v2g__toast')!
    this.#reven = this.#wrap.querySelector('.treat__reven')!
    this.#status = this.#wrap.querySelector('.treat__status')!
    this.#build()
  }

  /** A new floor for a new room. */
  #build(): void {
    const r = this.#round
    this.#room.style.setProperty('--n', String(r.size))
    this.#room.innerHTML = Array.from({ length: r.cells }, (_, i) => {
      const decor = this.#decorSeed() < 0.3 ? DECOR[Math.floor(this.#decorSeed() * DECOR.length)]! : ''
      return `<button type="button" class="treat__cell" data-choice="${i + 1}" data-state="hidden"><span class="treat__decor">${decor}</span><span class="treat__mark"></span></button>`
    }).join('')
    this.#cells = [...this.#room.querySelectorAll<HTMLButtonElement>('.treat__cell')]
    this.#reven.src = LOOK
    this.#render()
  }

  #clueHtml(c: Clue): string {
    return `<span class="treat__paws" data-warmth="${c.warmth}" style="--turn:${ANGLE[c.dir]}deg">${PAW.repeat(c.warmth)}</span>`
  }

  #label(i: number): string {
    const r = this.#round
    const x = (i % r.size) + 1
    const y = Math.floor(i / r.size) + 1
    const where = L(`${y}줄 ${x}칸`, `row ${y}, square ${x}`)
    const c = r.clues.get(i)
    if (r.outcome && i === r.treat) return `${where}: ${L('간식!', 'the treat!')}`
    if (!c) return `${where}: ${L('냄새 맡기', 'sniff here')}`
    return `${where}: ${L(`발자국이 ${DIR_NAME[c.dir][0]}을 가리켜요, ${WARM_NAME[c.warmth][0]}`, `paw prints point ${DIR_NAME[c.dir][1]}, ${WARM_NAME[c.warmth][1]}`)}`
  }

  #render(): void {
    const r = this.#round
    this.#cells.forEach((btn, i) => {
      const c = r.clues.get(i)
      const state = r.outcome && i === r.treat ? 'treat' : c ? 'clue' : 'hidden'
      if (btn.dataset['state'] !== state) {
        btn.dataset['state'] = state
        btn.querySelector('.treat__mark')!.innerHTML = state === 'treat' ? TREAT : c ? this.#clueHtml(c) : ''
      }
      btn.setAttribute('aria-label', this.#label(i))
    })
    this.#status.innerHTML = `${L('방', 'Room')} <b>${r.level}</b> · ${L('남은 냄새 맡기', 'Sniffs left')} <b data-sniffs>${r.sniffs}</b>`
    this.#host.root.dataset['level'] = String(r.level)
    this.#host.root.dataset['found'] = String(r.found)
  }

  start(): void { this.#running = true }
  pause(): void { this.#running = false }
  resume(): void { this.#running = true }
  destroy(): void {
    this.#running = false
    this.#wrap.remove()
  }

  onInput(e: GameInputEvent): void {
    if (!this.#running || this.#ended) return
    if (e.kind === 'PRESS' && e.control) return this.#move(e.control)
    const choice = chosen(e, this.#host.root)
    if (!choice) return
    const i = Number(choice) - 1
    const ev = this.#round.sniff(i)
    const cell = this.#cells[i]
    if (ev.kind === 'clue') {
      this.#host.sfx('treat_sniff', 0.3)
      flash(cell, 'is-sniffed')
      this.#toast.textContent = L(`발자국: ${DIR_NAME[ev.clue.dir][0]}, ${WARM_NAME[ev.clue.warmth][0]}`, `Paw prints: ${DIR_NAME[ev.clue.dir][1]}, ${WARM_NAME[ev.clue.warmth][1]}`)
    } else if (ev.kind === 'found') {
      this.#host.sfx('star_get', 0.26)
      if (cell) floatText(cell, `+${ev.points}`, 'is-gold')
      this.#reven.src = WAVE
      this.#toast.textContent = L(`찾았다! +${ev.points}`, `Found it! +${ev.points}`)
    } else if (ev.kind === 'lost') {
      this.#host.sfx('game_fail', 0.14)
      this.#reven.src = SIT
      flash(this.#cells[ev.treat], 'is-shown')
      this.#toast.textContent = L('레븐이 먼저 찾았어요. 다음 방으로!', 'Reven found it first. On to the next room!')
    }
    this.#render()
    this.#host.hud(this.#round.score, this.#secondsLeft)
  }

  #move(dir: string): void {
    const at = this.#cells.indexOf(document.activeElement as HTMLButtonElement)
    if (at < 0) return void this.#cells[0]?.focus()
    const n = this.#round.size
    const step = dir === 'left' ? -1 : dir === 'right' ? 1 : dir === 'up' ? -n : dir === 'down' ? n : 0
    const to = at + step
    if (to >= 0 && to < this.#cells.length) this.#cells[to]!.focus()
  }

  step(dt: number, secondsLeft: number): void {
    if (!this.#running || this.#ended) return
    this.#secondsLeft = secondsLeft
    const hadFocus = this.#room.contains(document.activeElement)
    if (this.#round.step(Math.min(dt, 50) / 1000)) {
      this.#build()
      this.#toast.textContent = L(`방 ${this.#round.level}: 새 간식을 숨겼어요`, `Room ${this.#round.level}: a new treat is hidden`)
      if (hadFocus) this.#cells[0]?.focus()
    }
    this.#host.hud(this.#round.score, secondsLeft)
    if (secondsLeft <= 0) this.#finish()
  }

  #finish(): void {
    if (this.#ended) return
    this.#ended = true
    this.#running = false
    const r = this.#round
    this.#host.end({
      score: r.score,
      reason: 'time',
      detail: L(`간식 ${r.found}개 찾음 · 놓친 방 ${r.lost}개`, `${r.found} treats found · ${r.lost} rooms missed`),
      stars: starsFor(r.score),
      success: true,
    })
  }
}
