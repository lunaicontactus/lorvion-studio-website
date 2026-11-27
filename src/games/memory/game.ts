/**
 * 루키의 짝 맞추기 (EUNGARAGE 2.0). The rules are ./round.ts.
 *
 * Sixteen cards as real buttons: a click, a tap, Tab + Enter, or the arrow
 * keys to move between them and Enter to turn one. The faces are the crew's
 * own portraits and the garage's own props. Loaded on demand (./def.ts).
 */
import { L } from '@/systems/i18n'
import { seededRandom } from '@/scenes/npc'
import { MEMORY_SECONDS, MemoryRound, starsFor } from '@/games/memory/round'
import { portrait } from '@/games/v2/art'
import { seedFrom } from '@/games/v2/rand'
import { chosen, flash, floatText, frameGame, warm } from '@/games/v2/ui'
import type { GameHost, GameInstance } from '@/games/types'
import type { GameInputEvent } from '@/games/input'

/** Every face a card can have: what it shows, and what it is called. */
const FACES: Readonly<Record<string, { readonly src: string; readonly ko: string; readonly en: string }>> = {
  momo: { src: portrait('momo'), ko: '모모', en: 'Momo' },
  nunu: { src: portrait('nunu'), ko: '누누', en: 'Nunu' },
  ruki: { src: portrait('ruki'), ko: '루키', en: 'Ruki' },
  poko: { src: portrait('poko'), ko: '포코', en: 'Poko' },
  yomi: { src: portrait('yomi'), ko: '요미', en: 'Yomi' },
  reven: { src: portrait('reven'), ko: '임레븐', en: 'Reven' },
  // 11-28: the cards are the new garage's own pictures (the first garage's knitted props are gone from 2.0).
  logo: { src: '/assets/images/brand/v3/icon-256.png', ko: '차고 아이콘', en: 'Garage icon' },
  patch: { src: '/assets/images/crew-art/patch_sm.webp', ko: '자수 패치', en: 'Embroidered patch' },
  ring: { src: '/assets/images/stars/eyepiece_ring.webp', ko: '망원경 링', en: 'Telescope ring' },
}
const POOL = Object.keys(FACES)
const COLS = 4

export const create = (host: GameHost): GameInstance => new MemoryGame(host)

class MemoryGame implements GameInstance {
  readonly #host: GameHost
  readonly #round: MemoryRound
  readonly #wrap: HTMLElement
  readonly #cards: HTMLButtonElement[]
  readonly #toast: HTMLElement
  readonly #tries: HTMLElement
  #running = false
  #ended = false
  #secondsLeft = MEMORY_SECONDS

  constructor(host: GameHost) {
    this.#host = host
    const seed = seedFrom('memoryseed')
    this.#round = new MemoryRound(POOL, seed ? seededRandom(seed) : Math.random)
    warm(POOL.map((k) => FACES[k]!.src))
    this.#wrap = frameGame(host, 'memory', `
      <div class="v2g__top">
        <p class="v2g__line"><b>${L('루키', 'RUKI')}</b> ${L('“일단 자료부터 찾아보자!” 같은 그림 카드 두 장을 찾아요.', '“Let’s look at the notes first!” Find two cards with the same picture.')}</p>
        <p class="memory__tries" aria-live="off">${L('시도', 'Tries')} <b data-tries>0</b> · ${L('짝', 'Pairs')} <b data-pairs>0</b>/8</p>
      </div>
      <div class="memory__grid" role="group" aria-label="${L('연구 카드', 'Research cards')}">
        ${this.#round.cards.map((_, i) => `
        <button type="button" class="memory__card" data-choice="${i + 1}" data-state="down" aria-label="${this.#label(i)}">
          <span class="memory__inner" aria-hidden="true">
            <span class="memory__back"><span class="memory__seal">R</span></span>
            <span class="memory__face"></span>
          </span>
        </button>`).join('')}
      </div>
      <p class="v2g__toast" role="status"></p>`)
    this.#cards = [...this.#wrap.querySelectorAll<HTMLButtonElement>('.memory__card')]
    this.#toast = this.#wrap.querySelector('.v2g__toast')!
    this.#tries = this.#wrap.querySelector('.memory__tries')!
  }

