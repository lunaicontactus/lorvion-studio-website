/**
 * 루키의 짝 맞추기 (EUNGARAGE 2.0). The rules are ./round.ts.
 *
 * Stages of research cards as real buttons: a click, a tap, Tab + Enter, or
 * the arrow keys to move between them and Enter to turn one. Each stage
 * opens with a peek, then the cards turn down. From stage 2 RUKI swaps two
 * face-down cards after every second wrong pair: the two cards visibly
 * travel to each other's place (reduced motion: they glow instead). The
 * faces are the crew's own portraits, the garage's own props and the
 * arcade's own little drawings. Loaded on demand (./def.ts).
 */
import './memory.css'
import { L } from '@/systems/i18n'
import { seededRandom } from '@/scenes/npc'
import { MEMORY_SECONDS, MemoryRound, SWAP_TIME, WRONG_MS, starsFor, type MemoryEvent } from '@/games/memory/round'
import { portrait } from '@/games/v2/art'
import { BULB, STAR, TREAT } from '@/games/v2/icons'
import { seedFrom } from '@/games/v2/rand'
import { chosen, flash, floatText, frameGame, warm } from '@/games/v2/ui'
import type { GameHost, GameInstance } from '@/games/types'
import type { GameInputEvent } from '@/games/input'

interface Face { readonly src?: string; readonly svg?: string; readonly ko: string; readonly en: string }

/** Every face a card can have: what it shows, and what it is called. */
const FACES: Readonly<Record<string, Face>> = {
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
  // Stage 3 needs ten pairs: the arcade's own drawings fill the pool.
  bulb: { svg: BULB, ko: '아이디어 전구', en: 'Idea bulb' },
  star: { svg: STAR, ko: '소원별', en: 'Wish star' },
  treat: { svg: TREAT, ko: '생선 간식', en: 'Fish treat' },
}
const POOL = Object.keys(FACES)

export const create = (host: GameHost): GameInstance => new MemoryGame(host)

class MemoryGame implements GameInstance {
  readonly #host: GameHost
  readonly #round: MemoryRound
  readonly #wrap: HTMLElement
  readonly #grid: HTMLElement
  #cards: HTMLButtonElement[] = []
  readonly #toast: HTMLElement
  readonly #line: HTMLElement
  readonly #stage: HTMLElement
  readonly #mult: HTMLElement
  readonly #tries: HTMLElement
  #running = false
  /** Until the countdown is over every card shows its back: the peek is the round's, not the countdown's. */
  #started = false
  #ended = false
  #secondsLeft = MEMORY_SECONDS
  /** Reduced motion: RUKI's two cards glow instead of travelling, for this long (seconds). */
  #glow: { els: HTMLElement[]; left: number } | null = null

