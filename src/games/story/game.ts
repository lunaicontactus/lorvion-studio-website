/**
 * 포코의 이야기 퍼즐 (EUNGARAGE 2.0, fun pass 11-28). The rules are
 * ./round.ts, the stories ./stories.ts.
 *
 * The scene cards are real buttons — a click, a tap, the number keys 1–6,
 * or Tab + Enter — and each says its words aloud to a screen reader along
 * with the place it has been put in. Over them, the story's own countdown,
 * the hearts and the streak. Loaded on demand (./def.ts).
 */
import './story.css'
import { L } from '@/systems/i18n'
import { seededRandom } from '@/scenes/npc'
import { FEVER_STREAK, HEARTS, STORY_SECONDS, StoryRound, TWIST, starsFor } from '@/games/story/round'
import { STORIES, TWISTS, type Panel, type Story } from '@/games/story/stories'
import { frame } from '@/games/v2/art'
import { seedFrom } from '@/games/v2/rand'
import { chosen, flash, floatText, frameGame, warm } from '@/games/v2/ui'
import type { GameHost, GameInstance } from '@/games/types'
import type { GameInputEvent } from '@/games/input'

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const pic = (p: Panel): string => frame(p.who, p.act, p.dir, 2)
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.2 3 4.5 6.6 4.5c2.1 0 3.6 1.2 5.4 3.2 1.8-2 3.3-3.2 5.4-3.2 3.6 0 5.7 3.7 4.2 7.2C19.5 16.4 12 21 12 21z"/></svg>'
const fmt = (m: number): string => (Number.isInteger(m) ? String(m) : m.toFixed(1))

export const create = (host: GameHost): GameInstance => new StoryGame(host)

class StoryGame implements GameInstance {
  readonly #host: GameHost
  readonly #round: StoryRound<Story, Panel>
  readonly #wrap: HTMLElement
  readonly #slots: HTMLElement
  readonly #panels: HTMLElement
  readonly #title: HTMLElement
  readonly #hearts: HTMLElement
  readonly #streak: HTMLElement
  readonly #bar: HTMLElement
  readonly #barText: HTMLElement
  readonly #toast: HTMLElement
  #buttons: HTMLButtonElement[] = []
  #running = false
  #ended = false
  #secondsLeft = STORY_SECONDS
  #shownLeft = -1

