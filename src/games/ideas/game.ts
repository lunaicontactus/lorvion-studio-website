/**
 * 모모의 아이디어 모으기 (EUNGARAGE 2.0). The rules are ./round.ts.
 *
 * Nine places over MOMO's desk, each a real button (mouse, finger, the
 * number keys 1–9, Tab + Enter). MOMO works at her laptop below and waves
 * when a big idea is caught. Loaded on demand (./def.ts).
 */
import { L } from '@/systems/i18n'
import { seededRandom } from '@/scenes/npc'
import { IDEAS_SECONDS, IdeaRound, SLOTS, multiplier, starsFor, type IdeaKind } from '@/games/ideas/round'
import { BIG, BULB, CLOUD, STAR } from '@/games/v2/icons'
import { frame } from '@/games/v2/art'
import { seedFrom } from '@/games/v2/rand'
import { chosen, flash, floatText, frameGame, warm } from '@/games/v2/ui'
import type { GameHost, GameInstance } from '@/games/types'
import type { GameInputEvent } from '@/games/input'

const ICON: Readonly<Record<IdeaKind, string>> = { bulb: BULB, star: STAR, big: BIG, cloud: CLOUD }
const NAME: Readonly<Record<IdeaKind | 'empty', string>> = {
  bulb: L('전구 아이디어', 'light-bulb idea'),
  star: L('별 아이디어', 'star idea'),
  big: L('황금 아이디어', 'golden idea'),
  cloud: L('졸음 구름 (누르지 마세요)', 'sleepy cloud (do not touch)'),
  empty: L('비어 있음', 'empty'),
}
const WORK = Array.from({ length: 6 }, (_, i) => frame('momo', 'work', 'front', i + 1))
const WAVE = Array.from({ length: 6 }, (_, i) => frame('momo', 'wave', 'front', i + 1))

export const create = (host: GameHost): GameInstance => new IdeaGame(host)

class IdeaGame implements GameInstance {
  readonly #host: GameHost
  readonly #round: IdeaRound
  readonly #cells: HTMLButtonElement[]
  readonly #momo: HTMLImageElement
  readonly #combo: HTMLElement
  readonly #toast: HTMLElement
  readonly #wrap: HTMLElement
  #shown: (IdeaKind | null)[] = Array.from({ length: SLOTS }, () => null)
  #running = false
  #ended = false
  #t = 0
  #waveUntil = 0

