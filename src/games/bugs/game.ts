/**
 * 김로드의 버그 잡기 (EUNGARAGE 2.0, PART 14.3). The rules are ./round.ts.
 *
 * Nine little monitors as real buttons, so a mouse, a finger, Tab + Enter and
 * the number keys 1–9 all play it. Each monitor says what is on it to a
 * screen reader as it changes (bug, working code, NUNU's build badge, empty).
 */
import { seededRandom } from '@/scenes/npc'
import { L } from '@/systems/i18n'
import { BugRound, CELLS, starsFor, type Kind } from '@/games/bugs/round'
import type { GameDef, GameHost, GameInstance } from '@/games/types'
import type { GameInputEvent } from '@/games/input'

const ROUND = 45

const ICON: Readonly<Record<Kind, string>> = {
  bug: `<svg viewBox="0 0 32 32" aria-hidden="true"><ellipse cx="16" cy="18" rx="9" ry="10" fill="#e0584a"/><path d="M16 8v20" stroke="#3a1a1a" stroke-width="2"/><circle cx="12" cy="15" r="2" fill="#3a1a1a"/><circle cx="20" cy="21" r="2" fill="#3a1a1a"/><circle cx="16" cy="7" r="4" fill="#3a1a1a"/><path d="M7 14l-4-3M7 19H2M8 24l-4 3M25 14l4-3M25 19h5M24 24l4 3" stroke="#3a1a1a" stroke-width="2" stroke-linecap="round"/><circle cx="14.5" cy="6" r="1" fill="#fff"/><circle cx="17.5" cy="6" r="1" fill="#fff"/></svg>`,
  code: `<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="6" width="26" height="20" rx="3" fill="#d9f7e9"/><path d="M12 12l-4 4 4 4M20 12l4 4-4 4" stroke="#1d5a40" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M17 11l-2 10" stroke="#1d5a40" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  build: `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12" fill="#ffe99a" stroke="#c99a1e" stroke-width="2"/><path d="M10 16l4 4 8-9" stroke="#2f6b45" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
}
const LABEL: Readonly<Record<Kind | 'empty', string>> = {
  bug: L('버그 — 잡으세요!', 'Bug — catch it!'),
  code: L('정상 코드 — 누르지 마세요', 'Working code — leave it'),
  build: L('누누의 빌드 성공 배지 — 누르지 마세요', 'Nunu’s build badge — leave it'),
  empty: L('빈 화면', 'empty screen'),
}
/** The word under each thing on its screen, so it is never only a colour. */
const TAG: Readonly<Record<Kind, string>> = { bug: L('잡아!', 'CATCH!'), code: 'OK', build: 'BUILD ✓' }

export const BUGS_GAME: GameDef = {
  id: 'bugs',
  title: L('김로드의 버그 잡기', 'Kim Rod’s Bug Hunt'),
  hint: L('화면에 나타난 버그를 눌러 잡아요. 초록 정상 코드와 노란 빌드 배지는 누르면 안 돼요!', 'Tap the bugs that pop up on the screens. Never tap the green working code or the yellow build badge!'),
  controls: [
    { keys: L('1–9 / 클릭', '1–9 / click'), touch: L('버그 누르기', 'Tap a bug'), does: L('🐞 빨간 버그만 잡기', 'Catch only the red 🐞 bugs') },
    { keys: L('초록 코드 · 노란 배지', 'Green code · yellow badge'), touch: L('초록 코드 · 노란 배지', 'Green code · yellow badge'), does: L('누르면 감점!', 'Tapping them costs points!') },
  ],
  who: 'nunu',
  skin: 'v2',
  seconds: ROUND,
  holdKeys: [],
  controlKeys: Object.fromEntries(Array.from({ length: CELLS }, (_, i) => [String(i + 1), `c${i}`])),
  mount: (host) => new BugGame(host),
}

class BugGame implements GameInstance {
  readonly #host: GameHost
  readonly #round: BugRound
  readonly #grid: HTMLElement
  readonly #cells: HTMLButtonElement[]
  readonly #toast: HTMLElement
  readonly #legend: HTMLElement
  #running = false
  #ended = false
  #shown: (Kind | null)[] = Array.from({ length: CELLS }, () => null)