  #label(i: number): string {
    const card = this.#round.cards[i]!
    const face = FACES[card.face]!
    const name = L(face.ko, face.en)
    const where = L(`${i + 1}번 카드`, `Card ${i + 1}`)
    if (card.state === 'down') return `${where}: ${L('뒤집혀 있음', 'face down')}`
    if (card.state === 'done') return `${where}: ${name} (${L('짝 찾음', 'paired')})`
    return `${where}: ${name}`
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
    if (!(i >= 0 && i < this.#cards.length)) return
    for (const ev of this.#round.flip(i)) {
      if (ev.kind === 'flip') this.#host.sfx('memory_flip', 0.3)
      if (ev.kind === 'pair') {
        this.#host.sfx('memory_match', 0.32)
        const at = this.#cards[ev.cards[1]]
        if (at) floatText(at, `+${ev.points}`)
        for (const c of ev.cards) flash(this.#cards[c], 'is-pair')
        this.#toast.textContent = ev.streak > 1 ? L(`${ev.streak}연속 짝! +${ev.points}`, `${ev.streak} pairs in a row! +${ev.points}`) : L(`짝을 찾았어요! +${ev.points}`, `A pair! +${ev.points}`)
      }
      if (ev.kind === 'miss') {
        for (const c of ev.cards) flash(this.#cards[c], 'is-miss')
        this.#toast.textContent = L('앗, 다른 카드예요', 'Oops, not the same')
      }
    }
    this.#render()
    if (this.#round.cleared) this.#finish('done')
  }

  /** The arrow keys walk the board. */
  #move(dir: string): void {
    const at = this.#cards.indexOf(document.activeElement as HTMLButtonElement)
    const n = this.#cards.length
    if (at < 0) return void this.#cards[0]?.focus()
    const step = dir === 'left' ? -1 : dir === 'right' ? 1 : dir === 'up' ? -COLS : dir === 'down' ? COLS : 0
    const to = at + step
    if (to >= 0 && to < n) this.#cards[to]!.focus()
  }

  step(dt: number, secondsLeft: number): void {
    if (!this.#running || this.#ended) return
    this.#secondsLeft = secondsLeft
    if (this.#round.step(Math.min(dt, 50) / 1000).length) this.#render()
    const r = this.#round
    this.#host.hud(r.score, secondsLeft)
    if (secondsLeft <= 0) this.#finish('time')
  }

  #render(): void {
    const r = this.#round
    r.cards.forEach((card, i) => {
      const btn = this.#cards[i]!
      if (btn.dataset['state'] === card.state) return
      btn.dataset['state'] = card.state
      const face = btn.querySelector<HTMLElement>('.memory__face')!
      if (card.state !== 'down' && !face.firstChild) {
        const f = FACES[card.face]!
        face.innerHTML = `<img src="${f.src}" alt="" decoding="async"><span>${L(f.ko, f.en)}</span>`
      }
      btn.setAttribute('aria-label', this.#label(i))
    })
    this.#tries.querySelector('[data-tries]')!.textContent = String(r.tries)
    this.#tries.querySelector('[data-pairs]')!.textContent = String(r.pairs)
    this.#host.hud(r.score, this.#secondsLeft)
    this.#host.root.dataset['pairs'] = String(r.pairs)
    this.#host.root.dataset['tries'] = String(r.tries)
  }

  #finish(reason: 'done' | 'time'): void {
    if (this.#ended) return
    this.#ended = true
    this.#running = false
    const r = this.#round
    const bonus = r.finish(this.#secondsLeft)
    this.#host.hud(r.score, this.#secondsLeft)
    this.#host.end({
      score: r.score,
      reason,
      detail: r.cleared
        ? L(`짝 8쌍 · ${r.tries}번 만에 · 보너스 ${bonus}`, `All 8 pairs · ${r.tries} tries · bonus ${bonus}`)
        : L(`짝 ${r.pairs}쌍 · ${r.tries}번 시도`, `${r.pairs} pairs · ${r.tries} tries`),
      stars: starsFor(r.score, r.cleared),
      success: r.cleared,
    })
  }
}