  constructor(host: GameHost) {
    this.#host = host
    const seed = seedFrom('memoryseed')
    this.#round = new MemoryRound(POOL, seed ? seededRandom(seed) : Math.random)
    warm(POOL.flatMap((k) => (FACES[k]!.src ? [FACES[k]!.src!] : [])))
    this.#wrap = frameGame(host, 'memory', `
      <div class="v2g__top">
        <p class="v2g__line"><b>${L('루키', 'RUKI')}</b> <span data-line>${L('“처음 한순간 카드가 다 보여요. 잘 봐 둬!”', '“All the cards show for a moment first. Look closely!”')}</span></p>
        <p class="memory__chips" aria-live="off">
          <span class="memory__chip memory__chip--stage" data-stage>${L('1단계', 'Stage 1')}</span>
          <span class="memory__chip memory__chip--mult" data-mult data-on="false">×1</span>
          <span class="memory__chip memory__tries">${L('짝', 'Pairs')} <b data-pairs>0</b>/<b data-total>6</b> · ${L('시도', 'Tries')} <b data-tries>0</b></span>
        </p>
      </div>
      <div class="memory__grid" role="group" aria-label="${L('연구 카드', 'Research cards')}"></div>
      <p class="v2g__toast" role="status"></p>`)
    this.#grid = this.#wrap.querySelector('.memory__grid')!
    this.#toast = this.#wrap.querySelector('.v2g__toast')!
    this.#line = this.#wrap.querySelector('[data-line]')!
    this.#stage = this.#wrap.querySelector('[data-stage]')!
    this.#mult = this.#wrap.querySelector('[data-mult]')!
    this.#tries = this.#wrap.querySelector('.memory__tries')!
    this.#buildTable()
  }

  /** A fresh table for the round's current stage. */
  #buildTable(): void {
    const r = this.#round
    // A keyboard player keeps their place on the new table.
    const hadFocus = this.#grid.contains(document.activeElement)
    this.#grid.style.setProperty('--cols', String(r.cols))
    const rows = r.cards.length / r.cols
    this.#grid.style.setProperty('--rows', String(rows))
    this.#grid.style.setProperty('--ratio', `${r.cols} / ${(rows * 1.1).toFixed(2)}`)
    this.#grid.style.setProperty('--ratio-short', `${(r.cols * 1.35).toFixed(2)} / ${rows}`)
    this.#grid.dataset['n'] = String(r.cards.length)
    this.#grid.innerHTML = r.cards.map((_, i) => `
      <button type="button" class="memory__card" data-choice="${i + 1}" data-state="down">
        <span class="memory__inner" aria-hidden="true">
          <span class="memory__back"><span class="memory__seal">R</span></span>
          <span class="memory__face"></span>
        </span>
      </button>`).join('')
    this.#cards = [...this.#grid.querySelectorAll<HTMLButtonElement>('.memory__card')]
    this.#stage.textContent = L(`${r.stage}단계`, `Stage ${r.stage}`)
    this.#wrap.querySelector('[data-total]')!.textContent = String(r.total)
    this.#host.root.dataset['stage'] = String(r.stage)
    this.#render()
    if (hadFocus) this.#cards[0]?.focus({ preventScroll: true })
  }

  /** What a card shows right now. */
  #shown(i: number): 'down' | 'up' | 'done' {
    return this.#started ? this.#round.cards[i]!.state : 'down'
  }

  #label(i: number): string {
    const card = this.#round.cards[i]!
    const face = FACES[card.face]!
    const name = L(face.ko, face.en)
    const where = L(`${i + 1}번 카드`, `Card ${i + 1}`)
    const state = this.#shown(i)
    if (state === 'down') return `${where}: ${L('뒤집혀 있음', 'face down')}`
    if (state === 'done') return `${where}: ${name} (${L('짝 찾음', 'paired')})`
    return `${where}: ${name}`
  }

  start(): void {
    this.#running = true
    this.#started = true
    this.#render()
  }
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
    this.#apply(this.#round.flip(i))
  }

  /** Show what the rules say happened. */
  #apply(events: readonly MemoryEvent[]): void {
    if (events.length === 0) return
    let rebuilt = false
    for (const ev of events) {
      switch (ev.kind) {
        case 'flip':
          this.#host.sfx('memory_flip', 0.3)
          break
        case 'pair': {
          this.#host.sfx('memory_match', 0.32)
          const at = this.#cards[ev.cards[1]]
          if (at) floatText(at, ev.mult > 1 ? `+${ev.points} ×${ev.mult}` : `+${ev.points}`, ev.mult >= 3 ? 'is-gold' : '')
          for (const c of ev.cards) flash(this.#cards[c], 'is-pair')
          if (ev.streak === 4) {
            this.#say(L('“유레카!” 4연속 — 이제 짝마다 ×3', '“Eureka!” Four in a row — every pair ×3 now'))
            flash(this.#grid, 'is-eureka')
          } else {
            this.#say(ev.streak > 1 ? L(`${ev.streak}연속 짝! ×${ev.mult}  +${ev.points}`, `${ev.streak} pairs in a row! ×${ev.mult}  +${ev.points}`) : L(`짝을 찾았어요! +${ev.points}`, `A pair! +${ev.points}`))
          }
          break
        }
        case 'miss': {
          this.#host.penalty(WRONG_MS)
          this.#host.sfx('game_fail', 0.12)
          for (const c of ev.cards) flash(this.#cards[c], 'is-miss')
          const at = this.#cards[ev.cards[1]]
          if (at) floatText(at, L('-1초', '-1s'), 'is-bad')
          this.#say(ev.swapNext
            ? L('틀렸어요 -1초 · 루키가 노트를 섞으려 해요… 잘 봐요!', 'Wrong, -1 s · Ruki is about to reshuffle… watch!')
            : L('앗, 다른 카드예요 -1초', 'Oops, not the same, -1 s'))
          break
        }
        case 'swap':
          this.#showSwap(ev.cards)
          break
        case 'peekEnd':
          this.#line.textContent = this.#round.stage >= 2
            ? L('“틀린 짝이 두 번 나오면 내가 카드 두 장을 바꿔 둘 거야!”', '“Every second wrong pair, I swap two cards!”')
            : L('“자, 이제 기억해 봐!”', '“Now, remember!”')
          break
        case 'stage':
          this.#host.sfx('star_get', 0.26)
          floatText(this.#grid, L(`${ev.stage}단계 완료! +${ev.bonus}`, `Stage ${ev.stage} clear! +${ev.bonus}`), 'is-gold memory__big', 1100)
          this.#say(L(`${ev.stage}단계 완료! 보너스 +${ev.bonus} · 다음은 카드가 더 많아요`, `Stage ${ev.stage} clear! Bonus +${ev.bonus} · more cards next`))
          break
        case 'deal':
          this.#buildTable()
          rebuilt = true
          this.#line.textContent = L(`“${ev.stage}단계! 카드 ${this.#round.cards.length}장, 한순간만 보여 줄게.”`, `“Stage ${ev.stage}! ${this.#round.cards.length} cards — one quick look.”`)
          break
        default:
          break
      }
    }
    if (!rebuilt) this.#render()
  }

  /**
   * RUKI's reshuffle: the two cards change places on screen, so a watchful
   * player can follow them. The rules have already swapped what they hold.
   */
  #showSwap(cards: readonly [number, number]): void {
    const [a, b] = cards.map((i) => this.#cards[i]!) as [HTMLButtonElement, HTMLButtonElement]
    // What they showed belongs to the other card now: the next turn draws it afresh.
    for (const el of [a, b]) el.querySelector('.memory__face')!.textContent = ''
    this.#line.textContent = L('“잠깐, 노트 정리 좀 할게!” 두 장이 자리를 바꿔요.', '“Hold on, let me sort my notes!” Two cards change places.')
    this.#host.sfx('memory_flip', 0.24)
    this.#host.root.dataset['swaps'] = String(this.#round.swaps)
    if (this.#host.reduced || typeof a.animate !== 'function') {
      // No travel: a steady glow on both, taken off by `step` (no timer of its own).
      this.#clearGlow()
      for (const el of [a, b]) el.classList.add('is-swapped')
      this.#glow = { els: [a, b], left: 1.4 }
      return
    }
    const ra = a.getBoundingClientRect()
    const rb = b.getBoundingClientRect()
    const ms = SWAP_TIME * 1000 - 40
    // Each button now holds the other's card: it travels in from there.
    for (const [el, from, to] of [[b, ra, rb], [a, rb, ra]] as const) {
      const dx = from.left - to.left
      const dy = from.top - to.top
      el.classList.add('is-swapping')
      const anim = el.animate([
        { transform: `translate(${dx}px, ${dy}px)` },
        { transform: `translate(${dx / 2}px, ${dy / 2 - 18}px) scale(1.08)`, offset: 0.5 },
        { transform: 'none' },
      ], { duration: ms, easing: 'ease-in-out' })
      anim.onfinish = anim.oncancel = () => el.classList.remove('is-swapping')
    }
  }

  #clearGlow(): void {
    for (const el of this.#glow?.els ?? []) el.classList.remove('is-swapped')
    this.#glow = null
  }

  #say(text: string): void {
    this.#toast.textContent = text
  }

  /** The arrow keys walk the board. */
  #move(dir: string): void {
    const at = this.#cards.indexOf(document.activeElement as HTMLButtonElement)
    const n = this.#cards.length
    const cols = this.#round.cols
    if (at < 0) return void this.#cards[0]?.focus()
    const step = dir === 'left' ? -1 : dir === 'right' ? 1 : dir === 'up' ? -cols : dir === 'down' ? cols : 0
    const to = at + step
    if (to >= 0 && to < n) this.#cards[to]!.focus()
  }

  step(dt: number, secondsLeft: number): void {
    if (!this.#running || this.#ended) return
    this.#secondsLeft = secondsLeft
    const s = Math.min(dt, 64) / 1000
    if (this.#glow && (this.#glow.left -= s) <= 0) this.#clearGlow()
    this.#apply(this.#round.step(s))
    this.#host.hud(this.#round.score, secondsLeft)
    if (secondsLeft <= 0) this.#finish()
  }

  #render(): void {
    const r = this.#round
    r.cards.forEach((card, i) => {
      const btn = this.#cards[i]!
      const face = btn.querySelector<HTMLElement>('.memory__face')!
      const state = this.#shown(i)
      if (state !== 'down' && !face.firstChild) {
        const f = FACES[card.face]!
        face.innerHTML = `${f.src ? `<img src="${f.src}" alt="" decoding="async">` : f.svg ?? ''}<span>${L(f.ko, f.en)}</span>`
      }
      const label = this.#label(i)
      if (btn.getAttribute('aria-label') !== label) btn.setAttribute('aria-label', label)
      if (btn.dataset['state'] !== state) btn.dataset['state'] = state
    })
    this.#grid.dataset['phase'] = r.phase
    this.#grid.setAttribute('aria-busy', String(r.phase !== 'play'))
    this.#tries.querySelector('[data-tries]')!.textContent = String(r.tries)
    this.#tries.querySelector('[data-pairs]')!.textContent = String(r.pairs)
    this.#mult.textContent = `×${r.mult}`
    this.#mult.dataset['on'] = String(r.mult > 1)
    this.#mult.dataset['hot'] = String(r.mult >= 3)
    this.#host.hud(r.score, this.#secondsLeft)
    this.#host.root.dataset['pairs'] = String(r.found)
    this.#host.root.dataset['tries'] = String(r.tries)
  }

  #finish(): void {
    if (this.#ended) return
    this.#ended = true
    this.#running = false
    const r = this.#round
    this.#host.hud(r.score, 0)
    const stars = starsFor(r.score, r.stage)
    this.#host.end({
      score: r.score,
      reason: 'time',
      detail: L(
        `${r.stage}단계까지 · 짝 ${r.found}쌍 · 틀림 ${r.misses} · 최고 ${r.bestStreak}연속${r.stage < 3 ? ' · ★3은 3단계부터' : ''}`,
        `Reached stage ${r.stage} · ${r.found} pairs · ${r.misses} wrong · best ${r.bestStreak} in a row${r.stage < 3 ? ' · ★3 needs stage 3' : ''}`,
      ),
      stars,
      success: stars > 0,
    })
  }
}