  constructor(host: GameHost) {
    this.#host = host
    const seed = Number(new URLSearchParams(location.search).get('bugseed'))
    this.#round = new BugRound({ seconds: ROUND, ...(Number.isFinite(seed) && seed > 0 ? { random: seededRandom(seed) } : {}) })
    host.root.classList.add('bug-game')
    this.#grid = document.createElement('div')
    this.#grid.className = 'bug-game__grid'
    this.#grid.innerHTML = Array.from({ length: CELLS }, (_, i) =>
      `<button type="button" class="bug-cell" data-control="c${i}" data-cell="${i}" data-kind="empty" aria-label="${this.#where(i)}: ${LABEL.empty}"><span class="bug-cell__no" aria-hidden="true">${i + 1}</span><span class="bug-cell__icon"></span><span class="bug-cell__tag" aria-hidden="true"></span></button>`).join('')
    // What to press and what not to, on screen the whole round, not only on
    // the ready card: the one rule of the game.
    const legend = document.createElement('p')
    legend.className = 'bug-game__legend'
    legend.innerHTML = `<span class="is-yes"><i>${ICON.bug}</i>${L('버그만 잡기!', 'Catch bugs only!')}</span><span class="is-no"><i>${ICON.code}</i><i>${ICON.build}</i>${L('정상 코드·빌드 배지는 그대로', 'Leave working code and badges')}</span>`
    host.root.append(legend, this.#grid)
    this.#legend = legend
    this.#cells = [...this.#grid.querySelectorAll<HTMLButtonElement>('.bug-cell')]
    this.#toast = document.createElement('p')
    this.#toast.className = 'bug-game__toast'
    this.#toast.setAttribute('role', 'status')
    host.root.append(this.#toast)
  }

  start(): void { this.#running = true }
  pause(): void { this.#running = false }
  resume(): void { this.#running = true }
  destroy(): void {
    this.#running = false
    this.#grid.remove()
    this.#legend.remove()
    this.#toast.remove()
  }

  onInput(e: GameInputEvent): void {
    if (!this.#running || this.#ended || e.kind !== 'PRESS' || !e.control?.startsWith('c')) return
    const cell = Number(e.control.slice(1))
    const ev = this.#round.hit(cell)
    const btn = this.#cells[cell]
    if (ev.kind === 'squash') {
      this.#host.sfx('eat_soft', 0.22)
      this.#flash(btn, 'is-squashed', `+${ev.points}${ev.streak > 2 ? L(` · ${ev.streak}연속`, ` · ${ev.streak} in a row`) : ''}`)
    } else if (ev.kind === 'oops') {
      this.#host.sfx('game_fail', 0.16)
      this.#flash(btn, 'is-oops', `${ev.points} · ${ev.what === 'build' ? L('빌드 배지는 누르면 안 돼!', 'Not the build badge!') : L('정상 코드였어! 버그만 잡아요', 'That was working code! Bugs only')}`)
    }
    this.#render()
  }

  step(dt: number, secondsLeft: number): void {
    if (!this.#running || this.#ended) return
    this.#round.step(Math.min(dt, 50) / 1000)
    this.#render()
    const r = this.#round
    this.#host.hud(r.score, secondsLeft)
    this.#host.root.dataset['squashed'] = String(r.squashed)
    this.#host.root.dataset['mistakes'] = String(r.mistakes)
    if (secondsLeft <= 0) this.#finish()
  }

  #render(): void {
    for (let i = 0; i < CELLS; i++) {
      const pop = this.#round.pops.find((p) => p.cell === i)
      const kind = pop?.kind ?? null
      if (kind === this.#shown[i]) continue
      this.#shown[i] = kind
      const btn = this.#cells[i]!
      btn.dataset['kind'] = kind ?? 'empty'
      btn.querySelector('.bug-cell__icon')!.innerHTML = kind ? ICON[kind] : ''
      btn.querySelector('.bug-cell__tag')!.textContent = kind ? TAG[kind] : ''
      btn.setAttribute('aria-label', `${this.#where(i)}: ${LABEL[kind ?? 'empty']}`)
    }
  }

  #where(i: number): string {
    return L(`${i + 1}번 화면`, `Screen ${i + 1}`)
  }

  #flash(btn: HTMLButtonElement | undefined, cls: string, text: string): void {
    this.#toast.textContent = text
    if (!btn) return
    btn.classList.remove('is-squashed', 'is-oops')
    void btn.offsetWidth
    btn.classList.add(cls)
  }

  #finish(): void {
    if (this.#ended) return
    this.#ended = true
    this.#running = false
    const r = this.#round
    this.#host.end({
      score: r.score,
      reason: 'time',
      detail: L(`버그 ${r.squashed}마리 · 실수 ${r.mistakes}번`, `${r.squashed} bugs · ${r.mistakes} mistakes`),
      stars: starsFor(r.score),
      success: true,
    })
  }
}
