/**
 * 김로드의 버그 잡기 (EUNGARAGE 2.0, PART 14.3 · 11-28 fast cut). The rules
 * are ./round.ts, the listing ./def.ts (this file is fetched when the game is
 * opened).
 *
 * Nine little monitors as real buttons, so a mouse, a finger, Tab + Enter and
 * the number keys 1–9 all play it. Each monitor says what is on it to a
 * screen reader as it changes (bug, runner, boss, working code, NUNU's build
 * badge, empty). Above them: three hearts, and the build bar that fills
 * towards the next BUILD PASSED.
 */
import './bugs.css'
import { seededRandom } from '@/scenes/npc'
import { L } from '@/systems/i18n'
import { floatText } from '@/games/v2/ui'
import { BOSS_HP, BugRound, CELLS, HEARTS, PASS_AT, multiplier, starsFor, type BugEvent, type Kind } from '@/games/bugs/round'
import type { GameHost, GameInstance } from '@/games/types'
import type { GameInputEvent } from '@/games/input'

const ROUND = 45

const LEGS = '<path d="M7 14l-4-3M7 19H2M8 24l-4 3M25 14l4-3M25 19h5M24 24l4 3" stroke="#3a1a1a" stroke-width="2" stroke-linecap="round"/>'
const ICON: Readonly<Record<Kind, string>> = {
  bug: `<svg viewBox="0 0 32 32" aria-hidden="true"><ellipse cx="16" cy="18" rx="9" ry="10" fill="#e0584a"/><path d="M16 8v20" stroke="#3a1a1a" stroke-width="2"/><circle cx="12" cy="15" r="2" fill="#3a1a1a"/><circle cx="20" cy="21" r="2" fill="#3a1a1a"/><circle cx="16" cy="7" r="4" fill="#3a1a1a"/>${LEGS}<circle cx="14.5" cy="6" r="1" fill="#fff"/><circle cx="17.5" cy="6" r="1" fill="#fff"/></svg>`,
  runner: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M1 12h5M0 17h5M1 22h5" stroke="#7fd3ff" stroke-width="2" stroke-linecap="round"/><ellipse cx="18" cy="18" rx="8" ry="9" fill="#4a8cff"/><path d="M18 9v18" stroke="#13254d" stroke-width="2"/><circle cx="15" cy="15" r="1.8" fill="#13254d"/><circle cx="21" cy="21" r="1.8" fill="#13254d"/><circle cx="18" cy="8" r="3.6" fill="#13254d"/><path d="M11 14l-3-3M10 19H7M11 24l-3 3M25 14l4-3M26 19h4M25 24l4 3" stroke="#13254d" stroke-width="2" stroke-linecap="round"/><circle cx="16.8" cy="7" r="1" fill="#fff"/><circle cx="19.4" cy="7" r="1" fill="#fff"/></svg>`,
  boss: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 6l2.5 3 2.5-4 2 4 2-4 2.5 4L23 6v5H9z" fill="#ffc21f" stroke="#a8700c" stroke-width="1.2" stroke-linejoin="round"/><ellipse cx="16" cy="20" rx="11" ry="10" fill="#b0306a"/><path d="M16 10v20" stroke="#2a0a1c" stroke-width="2"/><circle cx="11" cy="17" r="2.4" fill="#2a0a1c"/><circle cx="21" cy="23" r="2.4" fill="#2a0a1c"/><circle cx="21" cy="16" r="1.6" fill="#2a0a1c"/><circle cx="16" cy="12" r="4.2" fill="#2a0a1c"/><path d="M5 16l-4-3M5 21H0M6 26l-4 3M27 16l4-3M27 21h5M26 26l4 3" stroke="#2a0a1c" stroke-width="2.2" stroke-linecap="round"/><path d="M13.5 11l2 1M18.5 11l-2 1" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/></svg>`,
  code: `<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="6" width="26" height="20" rx="3" fill="#d9f7e9"/><path d="M12 12l-4 4 4 4M20 12l4 4-4 4" stroke="#1d5a40" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M17 11l-2 10" stroke="#1d5a40" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  build: `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12" fill="#ffe99a" stroke="#c99a1e" stroke-width="2"/><path d="M10 16l4 4 8-9" stroke="#2f6b45" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
}
const HEART = '<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 21S2 14.5 2 7.5A5 5 0 0 1 12 5a5 5 0 0 1 10 2.5C22 14.5 12 21 12 21z"/></svg>'
const LABEL: Readonly<Record<Kind | 'empty', string>> = {
  bug: L('버그 — 잡으세요!', 'Bug — catch it!'),
  runner: L('도망 버그 — 빨리 잡으세요! 곧 다른 화면으로 뛰어요', 'Runner bug — quick! It hops to another screen'),
  boss: L('보스 버그 — 세 번 빠르게 누르세요!', 'Boss bug — tap it three times, fast!'),
  code: L('정상 코드 — 누르지 마세요 (하트 −1)', 'Working code — leave it (costs a heart)'),
  build: L('누누의 빌드 성공 배지 — 누르지 마세요 (하트 −1)', 'Nunu’s build badge — leave it (costs a heart)'),
  empty: L('빈 화면', 'empty screen'),
}
/** The word under each thing on its screen, so it is never only a colour. */
const TAG: Readonly<Record<Kind, string>> = { bug: L('잡아!', 'CATCH!'), runner: L('빨리!', 'FAST!'), boss: 'BOSS', code: 'OK', build: 'BUILD ✓' }

