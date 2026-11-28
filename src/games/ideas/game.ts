/**
 * 모모의 아이디어 모으기 (EUNGARAGE 2.0, 11-28 fast cut). The rules are ./round.ts.
 *
 * Nine places over MOMO's desk, each a real button (mouse, finger, the
 * number keys 1–9, Tab + Enter). MOMO works at her laptop below and waves
 * when a big idea is caught or a FEVER starts. Her laptop's battery — three
 * sparks — sits next to the combo: it is the round's life. Loaded on demand
 * (./def.ts).
 */
import './ideas.css'
import { L } from '@/systems/i18n'
import { seededRandom } from '@/scenes/npc'
import { FEVER_AT, FEVER_SECONDS, IDEAS_SECONDS, IdeaRound, MISS_EVERY, SLOTS, SPARKS, starsFor, type IdeaEvent, type IdeaKind } from '@/games/ideas/round'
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
  big: L('황금 아이디어 (놓치면 배터리 −1)', 'golden idea (missing it drains a spark)'),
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
  readonly #battery: HTMLElement
  readonly #miss: HTMLElement
  readonly #charge: HTMLElement
  readonly #field: HTMLElement
  readonly #toast: HTMLElement
  readonly #wrap: HTMLElement
  #shown: (IdeaKind | null)[] = Array.from({ length: SLOTS }, () => null)
  #sparks = -1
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
        <p class="v2g__line"><b>${L('모모', 'MOMO')}</b> ${L('“생각이 막 떠올라!” 사라지기 전에 눌러요. 졸음 구름은 안 돼!', '“Ideas everywhere!” Tap them before they fade. Not the sleepy cloud!')}</p>
        <div class="ideas__meters">
          <p class="ideas__battery" data-battery data-sparks="${SPARKS}" role="img" aria-label="${L(`배터리 ${SPARKS}칸`, `Battery ${SPARKS} sparks`)}">
            <span class="ideas__cells" aria-hidden="true">${'<i></i>'.repeat(SPARKS)}</span><span class="ideas__nub" aria-hidden="true"></span>
          </p>
          <p class="ideas__miss" data-miss aria-hidden="true"></p>
          <p class="ideas__combo" data-combo aria-live="off"><span>COMBO</span> <b>0</b></p>
        </div>
      </div>
      <p class="ideas__charge" data-charge aria-hidden="true"><span class="ideas__charge-fill"></span><span class="ideas__charge-text">FEVER ${L(`${FEVER_AT}연속`, `${FEVER_AT} in a row`)}</span></p>
      <div class="ideas__field" role="group" aria-label="${L('아이디어 판', 'Idea board')}">
        ${Array.from({ length: SLOTS }, (_, i) => `<button type="button" class="ideas__cell" data-choice="${i + 1}" data-kind="empty" aria-label="${i + 1}: ${NAME.empty}"><span class="ideas__no" aria-hidden="true">${i + 1}</span><span class="ideas__item"></span></button>`).join('')}
      </div>
      <div class="ideas__desk" aria-hidden="true"><img class="ideas__momo" src="${WORK[0]}" alt="" width="117" height="105" decoding="async"></div>
      <p class="v2g__toast" role="status"></p>`)
    this.#cells = [...this.#wrap.querySelectorAll<HTMLButtonElement>('.ideas__cell')]
    this.#momo = this.#wrap.querySelector('.ideas__momo')!
    this.#combo = this.#wrap.querySelector('[data-combo]')!
    this.#battery = this.#wrap.querySelector('[data-battery]')!
    this.#miss = this.#wrap.querySelector('[data-miss]')!
    this.#charge = this.#wrap.querySelector('[data-charge]')!
    this.#field = this.#wrap.querySelector('.ideas__field')!
    this.#toast = this.#wrap.querySelector('.v2g__toast')!
    this.#render()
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
      const big = ev.what === 'big' || ev.feverStart
      this.#host.sfx(big ? 'star_get' : 'ideas_catch', big ? 0.28 : 0.3)
      if (cell) floatText(cell, `+${ev.points}${ev.mult > 1 ? ` ×${ev.mult}` : ''}`, ev.fever || ev.what === 'big' ? 'is-gold' : '')
      flash(cell, 'is-caught')
      if (ev.feverStart) {
        this.#toast.textContent = L(`FEVER! ${FEVER_SECONDS}초 동안 전부 ×3 · 배터리 +1`, `FEVER! Everything ×3 for ${FEVER_SECONDS} s · battery +1`)
        this.#waveUntil = this.#t + FEVER_SECONDS
        flash(this.#field, 'is-fever-in')
      } else {
        this.#toast.textContent = ev.fever
          ? L(`FEVER ×3! +${ev.points}`, `FEVER ×3! +${ev.points}`)
          : ev.combo >= 2 ? L(`${ev.combo}연속! +${ev.points}`, `${ev.combo} in a row! +${ev.points}`) : `+${ev.points}`
      }
      if (ev.what === 'big') this.#waveUntil = Math.max(this.#waveUntil, this.#t + 1.2)
    } else if (ev.kind === 'cloud') {
      this.#host.sfx('game_fail', 0.16)
      if (cell) floatText(cell, L('배터리 −1', 'spark −1'), 'is-bad')
      flash(cell, 'is-oops')
      this.#drain()
      this.#toast.textContent = L('졸음 구름! 콤보 끊김 · 배터리 −1', 'Sleepy cloud! Combo lost · spark −1')
    }
    this.#render()
    if (this.#round.over) this.#finish('caught')
  }

  step(dt: number, secondsLeft: number): void {
    if (!this.#running || this.#ended) return
    const s = Math.min(dt, 50) / 1000
    this.#t += s
    for (const ev of this.#round.step(s)) this.#event(ev)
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
    this.#host.root.dataset['sparks'] = String(r.sparks)
    this.#host.root.dataset['fever'] = String(r.inFever)
    if (r.over) this.#finish('caught')
    else if (secondsLeft <= 0) this.#finish('time')
  }

  #event(ev: IdeaEvent): void {
    if (ev.kind === 'fade' && ev.what !== 'cloud') {
      const cell = this.#cells[ev.slot]
      if (ev.cost) {
        this.#host.sfx('game_fail', 0.12)
        if (cell) floatText(cell, L('배터리 −1', 'spark −1'), 'is-bad')
        this.#drain()
        this.#toast.textContent = ev.what === 'big'
          ? L('황금 아이디어를 놓쳤어요! 배터리 −1', 'A golden idea got away! Spark −1')
          : L(`아이디어를 ${MISS_EVERY}개째 놓쳤어요! 배터리 −1`, `${MISS_EVERY} ideas missed! Spark −1`)
      } else if (cell) floatText(cell, L('놓침', 'miss'), 'is-bad', 500)
    } else if (ev.kind === 'feverEnd') {
      this.#toast.textContent = L('FEVER 끝! 다시 12연속을 노려요', 'FEVER over! Go for 12 in a row again')
    }
  }

  #drain(): void {
    flash(this.#battery, 'is-drain')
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
    const mult = r.mult
    this.#combo.querySelector('b')!.textContent = mult > 1 ? `${combo} ×${mult}` : String(combo)
    this.#combo.dataset['mult'] = String(mult)
    if (r.sparks !== this.#sparks) {
      this.#sparks = r.sparks
      this.#battery.dataset['sparks'] = String(r.sparks)
      this.#battery.setAttribute('aria-label', L(`배터리 ${r.sparks}/${SPARKS}칸`, `Battery ${r.sparks} of ${SPARKS} sparks`))
    }
    this.#miss.textContent = L(`놓침 ${r.misses % MISS_EVERY}/${MISS_EVERY}`, `miss ${r.misses % MISS_EVERY}/${MISS_EVERY}`)
    const fever = r.inFever
    this.#field.classList.toggle('is-fever', fever)
    this.#charge.classList.toggle('is-fever', fever)
    this.#charge.style.setProperty('--charge', String(fever ? r.fever / FEVER_SECONDS : r.charge / FEVER_AT))
    this.#charge.querySelector('.ideas__charge-text')!.textContent = fever
      ? L(`FEVER ×3 · ${Math.ceil(r.fever)}초`, `FEVER ×3 · ${Math.ceil(r.fever)} s`)
      : `FEVER ${r.charge}/${FEVER_AT}`
  }

  #finish(reason: 'time' | 'caught'): void {
    if (this.#ended) return
    this.#ended = true
    this.#running = false
    const r = this.#round
    const what = L(`아이디어 ${r.caught}개 · 최고 ${r.bestCombo}연속 · FEVER ${r.fevers}번`, `${r.caught} ideas · best combo ${r.bestCombo} · ${r.fevers} fever`)
    this.#host.end({
      score: r.score,
      reason,
      detail: reason === 'caught' ? L(`배터리가 다 닳았어요 · ${what}`, `Battery flat · ${what}`) : what,
      stars: starsFor(r.score),
      success: reason === 'time',
    })
  }
}
