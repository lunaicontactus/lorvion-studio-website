/**
 * 임레븐의 간식 찾기 (EUNGARAGE 2.0, fun pass 11-28). The rules are ./round.ts.
 *
 * The room is a grid of real buttons (click, tap, Tab + Enter, or the arrow
 * keys then Enter). A sniffed square shows REVEN's paw prints — turned the
 * way the treat lies when they are right next to it — and says so in words,
 * warmer or colder. Over the room: the hearts, this treat's sniffs as paws,
 * the cold meter that warns of REVEN's pounce, and the speed bonus running
 * down. Loaded on demand (./def.ts).
 */
import './treat.css'
import { L } from '@/systems/i18n'
import { seededRandom } from '@/scenes/npc'
import { ANGLE, COLD_RUN, FAST, HEARTS, QUICK, TREAT_SECONDS, TreatRound, starsFor, streakMult, type Clue, type Dir, type Trend } from '@/games/treat/round'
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
const TREND_NAME: Readonly<Record<Trend, readonly [string, string]>> = {
  warmer: ['더 따뜻해요', 'warmer'], colder: ['더 차가워요', 'colder'], same: ['그대로예요', 'about the same'],
}
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.2 3 4.5 6.6 4.5c2.1 0 3.6 1.2 5.4 3.2 1.8-2 3.3-3.2 5.4-3.2 3.6 0 5.7 3.7 4.2 7.2C19.5 16.4 12 21 12 21z"/></svg>'
const SIT = frame('reven', 'sit', 'front', 1)
const WAVE = frame('reven', 'wave', 'front', 3)
const LOOK = frame('reven', 'look', 'front', 2)
const POUNCE = frame('reven', 'walk', 'right', 2)
const fmt = (m: number): string => (Number.isInteger(m) ? String(m) : m.toFixed(2).replace(/0$/, ''))

export const create = (host: GameHost): GameInstance => new TreatGame(host)

class TreatGame implements GameInstance {
  readonly #host: GameHost
  readonly #round: TreatRound
  readonly #wrap: HTMLElement
  readonly #room: HTMLElement
  readonly #toast: HTMLElement
  readonly #reven: HTMLImageElement
  readonly #status: HTMLElement
  readonly #speed: HTMLElement
  readonly #decorSeed: () => number
  #cells: HTMLButtonElement[] = []
  #running = false
  #ended = false
  #secondsLeft = TREAT_SECONDS
  /** After the last heart: the treat stays on show this long, then the end. */
  #endIn = 0
  #speedShown = ''