export const create = (host: GameHost): GameInstance => new BugGame(host)

interface Mark { readonly el: HTMLElement; readonly cls: string; until: number }

class BugGame implements GameInstance {
  readonly #host: GameHost
  readonly #round: BugRound
  readonly #grid: HTMLElement
  readonly #cells: HTMLButtonElement[]
  readonly #toast: HTMLElement
  readonly #head: HTMLElement
  readonly #hearts: HTMLElement
  readonly #bar: HTMLElement
  #running = false
  #ended = false
  #t = 0
  #shown: string[] = Array.from({ length: CELLS }, () => '')
  #heartsShown = -1
  /** Short-lived classes (a flash, a shake), taken off by the round's own clock. */
  #marks: Mark[] = []

  constructor(host: GameHost) {
    this.#host = host
    const seed = Number(new URLSearchParams(location.search).get('bugseed'))
    this.#round = new BugRound({ seconds: ROUND, ...(Number.isFinite(seed) && seed > 0 ? { random: seededRandom(seed) } : {}) })
    host.root.classList.add('bug-game')
    host.root.classList.toggle('is-reduced', host.reduced)
    this.#grid = document.createElement('div')
    this.#grid.className = 'bug-game__grid'
    this.#grid.innerHTML = Array.from({ length: CELLS }, (_, i) =>
      `<button type="button" class="bug-cell" data-control="c${i}" data-cell="${i}" data-kind="empty" aria-label="${this.#where(i)}: ${LABEL.empty}"><span class="bug-cell__no" aria-hidden="true">${i + 1}</span><span class="bug-cell__icon"></span><span class="bug-cell__tag" aria-hidden="true"></span></button>`).join('')
    // The hearts, the build bar, and what to press and what not to — on
    // screen the whole round, not only on the ready card.
    const head = document.createElement('div')
    head.className = 'bug-game__head'
    head.innerHTML = `
      <p class="bug-game__hearts" role="img" aria-label="${L(`하트 ${HEARTS}개`, `${HEARTS} hearts`)}">${`<i>${HEART}</i>`.repeat(HEARTS)}</p>
      <p class="bug-game__bar" aria-hidden="true"><span class="bug-game__fill"></span><span class="bug-game__bartext"></span></p>
      <p class="bug-game__legend"><span class="is-yes"><i>${ICON.bug}</i><i>${ICON.runner}</i><i>${ICON.boss}</i>${L('버그만 잡기!', 'Bugs only!')}</span><span class="is-no"><i>${ICON.code}</i><i>${ICON.build}</i>${L('누르면 하트 −1', 'Tap = heart −1')}</span></p>`
    host.root.append(head, this.#grid)
    this.#head = head
    this.#hearts = head.querySelector('.bug-game__hearts')!
    this.#bar = head.querySelector('.bug-game__bar')!
    this.#cells = [...this.#grid.querySelectorAll<HTMLButtonElement>('.bug-cell')]
    this.#toast = document.createElement('p')
    this.#toast.className = 'bug-game__toast'
    this.#toast.setAttribute('role', 'status')
    host.root.append(this.#toast)
    this.#render()
  }

  start(): void { this.#running = true }
  pause(): void { this.#running = false }
  resume(): void { this.#running = true }
  destroy(): void {
    this.#running = false
    this.#grid.remove()
    this.#head.remove()
    this.#toast.remove()
  }

  onInput(e: GameInputEvent): void {
    if (!this.#running || this.#ended || e.kind !== 'PRESS' || !e.control?.startsWith('c')) return
    const cell = Number(e.control.slice(1))
    for (const ev of this.#round.hit(cell)) this.#event(ev)
    this.#render()
    if (this.#round.over) this.#finish('caught')
  }

  step(dt: number, secondsLeft: number): void {
    if (!this.#running || this.#ended) return
    const s = Math.min(dt, 50) / 1000
    this.#t += s
    for (const ev of this.#round.step(s)) this.#event(ev)
    this.#render()
    this.#marks = this.#marks.filter((m) => {
      if (m.until > this.#t) return true
      m.el.classList.remove(m.cls)
      return false
    })
    const r = this.#round
    this.#host.hud(r.score, secondsLeft)
    this.#host.root.dataset['squashed'] = String(r.squashed)
    this.#host.root.dataset['mistakes'] = String(r.mistakes)
    this.#host.root.dataset['hearts'] = String(r.hearts)
    if (r.over) this.#finish('caught')
    else if (secondsLeft <= 0) this.#finish('time')
  }

  #event(ev: BugEvent): void {
    const btn = ev.kind === 'squash' || ev.kind === 'hit' || ev.kind === 'oops' || ev.kind === 'escape' || ev.kind === 'hop' ? this.#cells[ev.cell] : undefined
    switch (ev.kind) {
      case 'squash':
        this.#host.sfx('bugs_squash', ev.what === 'boss' ? 0.36 : 0.3)
        this.#mark(btn, 'is-squashed', 0.32)
        if (btn) floatText(btn, `+${ev.points}${ev.mult > 1 ? ` ×${ev.mult}` : ''}`, ev.what === 'boss' ? 'is-gold' : '')
        this.#toast.textContent = ev.what === 'boss'
          ? L(`보스 버그 해치움! +${ev.points}`, `Boss bug down! +${ev.points}`)
          : ev.streak > 2 ? L(`+${ev.points} · ${ev.streak}연속`, `+${ev.points} · ${ev.streak} in a row`) : `+${ev.points}`
        break
      case 'hit':
        this.#host.sfx('bugs_squash', 0.2)
        this.#mark(btn, 'is-hit', 0.18)
        if (btn) floatText(btn, L(`${ev.hp}번 더!`, `${ev.hp} more!`), 'is-gold', 500)
        break
      case 'oops':
        this.#host.sfx('game_fail', 0.18)
        this.#mark(btn, 'is-oops', 0.36)
        this.#mark(this.#host.root, 'is-hurt', 0.4)
        if (btn) floatText(btn, L('하트 −1', 'heart −1'), 'is-bad')
        this.#toast.textContent = ev.what === 'build'
          ? L('빌드 배지는 누르면 안 돼! 하트 −1', 'Not the build badge! Heart −1')
          : L('정상 코드였어! 하트 −1', 'That was working code! Heart −1')
        break
      case 'pass':
        this.#host.sfx('star_get', 0.3)
        this.#mark(this.#grid, 'is-pass', 0.7)
        for (const c of ev.cells) {
          const b = this.#cells[c]
          this.#mark(b, 'is-squashed', 0.32)
          if (b) floatText(b, 'BUILD ✓', 'is-gold')
        }
        this.#toast.textContent = L(`BUILD PASSED! +${ev.points} · 이제 ×${multiplier(this.#round.streak)}`, `BUILD PASSED! +${ev.points} · now ×${multiplier(this.#round.streak)}`)
        break
      case 'hop':
        this.#mark(btn, 'is-hop', 0.3)
        break
      case 'escape':
        if (ev.cost) {
          this.#host.sfx('game_fail', 0.18)
          this.#mark(this.#host.root, 'is-hurt', 0.4)
          if (btn) floatText(btn, L('하트 −1', 'heart −1'), 'is-bad')
          this.#toast.textContent = L('보스 버그가 도망갔어! 하트 −1', 'The boss bug got away! Heart −1')
        } else {
          if (btn) floatText(btn, L('놓침', 'missed'), 'is-bad', 500)
          if (this.#round.streak === 0) this.#toast.textContent = L('버그가 도망갔어요 · 연속 끊김', 'A bug got away · streak lost')
        }
        break
      default:
        break
    }
  }

  #mark(el: HTMLElement | undefined, cls: string, seconds: number): void {
    if (!el) return
    el.classList.remove(cls)
    void el.offsetWidth
    el.classList.add(cls)
    const had = this.#marks.find((m) => m.el === el && m.cls === cls)
    if (had) had.until = this.#t + seconds
    else this.#marks.push({ el, cls, until: this.#t + seconds })
  }

  #render(): void {
    const r = this.#round
    for (let i = 0; i < CELLS; i++) {
      const pop = r.pops.find((p) => p.cell === i)
      const kind = pop?.kind ?? null
      const key = pop ? `${pop.id}:${pop.hp ?? ''}` : ''
      if (key === this.#shown[i]) continue
      const fresh = (this.#shown[i] ?? '').split(':')[0] !== String(pop?.id ?? '')
      this.#shown[i] = key
      const btn = this.#cells[i]!
      btn.dataset['kind'] = kind ?? 'empty'
      if (fresh) btn.querySelector('.bug-cell__icon')!.innerHTML = kind ? ICON[kind] : ''
      const hp = pop?.hp ?? BOSS_HP
      btn.querySelector('.bug-cell__tag')!.textContent = kind === 'boss' ? `BOSS ×${hp}` : kind ? TAG[kind] : ''
      btn.setAttribute('aria-label', `${this.#where(i)}: ${LABEL[kind ?? 'empty']}${kind === 'boss' ? L(` (${hp}번 남음)`, ` (${hp} to go)`) : ''}`)
    }
    if (r.hearts !== this.#heartsShown) {
      this.#heartsShown = r.hearts
      this.#hearts.querySelectorAll('i').forEach((h, i) => h.classList.toggle('is-lost', i >= r.hearts))
      this.#hearts.setAttribute('aria-label', L(`하트 ${r.hearts}개 남음`, `${r.hearts} of ${HEARTS} hearts`))
    }
    const into = r.streak % PASS_AT
    const mult = multiplier(r.streak)
    this.#bar.style.setProperty('--fill', String(into / PASS_AT))
    this.#bar.dataset['mult'] = String(mult)
    this.#bar.querySelector('.bug-game__bartext')!.textContent = `BUILD ${into}/${PASS_AT}${mult > 1 ? ` · ×${mult}` : ''}`
  }

  #where(i: number): string {
    return L(`${i + 1}번 화면`, `Screen ${i + 1}`)
  }

  #finish(reason: 'time' | 'caught'): void {
    if (this.#ended) return
    this.#ended = true
    this.#running = false
    const r = this.#round
    const what = L(`버그 ${r.squashed}마리 · BUILD PASSED ${r.passes}번 · 최고 ${r.bestStreak}연속`, `${r.squashed} bugs · ${r.passes} builds passed · best streak ${r.bestStreak}`)
    this.#host.end({
      score: r.score,
      reason,
      detail: reason === 'caught' ? L(`하트가 다 떨어졌어요 · ${what}`, `Out of hearts · ${what}`) : what,
      stars: starsFor(r.score),
      success: reason === 'time',
    })
  }
}