  constructor(host: GameHost) {
    this.#host = host
    const seed = seedFrom('storyseed')
    this.#round = new StoryRound(STORIES, TWISTS, seed ? seededRandom(seed) : Math.random)
    warm([...STORIES.slice(0, 6).flatMap((s) => s.panels.map(pic)), ...TWISTS.map(pic)])
    this.#wrap = frameGame(host, 'story', `
      <div class="v2g__top">
        <p class="v2g__line"><b>${L('포코', 'POKO')}</b> ${L('“두둥! 내 이야기엔 반전이 있지~” 장면을 순서대로 누르고, 내가 지어낸 반전 카드는 피해요!', '“Dun dun! My stories have twists~” Tap the scenes in order — and dodge the twist I made up!')}</p>
        <p class="story__title" aria-live="polite"></p>
        <p class="story__hearts" role="img"></p>
        <p class="story__streak" aria-live="polite"></p>
      </div>
      <div class="story__timer" aria-hidden="true"><i></i><span></span></div>
      <ol class="story__slots" aria-label="${L('이야기 순서', 'Story order')}"></ol>
      <div class="story__panels" role="group" aria-label="${L('장면 카드', 'Scene cards')}"></div>
      <p class="v2g__toast" role="status"></p>`)
    this.#slots = this.#wrap.querySelector('.story__slots')!
    this.#panels = this.#wrap.querySelector('.story__panels')!
    this.#title = this.#wrap.querySelector('.story__title')!
    this.#hearts = this.#wrap.querySelector('.story__hearts')!
    this.#streak = this.#wrap.querySelector('.story__streak')!
    this.#bar = this.#wrap.querySelector('.story__timer')!
    this.#barText = this.#bar.querySelector('span')!
    this.#toast = this.#wrap.querySelector('.v2g__toast')!
    this.#deal()
  }

  #card(at: number): Panel {
    const r = this.#round
    const c = r.shown[at]!
    return c === TWIST ? r.twist! : r.story.panels[c]!
  }

  /** A new story on the table. */
  #deal(): void {
    const r = this.#round
    const s = r.story
    this.#title.textContent = `${L(s.titleKo, s.titleEn)} · ${r.index + 1}`
    this.#panels.dataset['n'] = String(r.cards)
    this.#panels.classList.remove('is-solved', 'is-flop')
    this.#panels.innerHTML = r.shown.map((_, i) => {
      const panel = this.#card(i)
      return `<button type="button" class="story__panel" data-choice="${i + 1}">
        <span class="story__badge" aria-hidden="true"></span>
        <span class="story__key" aria-hidden="true">${i + 1}</span>
        <span class="story__pic"><img src="${pic(panel)}" alt="" decoding="async"><i aria-hidden="true">${panel.mark}</i></span>
        <span class="story__text">${esc(L(panel.ko, panel.en))}</span>
      </button>`
    }).join('')
    this.#buttons = [...this.#panels.querySelectorAll<HTMLButtonElement>('.story__panel')]
    if (r.twist) this.#toast.textContent = L('포코가 반전을 하나 숨겨 놨어요!', 'Poko slipped in a twist!')
    this.#render()
  }

  #render(): void {
    const r = this.#round
    const s = r.story
    const showTwist = r.twistHit || r.outcome !== null
    this.#buttons.forEach((btn, i) => {
      const slot = r.placed.indexOf(i)
      const isTwist = r.shown[i] === TWIST
      btn.dataset['slot'] = slot >= 0 ? String(slot + 1) : ''
      btn.dataset['twist'] = isTwist && showTwist ? (r.twistHit ? 'hit' : 'dodged') : ''
      btn.querySelector('.story__badge')!.textContent = slot >= 0 ? String(slot + 1) : isTwist && showTwist ? '!' : ''
      const text = L(this.#card(i).ko, this.#card(i).en)
      const done = slot >= 0 || (isTwist && showTwist)
      btn.setAttribute('aria-disabled', done || r.outcome ? 'true' : 'false')
      btn.setAttribute('aria-label', slot >= 0
        ? L(`${slot + 1}번째 장면: ${text}`, `Scene ${slot + 1}: ${text}`)
        : isTwist && showTwist ? L(`포코의 반전: ${text}`, `Poko’s twist: ${text}`) : text)
    })
    this.#slots.innerHTML = s.panels.map((_, k) => {
      const at = r.placed[k]
      const panel = at !== undefined ? this.#card(at) : null
      return `<li class="story__slot${panel ? ' is-filled' : ''}"><b>${k + 1}</b>${panel ? `<img src="${pic(panel)}" alt="" decoding="async">` : ''}<span class="visually-hidden">${panel ? esc(L(panel.ko, panel.en)) : L('비어 있음', 'empty')}</span></li>`
    }).join('')
    this.#hearts.innerHTML = Array.from({ length: HEARTS }, (_, k) => `<span class="story__heart${k < r.hearts ? '' : ' is-gone'}">${HEART}</span>`).join('')
    this.#hearts.setAttribute('aria-label', L(`하트 ${r.hearts}개`, `${r.hearts} hearts left`))
    this.#streak.dataset['fever'] = r.fever ? 'on' : ''
    this.#streak.innerHTML = r.fever
      ? `<b>FEVER</b> ×${fmt(r.mult)}`
      : `×${fmt(r.mult)} <span>${L(`연속 퍼펙트 ${r.streak}`, `perfect streak ${r.streak}`)}</span>`
    this.#wrap.classList.toggle('is-fever', r.fever)
    this.#host.root.dataset['solved'] = String(r.solved)
    this.#host.root.dataset['story'] = String(r.index)
    this.#host.root.dataset['hearts'] = String(r.hearts)
    this.#host.root.dataset['streak'] = String(r.streak)
    this.#timer()
  }

  /** The story's own countdown bar. */
  #timer(): void {
    const r = this.#round
    const left = Math.ceil(r.left)
    this.#bar.style.setProperty('--left', String(r.limit ? r.left / r.limit : 0))
    this.#bar.classList.toggle('is-low', !r.outcome && r.left <= 3)
    if (left !== this.#shownLeft) {
      this.#shownLeft = left
      this.#barText.textContent = L(`${left}초`, `${left}s`)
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
    const choice = chosen(e, this.#host.root)
    if (!choice) return
    const at = Number(choice) - 1
    const ev = this.#round.pick(at)
    const btn = this.#buttons[at]
    if (ev.kind === 'place') {
      this.#host.sfx('story_place', 0.3)
      if (btn) floatText(btn, `+${ev.points}`)
      this.#toast.textContent = ''
    }
    if (ev.kind === 'wrong') {
      this.#host.sfx('game_fail', 0.14)
      this.#host.penalty(ev.cost)
      flash(btn, 'is-wrong')
      if (btn) floatText(btn, L(`-${ev.cost / 1000}초`, `-${ev.cost / 1000}s`), 'is-bad')
      this.#toast.textContent = L(`그 장면은 아직이에요! -${ev.cost / 1000}초`, `Not that one yet! -${ev.cost / 1000}s`)
    }
    if (ev.kind === 'twist') {
      this.#host.sfx('game_fail', 0.18)
      this.#host.penalty(ev.cost)
      flash(btn, 'is-wrong')
      if (btn) floatText(btn, L(`-${ev.cost / 1000}초`, `-${ev.cost / 1000}s`), 'is-bad')
      this.#toast.textContent = L(`포코: “헤헤, 속았지? 그건 내가 지어낸 반전!” -${ev.cost / 1000}초`, `Poko: “Hehe, gotcha! I made that twist up!” -${ev.cost / 1000}s`)
    }
    if (ev.kind === 'solved') {
      this.#host.sfx(ev.perfect ? 'game_clear' : 'star_get', 0.26)
      floatText(this.#panels, `+${ev.points}`, 'is-gold', 900)
      this.#panels.classList.add('is-solved')
      const r = this.#round
      const fever = ev.perfect && r.streak === FEVER_STREAK
      this.#toast.textContent = ev.perfect
        ? fever
          ? L(`FEVER! 퍼펙트 ${r.streak}연속 · +${ev.points}`, `FEVER! ${r.streak} perfect in a row · +${ev.points}`)
          : L(`PERFECT! +${ev.points} (남은 ${ev.seconds}초 보너스)`, `PERFECT! +${ev.points} (${ev.seconds}s left bonus)`)
        : L(`이야기 완성! +${ev.points}`, `Story told! +${ev.points}`)
    }
    this.#render()
    this.#host.hud(this.#round.score, this.#secondsLeft)
  }

  step(dt: number, secondsLeft: number): void {
    if (!this.#running || this.#ended) return
    this.#secondsLeft = secondsLeft
    const r = this.#round
    const st = r.step(Math.min(dt, 50) / 1000)
    if (st.kind === 'timeout' || st.kind === 'over') {
      this.#host.sfx('game_fail', 0.2)
      this.#panels.classList.add('is-flop')
      flash(this.#hearts, 'is-hit')
      this.#toast.textContent = st.kind === 'over'
        ? L('시간 초과! 하트가 다 떨어졌어요.', 'Out of time — and out of hearts.')
        : L(`시간 초과! 하트 -1 (남은 하트 ${st.hearts})`, `Out of time! -1 heart (${st.hearts} left)`)
      this.#render()
      if (st.kind === 'over') return this.#finish('caught')
    }
    if (st.kind === 'dealt') {
      const hadFocus = this.#panels.contains(document.activeElement) || document.activeElement === document.body
      this.#deal()
      if (hadFocus) this.#buttons[0]?.focus()
    } else this.#timer()
    this.#host.hud(r.score, secondsLeft)
    if (secondsLeft <= 0) this.#finish('time')
  }

  #finish(reason: 'caught' | 'time'): void {
    if (this.#ended) return
    this.#ended = true
    this.#running = false
    const r = this.#round
    this.#host.hud(r.score, this.#secondsLeft)
    this.#host.end({
      score: r.score,
      reason,
      detail: reason === 'caught'
        ? L(`하트가 다 떨어졌어요 · 이야기 ${r.solved}편 · 퍼펙트 ${r.perfects}`, `Out of hearts · ${r.solved} stories · ${r.perfects} perfect`)
        : L(`이야기 ${r.solved}편 · 퍼펙트 ${r.perfects} · 최고 연속 ${r.bestStreak}`, `${r.solved} stories · ${r.perfects} perfect · best streak ${r.bestStreak}`),
      stars: starsFor(r.score),
      success: reason === 'time',
    })
  }
}