  constructor(host: GameHost) {
    this.#host = host
    const seed = seedFrom('ideaseed')
    this.#round = new IdeaRound({ seconds: IDEAS_SECONDS, ...(seed ? { random: seededRandom(seed) } : {}) })
    warm([...WORK, ...WAVE])
    this.#wrap = frameGame(host, 'ideas', `
      <div class="v2g__top">
        <p class="v2g__line"><b>${L('모모', 'MOMO')}</b> ${L('“좋은 생각 났어!” 전구와 별을 눌러 모아요. 졸음 구름은 피하기!', '“I’ve got an idea!” Tap the bulbs and stars. Not the sleepy cloud!')}</p>
        <p class="ideas__combo" data-combo aria-live="off"><span>COMBO</span> <b>0</b></p>
      </div>
      <div class="ideas__field" role="group" aria-label="${L('아이디어 판', 'Idea board')}">
        ${Array.from({ length: SLOTS }, (_, i) => `<button type="button" class="ideas__cell" data-choice="${i + 1}" data-kind="empty" aria-label="${i + 1}: ${NAME.empty}"><span class="ideas__no" aria-hidden="true">${i + 1}</span><span class="ideas__item"></span></button>`).join('')}
      </div>
      <div class="ideas__desk" aria-hidden="true"><img class="ideas__momo" src="${WORK[0]}" alt="" width="117" height="105" decoding="async"></div>
      <p class="v2g__toast" role="status"></p>`)
    this.#cells = [...this.#wrap.querySelectorAll<HTMLButtonElement>('.ideas__cell')]
    this.#momo = this.#wrap.querySelector('.ideas__momo')!
    this.#combo = this.#wrap.querySelector('[data-combo]')!
    this.#toast = this.#wrap.querySelector('.v2g__toast')!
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
    const choice = chosen(e, this.#host.root)
    if (!choice) return
    const slot = Number(choice) - 1
    if (!(slot >= 0 && slot < SLOTS)) return
    const ev = this.#round.hit(slot)
    const cell = this.#cells[slot]
    if (ev.kind === 'catch') {
      this.#host.sfx(ev.what === 'big' ? 'star_get' : 'stall_bell', ev.what === 'big' ? 0.28 : 0.14)
      if (cell) floatText(cell, `+${ev.points}${ev.mult > 1 ? ` ×${ev.mult}` : ''}`, ev.what === 'big' ? 'is-gold' : '')
      flash(cell, 'is-caught')
      this.#toast.textContent = ev.combo >= 2 ? L(`${ev.combo}연속! +${ev.points}`, `${ev.combo} in a row! +${ev.points}`) : `+${ev.points}`
      if (ev.what === 'big') this.#waveUntil = this.#t + 1.2
    } else if (ev.kind === 'cloud') {
      this.#host.sfx('game_fail', 0.14)
      if (cell) floatText(cell, ev.points ? `${ev.points}` : 'zzz', 'is-bad')
      flash(cell, 'is-oops')
      this.#toast.textContent = L('졸음 구름! 콤보가 끊겼어요', 'Sleepy cloud! Combo lost')
    }
    this.#render()
  }

  step(dt: number, secondsLeft: number): void {
    if (!this.#running || this.#ended) return
    const s = Math.min(dt, 50) / 1000
    this.#t += s
    this.#round.step(s)
    this.#render()
    // MOMO at her laptop, or waving at a big idea; still for less motion.
    if (!this.#host.reduced) {
      const set = this.#t < this.#waveUntil ? WAVE : WORK
      const src = set[Math.floor(this.#t * (set === WAVE ? 10 : 5)) % set.length]!
      if (!this.#momo.src.endsWith(src)) this.#momo.src = src
    }
    const r = this.#round
    this.#host.hud(r.score, secondsLeft)
    this.#host.root.dataset['caught'] = String(r.caught)
    this.#host.root.dataset['combo'] = String(r.liveCombo)
    if (secondsLeft <= 0) this.#finish()
  }

  #render(): void {
    const r = this.#round
    for (let i = 0; i < SLOTS; i++) {
      const idea = r.ideas.find((q) => q.slot === i)
      const cell = this.#cells[i]!
      if (idea) cell.style.setProperty('--life', String(Math.max(0, idea.left / idea.life)))
      const kind = idea?.kind ?? null
      if (kind === this.#shown[i]) continue
      this.#shown[i] = kind
      cell.dataset['kind'] = kind ?? 'empty'
      const item = cell.querySelector<HTMLElement>('.ideas__item')!
      item.innerHTML = kind ? ICON[kind] : ''
      if (idea) {
        item.style.setProperty('--jx', `${Math.round((idea.jx - 0.5) * 36)}%`)
        item.style.setProperty('--jy', `${Math.round((idea.jy - 0.5) * 30)}%`)
      }
      cell.setAttribute('aria-label', `${i + 1}: ${NAME[kind ?? 'empty']}`)
    }
    const combo = r.liveCombo
    this.#combo.querySelector('b')!.textContent = multiplier(combo) > 1 ? `${combo} ×${multiplier(combo)}` : String(combo)
    this.#combo.dataset['mult'] = String(multiplier(combo))
  }

  #finish(): void {
    if (this.#ended) return
    this.#ended = true
    this.#running = false
    const r = this.#round
    this.#host.end({
      score: r.score,
      reason: 'time',
      detail: L(`아이디어 ${r.caught}개 · 최고 ${r.bestCombo}연속`, `${r.caught} ideas · best combo ${r.bestCombo}`),
      stars: starsFor(r.score),
      success: true,
    })
  }
}
