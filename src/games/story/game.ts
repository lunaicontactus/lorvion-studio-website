/**
 * 포코의 이야기 퍼즐 (EUNGARAGE 2.0). The rules are ./round.ts, the stories
 * ./stories.ts.
 *
 * The panels are real buttons — a click, a tap, the number keys 1–4, or
 * Tab + Enter — and each says its words aloud to a screen reader along with
 * the place it has been put in. Loaded on demand (./def.ts).
 */
import { L } from '@/systems/i18n'
import { seededRandom } from '@/scenes/npc'
import { STORY_ROUNDS, STORY_SECONDS, StoryRound, starsFor } from '@/games/story/round'
import { STORIES, type Story } from '@/games/story/stories'
import { frame } from '@/games/v2/art'
import { seedFrom } from '@/games/v2/rand'
import { chosen, flash, floatText, frameGame, warm } from '@/games/v2/ui'
import type { GameHost, GameInstance } from '@/games/types'
import type { GameInputEvent } from '@/games/input'

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const pic = (p: Story['panels'][number]): string => frame(p.who, p.act, p.dir, 2)

export const create = (host: GameHost): GameInstance => new StoryGame(host)

class StoryGame implements GameInstance {
  readonly #host: GameHost
  readonly #round: StoryRound<Story>
  readonly #wrap: HTMLElement
  readonly #slots: HTMLElement
  readonly #panels: HTMLElement
  readonly #title: HTMLElement
  readonly #toast: HTMLElement
  #buttons: HTMLButtonElement[] = []
  #running = false
  #ended = false
  #secondsLeft = STORY_SECONDS

  constructor(host: GameHost) {
    this.#host = host
    const seed = seedFrom('storyseed')
    this.#round = new StoryRound(STORIES, seed ? seededRandom(seed) : Math.random, STORY_ROUNDS)
    warm(this.#round.stories.flatMap((s) => s.panels.map(pic)))
    this.#wrap = frameGame(host, 'story', `
      <div class="v2g__top">
        <p class="v2g__line"><b>${L('포코', 'POKO')}</b> ${L('“음~ 이 장면, 순서가 뒤죽박죽이야!” 일어난 순서대로 눌러 주세요.', '“Hmm, these scenes are all mixed up!” Tap them in the order they happen.')}</p>
        <p class="story__title" aria-live="polite"></p>
      </div>
      <ol class="story__slots" aria-label="${L('이야기 순서', 'Story order')}"></ol>
      <div class="story__panels" role="group" aria-label="${L('장면 카드', 'Scene cards')}"></div>
      <p class="v2g__toast" role="status"></p>`)
    this.#slots = this.#wrap.querySelector('.story__slots')!
    this.#panels = this.#wrap.querySelector('.story__panels')!
    this.#title = this.#wrap.querySelector('.story__title')!
    this.#toast = this.#wrap.querySelector('.v2g__toast')!
    this.#deal()
  }

  /** A new story on the table. */
  #deal(): void {
    const r = this.#round
    const s = r.story
    if (!s) return
    this.#title.textContent = `${L(s.titleKo, s.titleEn)} · ${r.index + 1}/${r.stories.length}`
    this.#panels.dataset['n'] = String(r.shown.length)
    this.#panels.innerHTML = r.shown.map((p, i) => {
      const panel = s.panels[p]!
      return `<button type="button" class="story__panel" data-choice="${i + 1}">
        <span class="story__badge" aria-hidden="true"></span>
        <span class="story__key" aria-hidden="true">${i + 1}</span>
        <span class="story__pic"><img src="${pic(panel)}" alt="" decoding="async"><i aria-hidden="true">${panel.mark}</i></span>
        <span class="story__text">${esc(L(panel.ko, panel.en))}</span>
      </button>`
    }).join('')
    this.#buttons = [...this.#panels.querySelectorAll<HTMLButtonElement>('.story__panel')]
    this.#render()
  }

  #render(): void {
    const r = this.#round
    const s = r.story
    if (!s) return
    this.#buttons.forEach((btn, i) => {
      const slot = r.placed.indexOf(i)
      btn.dataset['slot'] = slot >= 0 ? String(slot + 1) : ''
      btn.querySelector('.story__badge')!.textContent = slot >= 0 ? String(slot + 1) : ''
      const text = L(s.panels[r.shown[i]!]!.ko, s.panels[r.shown[i]!]!.en)
      btn.setAttribute('aria-label', slot >= 0 ? L(`${slot + 1}번째 장면: ${text} (다시 누르면 빼기)`, `Scene ${slot + 1}: ${text} (press again to take it back)`) : text)
    })
    this.#slots.innerHTML = r.shown.map((_, k) => {
      const at = r.placed[k]
      const panel = at !== undefined ? s.panels[r.shown[at]!]! : null
      return `<li class="story__slot${panel ? ' is-filled' : ''}"><b>${k + 1}</b>${panel ? `<img src="${pic(panel)}" alt="" decoding="async">` : ''}<span class="visually-hidden">${panel ? esc(L(panel.ko, panel.en)) : L('비어 있음', 'empty')}</span></li>`
    }).join('')
    this.#host.root.dataset['solved'] = String(r.solved)
    this.#host.root.dataset['story'] = String(r.index)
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
    if (ev.kind === 'place') this.#host.sfx('story_place', 0.3)
    if (ev.kind === 'undo') this.#toast.textContent = L('장면을 뺐어요', 'Scene taken back')
    if (ev.kind === 'right') {
      this.#host.sfx('star_get', 0.24)
      floatText(this.#panels, `+${ev.points}`, 'is-gold')
      this.#panels.classList.add('is-solved')
      this.#toast.textContent = L(`이야기 완성! +${ev.points}`, `Story complete! +${ev.points}`)
    }
    if (ev.kind === 'wrong') {
      this.#host.sfx('game_fail', 0.14)
      flash(this.#panels, 'is-wrong')
      this.#toast.textContent = ev.kept > 0
        ? L(`앞의 ${ev.kept}장은 맞아요! 나머지를 다시 골라요.`, `The first ${ev.kept} are right! Try the rest again.`)
        : L('순서가 달라요. 다시 골라 보세요.', 'Not quite. Try the order again.')
    }
    this.#render()
    this.#host.hud(this.#round.score, this.#secondsLeft)
  }

  step(dt: number, secondsLeft: number): void {
    if (!this.#running || this.#ended) return
    this.#secondsLeft = secondsLeft
    if (this.#round.step(Math.min(dt, 50) / 1000)) {
      this.#panels.classList.remove('is-solved')
      if (this.#round.finished) return this.#finish('done')
      this.#deal()
      if (this.#panels.contains(document.activeElement) || document.activeElement === document.body) this.#buttons[0]?.focus()
    }
    this.#host.hud(this.#round.score, secondsLeft)
    if (secondsLeft <= 0) this.#finish('time')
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
      detail: r.finished
        ? L(`이야기 ${r.solved}편 완성 · 시간 보너스 ${bonus}`, `${r.solved} stories told · time bonus ${bonus}`)
        : L(`이야기 ${r.solved}편 완성 · 실수 ${r.mistakes}번`, `${r.solved} stories told · ${r.mistakes} mistakes`),
      stars: starsFor(r.score),
      success: r.finished,
    })
  }
}