  constructor(host: GameHost) {
    this.#host = host
    const seed = seedFrom('treatseed')
    this.#round = new TreatRound(seed ? seededRandom(seed) : Math.random)
    this.#decorSeed = seededRandom(seed ?? Math.floor(Math.random() * 1e6) + 1)
    warm([SIT, WAVE, LOOK, POUNCE])
    this.#wrap = frameGame(host, 'treat', `
      <div class="v2g__top">
        <img class="treat__reven" src="${LOOK}" alt="" width="70" height="63" decoding="async">
        <p class="v2g__line"><b>${L('임레븐', 'REVEN')}</b> ${L('“냐~♡ 간식 찾아 봐.” 발자국이 많을수록 가까워요. 두 번 연달아 멀어지면… 내가 간식을 옮길 거다냥!', '“Nya~♡ Find my snack.” More prints means closer. Go colder twice in a row… and I move it, nya!')}</p>
        <div class="treat__status"></div>
      </div>
      <div class="treat__speed" aria-hidden="true"><i></i><span></span></div>
      <div class="treat__room" role="group" aria-label="${L('레븐의 방', 'Reven’s room')}"></div>
      <p class="v2g__toast" role="status"></p>`)
    this.#room = this.#wrap.querySelector('.treat__room')!
    this.#toast = this.#wrap.querySelector('.v2g__toast')!
    this.#reven = this.#wrap.querySelector('.treat__reven')!
    this.#status = this.#wrap.querySelector('.treat__status')!
    this.#speed = this.#wrap.querySelector('.treat__speed')!
    this.#build()
  }

  /** A new floor for a new treat. */
  #build(): void {
    const r = this.#round
    this.#room.style.setProperty('--n', String(r.size))
    this.#room.dataset['n'] = String(r.size)
    this.#room.innerHTML = Array.from({ length: r.cells }, (_, i) => {
      const decor = this.#decorSeed() < 0.3 ? DECOR[Math.floor(this.#decorSeed() * DECOR.length)]! : ''
      return `<button type="button" class="treat__cell" data-choice="${i + 1}" data-state="hidden"><span class="treat__decor">${decor}</span><span class="treat__mark"></span></button>`
    }).join('')
    this.#cells = [...this.#room.querySelectorAll<HTMLButtonElement>('.treat__cell')]
    this.#reven.src = LOOK
    this.#render()
  }

  #clueHtml(c: Clue): string {
    const turn = c.dir ? `--turn:${ANGLE[c.dir]}deg` : '--turn:0deg'
    return `<span class="treat__paws" data-warmth="${c.warmth}" data-dir="${c.dir ?? ''}" style="${turn}">${PAW.repeat(c.warmth)}</span>`
  }

  #clueWords(c: Clue): readonly [string, string] {
    return c.dir
      ? [`발자국이 ${DIR_NAME[c.dir][0]}을 가리켜요, ${WARM_NAME[c.warmth][0]}`, `paw prints point ${DIR_NAME[c.dir][1]}, ${WARM_NAME[c.warmth][1]}`]
      : [`발자국 ${c.warmth}개, ${WARM_NAME[c.warmth][0]}`, `${c.warmth} paw print${c.warmth > 1 ? 's' : ''}, ${WARM_NAME[c.warmth][1]}`]
  }

  #label(i: number): string {
    const r = this.#round
    const x = (i % r.size) + 1
    const y = Math.floor(i / r.size) + 1
    const where = L(`${y}줄 ${x}칸`, `row ${y}, square ${x}`)
    const c = r.clues.get(i)
    if (r.outcome && i === r.treat) return `${where}: ${L('간식!', 'the treat!')}`
    if (!c) return `${where}: ${L('냄새 맡기', 'sniff here')}`
    const words = this.#clueWords(c)
    const old = r.stale.has(i) ? L(' (옮기기 전 발자국)', ' (from before it moved)') : ''
    return `${where}: ${L(words[0], words[1])}${old}`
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
      btn.classList.toggle('is-stale', r.stale.has(i) && state === 'clue')
      btn.setAttribute('aria-label', this.#label(i))
    })
    const hearts = Array.from({ length: HEARTS }, (_, k) => `<span class="treat__heart${k < r.hearts ? '' : ' is-gone'}">${HEART}</span>`).join('')
    const paws = Array.from({ length: r.budget }, (_, k) => `<span class="treat__paw${k < r.sniffs ? '' : ' is-used'}">${PAW}</span>`).join('')
    const cold = Array.from({ length: COLD_RUN }, (_, k) => `<span class="treat__cold${k < r.cold ? ' is-on' : ''}">❄</span>`).join('')
    const mult = streakMult(r.streak)
    this.#status.innerHTML = `
      <p class="treat__hearts" role="img" aria-label="${L(`하트 ${r.hearts}개`, `${r.hearts} hearts left`)}">${hearts}</p>
      <p class="treat__sniffs" role="img" aria-label="${L(`간식 ${r.level} · 남은 냄새 맡기 ${r.sniffs}번`, `Treat ${r.level} · ${r.sniffs} sniffs left`)}"><b>${r.level}</b>${paws}</p>
      <p class="treat__colds" role="img" aria-label="${L(`멀어짐 ${r.cold}/${COLD_RUN}`, `colder ${r.cold}/${COLD_RUN}`)}">${cold}</p>
      <p class="treat__streak" data-fever="${r.fever ? 'on' : ''}">${r.fever ? '<b>FEVER</b> ' : ''}×${fmt(mult)}</p>`
    this.#host.root.dataset['level'] = String(r.level)
    this.#host.root.dataset['found'] = String(r.found)
    this.#host.root.dataset['hearts'] = String(r.hearts)
    this.#host.root.dataset['pounces'] = String(r.pounces)
    this.#speedBar()
  }

  /** How much of the speed bonus is left. */
  #speedBar(): void {
    const r = this.#round
    const t = r.elapsed
    const live = !r.outcome
    const zone = !live ? '' : t <= FAST ? 'x2' : t <= QUICK ? 'x15' : 'x1'
    const frac = !live ? 0 : t <= FAST ? 1 - t / FAST : t <= QUICK ? 1 - (t - FAST) / (QUICK - FAST) : 0
    this.#speed.style.setProperty('--left', String(frac))
    if (zone !== this.#speedShown) {
      this.#speedShown = zone
      this.#speed.dataset['zone'] = zone
      this.#speed.querySelector('span')!.textContent = zone === 'x2' ? L('빨리 찾으면 ×2', 'Quick find ×2') : zone === 'x15' ? L('빨리 찾으면 ×1.5', 'Quick find ×1.5') : ''
    }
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
      const w = this.#clueWords(ev.clue)
      const t = TREND_NAME[ev.trend]
      const warn = ev.trend === 'colder' && ev.cold === COLD_RUN - 1
        ? L(' · 한 번 더 멀어지면 레븐이 덮쳐요!', ' · one more colder and Reven pounces!')
        : ''
      this.#toast.textContent = `${L(`${t[0]} · ${w[0]}`, `${t[1]} · ${w[1]}`)}${warn}`
      this.#reven.src = LOOK
    } else if (ev.kind === 'pounce') {
      this.#host.sfx('cat_meow', 0.4)
      this.#reven.src = POUNCE
      flash(this.#room, 'is-pounce')
      floatText(this.#room, L('냥! 덮쳤다!', 'Pounce!'), '', 1000)
      this.#toast.textContent = L('냥! 레븐이 덮쳐서 간식을 바로 옆 칸으로 옮겼어요. 흐려진 발자국은 옮기기 전 거예요!', 'Nya! Reven pounced and moved the snack one square over. Faded prints are from before!')
    } else if (ev.kind === 'found') {
      this.#host.sfx(ev.speed >= 2 ? 'game_clear' : 'star_get', 0.26)
      const tag = ev.speed >= 2 ? L(' 번개 같아요! ×2', ' Lightning! ×2') : ev.speed > 1 ? L(' 빨라요! ×1.5', ' Quick! ×1.5') : ''
      if (cell) floatText(cell, `+${ev.points}`, 'is-gold')
      this.#reven.src = WAVE
      this.#toast.textContent = ev.streak === 3
        ? L(`FEVER! 연속 ${ev.streak}개 · +${ev.points}${tag}`, `FEVER! ${ev.streak} in a row · +${ev.points}${tag}`)
        : L(`찾았다! +${ev.points}${tag}`, `Found it! +${ev.points}${tag}`)
    } else if (ev.kind === 'lost') {
      this.#host.sfx('game_fail', 0.18)
      this.#reven.src = SIT
      flash(this.#cells[ev.treat], 'is-shown')
      flash(this.#status, 'is-hit')
      this.#toast.textContent = ev.hearts > 0
        ? L(`냄새 맡기를 다 썼어요. 하트 -1 (남은 하트 ${ev.hearts})`, `Out of sniffs. -1 heart (${ev.hearts} left)`)
        : L('하트가 다 떨어졌어요. 레븐이 간식을 냠!', 'Out of hearts. Reven eats the snack herself!')
      if (ev.hearts <= 0) this.#endIn = 1.1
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
    const s = Math.min(dt, 50) / 1000
    if (this.#endIn > 0) {
      this.#endIn -= s
      if (this.#endIn <= 0) return this.#finish('caught')
      return
    }
    const hadFocus = this.#room.contains(document.activeElement)
    if (this.#round.step(s)) {
      this.#build()
      const r = this.#round
      this.#toast.textContent = L(`간식 ${r.level}: 새로 숨겼어요 · 냄새 맡기 ${r.sniffs}번`, `Treat ${r.level}: hidden again · ${r.sniffs} sniffs`)
      if (hadFocus) this.#cells[0]?.focus()
    } else this.#speedBar()
    this.#host.hud(this.#round.score, secondsLeft)
    if (secondsLeft <= 0) this.#finish('time')
  }

  #finish(reason: 'time' | 'caught'): void {
    if (this.#ended) return
    this.#ended = true
    this.#running = false
    const r = this.#round
    this.#host.end({
      score: r.score,
      reason,
      detail: reason === 'caught'
        ? L(`하트가 다 떨어졌어요 · 간식 ${r.found}개 찾음 · 최고 연속 ${r.bestStreak}`, `Out of hearts · ${r.found} treats found · best streak ${r.bestStreak}`)
        : L(`간식 ${r.found}개 찾음 · 놓친 간식 ${r.lost}개 · 최고 연속 ${r.bestStreak}`, `${r.found} treats found · ${r.lost} missed · best streak ${r.bestStreak}`),
      stars: starsFor(r.score),
      success: reason === 'time',
    })
  }
}
