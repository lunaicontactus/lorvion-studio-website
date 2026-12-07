/**
 * 모모의 차고 정리 대작전 (EUNGARAGE 2.0, 12-07). The rules are ./round.ts, the pictures ./items.ts.
 *
 * The floor holds the mess; the boxes are a row of real buttons under it. Three ways to put a thing
 * away, all the same to the rules:
 *   - drag it onto its box (mouse or finger);
 *   - tap it, then tap its box;
 *   - the keyboard: ← → (or A D) to choose a thing, then 1–5 for its box (or Tab to it and Enter).
 * REVEN slinks in now and then from the second pile: tap her (or press 0 or R) before she knocks
 * something back onto the floor. Nothing here is timed to music or to frames: a sort is judged by
 * which box the thing went into. Loaded on demand (./def.ts).
 */
import './tidy.css'
import { L } from '@/systems/i18n'
import { seededRandom } from '@/scenes/npc'
import { COLS, REVEN_FROM, ROWS, TIDY_SECONDS, TidyRound, WRONG_PENALTY, multiplier, starsFor, type Kind, type Thing } from '@/games/tidy/round'
import { boxName, boxSvg, thingName, thingSvg, tintName } from '@/games/tidy/items'
import { frame } from '@/games/v2/art'
import { seedFrom } from '@/games/v2/rand'
import { chosen, flash, floatText, frameGame, warm } from '@/games/v2/ui'
import { setText } from '@/games/text'
import type { GameHost, GameInstance } from '@/games/types'
import type { GameInputEvent } from '@/games/input'

const MOMO_LOOK = frame('momo', 'look', 'front', 2)
const MOMO_WORK = frame('momo', 'work', 'front', 2)
const MOMO_OOPS = frame('momo', 'look', 'front', 5)
const MOMO_DANCE = Array.from({ length: 6 }, (_, i) => frame('momo', 'wave', 'front', i + 1))
const REVEN_WALK = Array.from({ length: 8 }, (_, i) => frame('reven', 'walk', 'left', i + 1))
const REVEN_LOOK = frame('reven', 'look', 'front', 3)
/** A thing's sound as it goes in its box: the site's own effects. */
const SOUND: Readonly<Record<Kind, string>> = { tool: 'tools_clink', sticker: 'sticker_stick', cassette: 'rhythm_hit', ribbon: 'memory_match', pack: 'pc_click' }

export const create = (host: GameHost): GameInstance => new TidyGame(host)

interface Drag {
  readonly id: number
  readonly el: HTMLElement
  readonly x0: number
  readonly y0: number
  moved: boolean
}

class TidyGame implements GameInstance {
  readonly #host: GameHost
  readonly #round: TidyRound
  readonly #wrap: HTMLElement
  readonly #floor: HTMLElement
  readonly #boxRow: HTMLElement
  readonly #toast: HTMLElement
  readonly #momo: HTMLImageElement
  readonly #reven: HTMLButtonElement
  readonly #revenImg: HTMLImageElement
  readonly #wave: HTMLElement
  readonly #left: HTMLElement
  readonly #combo: HTMLElement
  readonly #jitter: () => number
  #things = new Map<number, HTMLButtonElement>()
  #boxes: HTMLButtonElement[] = []
  #picked: number | null = null
  #drag: Drag | null = null
  #running = false
  #ended = false
  #secondsLeft = TIDY_SECONDS
  /** MOMO's dance and REVEN's walk: which frame, and how long it has shown. */
  #danceT = 0
  #walkT = 0

  constructor(host: GameHost) {
    this.#host = host
    const seed = seedFrom('tidyseed')
    this.#round = new TidyRound(seed ? seededRandom(seed) : Math.random)
    this.#jitter = seededRandom(seed ?? Math.floor(Math.random() * 1e6) + 1)
    warm([MOMO_LOOK, MOMO_WORK, MOMO_OOPS, ...MOMO_DANCE, ...REVEN_WALK, REVEN_LOOK])
    this.#wrap = frameGame(host, 'tidy', `
      <div class="v2g__top">
        <img class="tidy__momo" src="${MOMO_LOOK}" alt="" width="72" height="72" decoding="async">
        <p class="v2g__line"><b>${L('모모', 'MOMO')}</b> ${L('“으아, 차고가 엉망이야! 물건을 알맞은 상자에 넣어 줘~” 끌어다 놓거나, 물건을 누르고 상자를 눌러요. 레븐이 오면 눌러서 쫓아요!', '“Eek, the garage is a mess! Put each thing in its box~” Drag it there, or tap the thing and then its box. If Reven sneaks in, tap her away!')}</p>
        <div class="tidy__status">
          <p class="tidy__wave"></p>
          <p class="tidy__left"></p>
          <p class="tidy__combo" data-fever=""></p>
        </div>
      </div>
      <div class="tidy__floor" role="group" aria-label="${L('어질러진 차고 바닥', 'The messy garage floor')}">
        <button type="button" class="tidy__reven" data-choice="reven" hidden aria-label="${L('레븐 쫓기', 'Shoo Reven')}">
          <img src="${REVEN_WALK[0]}" alt="" width="96" height="96" decoding="async"><span class="tidy__bubble" aria-hidden="true">${L('냥?', 'Nya?')}</span>
        </button>
        <div class="tidy__party" hidden aria-hidden="true"></div>
      </div>
      <div class="tidy__boxes" role="group" aria-label="${L('정리 상자', 'Boxes')}"></div>
      <p class="v2g__toast" role="status"></p>`)
    this.#floor = this.#wrap.querySelector('.tidy__floor')!
    this.#boxRow = this.#wrap.querySelector('.tidy__boxes')!
    this.#toast = this.#wrap.querySelector('.v2g__toast')!
    this.#momo = this.#wrap.querySelector('.tidy__momo')!
    this.#reven = this.#wrap.querySelector('.tidy__reven')!
    this.#revenImg = this.#reven.querySelector('img')!
    this.#wave = this.#wrap.querySelector('.tidy__wave')!
    this.#left = this.#wrap.querySelector('.tidy__left')!
    this.#combo = this.#wrap.querySelector('.tidy__combo')!
    this.#deal()
  }

  // ── Drawing ──────────────────────────────────────────────────────────────

  /** A new pile and its boxes. */
  #deal(): void {
    const r = this.#round
    for (const el of this.#things.values()) el.remove()
    this.#things.clear()
    this.#picked = null
    this.#boxRow.style.setProperty('--n', String(r.kinds.length))
    this.#boxRow.innerHTML = r.kinds.map((k, i) => `
      <button type="button" class="tidy__box" data-choice="${i + 1}" data-kind="${k}">
        <span class="tidy__num" aria-hidden="true">${i + 1}</span>
        <span class="tidy__boxpic">${boxSvg(k)}</span>
        <b>${boxName(k)}</b>
        <small class="tidy__count" aria-hidden="true">0</small>
      </button>`).join('')
    this.#boxes = [...this.#boxRow.querySelectorAll<HTMLButtonElement>('.tidy__box')]
    for (const t of r.floor) this.#addThing(t, false)
    this.#momo.src = MOMO_LOOK
    this.#status()
    this.#labelBoxes()
    this.#root.dataset['wave'] = String(r.wave)
  }

  get #root(): HTMLElement {
    return this.#host.root
  }

  #addThing(t: Thing, pop: boolean): void {
    const el = document.createElement('button')
    el.type = 'button'
    el.className = 'tidy__thing'
    el.dataset['thing'] = String(t.id)
    el.dataset['kind'] = t.kind
    el.innerHTML = thingSvg(t.kind, t.tint)
    el.setAttribute('aria-label', `${tintName(t.tint)} ${thingName(t.kind)}`)
    this.#place(el, t)
    this.#floor.append(el)
    this.#things.set(t.id, el)
    if (pop) flash(el, 'is-back')
  }

  /** Where a thing lies: its place on the floor's grid, a little off-centre and turned. */
  #place(el: HTMLElement, t: Thing): void {
    const col = t.place % COLS
    const row = Math.floor(t.place / COLS)
    const jx = (this.#jitter() - 0.5) * 0.36
    const jy = (this.#jitter() - 0.5) * 0.3
    el.style.setProperty('--x', `${(((col + 0.5 + jx) / COLS) * 100).toFixed(1)}%`)
    el.style.setProperty('--y', `${(((row + 0.5 + jy) / ROWS) * 100).toFixed(1)}%`)
    el.style.setProperty('--r', `${Math.round((this.#jitter() - 0.5) * 34)}deg`)
  }

  #status(): void {
    const r = this.#round
    setText(this.#wave, L(`${r.wave}번째 더미`, `Pile ${r.wave}`))
    setText(this.#left, L(`남은 물건 ${r.floor.length}`, `${r.floor.length} left`))
    const mult = multiplier(r.combo)
    setText(this.#combo, r.combo >= 2 ? `${mult >= 4 ? 'FEVER ' : ''}${r.combo} COMBO ×${mult}` : `×${mult}`)
    if (this.#combo.dataset['fever'] !== String(mult >= 4)) this.#combo.dataset['fever'] = String(mult >= 4)
    this.#root.dataset['sorted'] = String(r.sorted)
    this.#root.dataset['combo'] = String(r.combo)
  }

  #labelBoxes(): void {
    const r = this.#round
    this.#boxes.forEach((b, i) => {
      const n = r.boxes[i]?.length ?? 0
      setText(b.querySelector('.tidy__count'), String(n))
      b.setAttribute('aria-label', L(`${i + 1}번 ${boxName(r.kinds[i]!)} (${n}개 정리됨)`, `${i + 1}: ${boxName(r.kinds[i]!)} (${n} put away)`))
    })
  }

  #pick(id: number | null): void {
    if (this.#picked !== null) this.#things.get(this.#picked)?.classList.remove('is-picked')
    this.#picked = id
    const el = id === null ? null : this.#things.get(id)
    el?.classList.add('is-picked')
    this.#boxRow.classList.toggle('is-ready', !!el)
    if (el) {
      const t = this.#round.floor.find((x) => x.id === id)
      if (t) setText(this.#toast, L(`${tintName(t.tint)} ${thingName(t.kind)} — 어느 상자일까요?`, `${tintName(t.tint)} ${thingName(t.kind)} — which box?`))
    }
  }

  // ── Input ────────────────────────────────────────────────────────────────

  onInput(e: GameInputEvent): void {
    if (!this.#running || this.#ended) return
    switch (e.kind) {
      case 'PRESS':
        if (e.control === 'shoo') return this.#shoo()
        return this.#cycle(e.control === 'prev' ? -1 : 1)
      case 'DRAG_START':
        return this.#dragStart(e.x ?? 0, e.y ?? 0)
      case 'DRAG_MOVE':
        return this.#dragMove(e.x ?? 0, e.y ?? 0)
      case 'DRAG_END':
        return this.#dragEnd(e.x ?? 0, e.y ?? 0, e.forced === true)
      case 'SELECT': {
        const c = chosen(e, this.#root)
        if (c === 'reven') return this.#shoo()
        if (c && /^[1-9]$/.test(c)) return this.#toBox(Number(c) - 1)
        // Enter on a focused thing chooses it.
        const focused = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('.tidy__thing')
        if (e.key === 'Enter' && focused && this.#root.contains(focused)) this.#pick(Number(focused.dataset['thing']))
        return
      }
      default:
    }
  }

  /** ← → : the next thing on the floor, in reading order. */
  #cycle(by: number): void {
    const order = [...this.#round.floor].sort((a, b) => a.place - b.place).map((t) => t.id)
    if (!order.length) return
    const at = this.#picked === null ? (by > 0 ? -1 : 0) : order.indexOf(this.#picked)
    const next = order[(at + by + order.length) % order.length]!
    this.#pick(next)
    this.#things.get(next)?.focus({ preventScroll: true })
  }

  #client(x: number, y: number): { cx: number; cy: number } {
    const r = this.#root.getBoundingClientRect()
    return { cx: r.left + x, cy: r.top + y }
  }

  #boxAt(x: number, y: number): number {
    const { cx, cy } = this.#client(x, y)
    const box = document.elementFromPoint(cx, cy)?.closest<HTMLElement>('.tidy__box')
    return box ? this.#boxes.indexOf(box as HTMLButtonElement) : -1
  }

  #dragStart(x: number, y: number): void {
    const { cx, cy } = this.#client(x, y)
    const el = document.elementFromPoint(cx, cy)?.closest<HTMLElement>('.tidy__thing')
    if (!el || !this.#floor.contains(el) || this.#round.between > 0) return
    this.#drag = { id: Number(el.dataset['thing']), el, x0: x, y0: y, moved: false }
  }

  #dragMove(x: number, y: number): void {
    const d = this.#drag
    if (!d) return
    const dx = x - d.x0
    const dy = y - d.y0
    if (!d.moved && Math.hypot(dx, dy) < 8) return
    if (!d.moved) {
      d.moved = true
      this.#pick(d.id)
      d.el.classList.add('is-dragging')
    }
    d.el.style.translate = `${dx.toFixed(0)}px ${dy.toFixed(0)}px`
    const over = this.#boxAt(x, y)
    this.#boxes.forEach((b, i) => b.classList.toggle('is-over', i === over))
  }

  #dragEnd(x: number, y: number, forced: boolean): void {
    const d = this.#drag
    this.#drag = null
    if (!d) return
    d.el.classList.remove('is-dragging')
    d.el.style.translate = ''
    for (const b of this.#boxes) b.classList.remove('is-over')
    if (!d.moved) {
      // A tap: choose it (or put it down again).
      this.#pick(this.#picked === d.id ? null : d.id)
      return
    }
    if (forced) return
    const box = this.#boxAt(x, y)
    if (box >= 0) this.#sort(d.id, box)
  }

  #toBox(box: number): void {
    if (box >= this.#boxes.length) return
    if (this.#picked === null) {
      setText(this.#toast, L('먼저 바닥의 물건을 골라요! (← → 또는 누르기)', 'Choose a thing on the floor first! (← → or tap)'))
      flash(this.#floor, 'is-hint')
      return
    }
    this.#sort(this.#picked, box)
  }

  // ── Rules → screen ───────────────────────────────────────────────────────

  #sort(id: number, box: number): void {
    const ev = this.#round.sort(id, box)
    if (ev.kind === 'none') return
    const boxEl = this.#boxes[box]
    if (ev.kind === 'wrong') {
      this.#host.sfx('game_fail', 0.16)
      this.#host.penalty(WRONG_PENALTY * 1000)
      flash(this.#things.get(id), 'is-wrong')
      flash(boxEl, 'is-no')
      this.#momo.src = MOMO_OOPS
      setText(this.#toast, L(`앗! ${thingName(ev.thing.kind)}는 ${boxName(ev.thing.kind)}에 넣어요 (-${WRONG_PENALTY}초, 콤보 끝)`, `Oops! A ${thingName(ev.thing.kind)} goes in the ${boxName(ev.thing.kind)} (-${WRONG_PENALTY}s, combo over)`))
      this.#status()
      return
    }
    // Right.
    const el = this.#things.get(id)
    el?.remove()
    this.#things.delete(id)
    if (this.#picked === id) this.#pick(null)
    this.#host.sfx(SOUND[ev.thing.kind], 0.3)
    flash(boxEl, 'is-yes')
    if (boxEl) floatText(boxEl, `+${ev.points}`, ev.mult >= 2 ? 'is-gold' : '')
    this.#momo.src = MOMO_WORK
    setText(this.#toast, ev.combo >= 5 && ev.combo % 5 === 0
      ? L(`${ev.combo} 콤보! 점수 ×${ev.mult}${ev.mult >= 4 ? ' FEVER!' : ''}`, `${ev.combo} combo! Points ×${ev.mult}${ev.mult >= 4 ? ' FEVER!' : ''}`)
      : L(`딱 맞아요! +${ev.points}`, `Spot on! +${ev.points}`))
    if (ev.cleared) this.#party(ev.bonus)
    this.#status()
    this.#labelBoxes()
    this.#host.hud(this.#round.score, this.#secondsLeft)
  }

  /** A clear floor: MOMO dances, the bonus, and REVEN (if she was here) goes. */
  #party(bonus: number): void {
    this.#host.sfx('momo_jump', 0.32)
    this.#host.sfx('game_clear', 0.22)
    this.#hideReven()
    const party = this.#wrap.querySelector<HTMLElement>('.tidy__party')!
    party.hidden = false
    party.innerHTML = `<img src="${MOMO_DANCE[0]}" alt="" width="160" height="160"><p>${L('반짝반짝 정리 완료!', 'All tidy!')} <b>+${bonus}</b></p>`
    this.#danceT = 0
    this.#momo.src = MOMO_DANCE[2]!
    setText(this.#toast, L(`${this.#round.wave}번째 더미 정리 완료! 보너스 +${bonus} · 다음 더미가 와요`, `Pile ${this.#round.wave} done! Bonus +${bonus} · here comes the next`))
    this.#root.dataset['party'] = 'on'
  }

  #shoo(): void {
    if (!this.#round.shoo()) return
    this.#host.sfx('cat_purr', 0.3)
    floatText(this.#floor, L('쉿! 레븐 퇴장 +30', 'Shoo! +30'), 'is-gold', 900)
    setText(this.#toast, L('레븐을 쫓았어요! “흥, 다음엔 꼭 건드릴 거다냥~”', 'Reven shooed! “Hmph, next time, nya~”'))
    this.#hideReven()
    this.#host.hud(this.#round.score, this.#secondsLeft)
  }

  #showReven(): void {
    this.#reven.hidden = false
    this.#walkT = 0
    flash(this.#reven, 'is-in')
    this.#host.sfx('cat_meow', 0.32)
    // The keys only where there is a keyboard to press them on (the runner asks the same way).
    const keys = matchMedia('(hover: none), (pointer: coarse)').matches ? '' : L(' (0 또는 R)', ' (0 or R)')
    setText(this.#toast, L('앗, 레븐이 왔어요! 정리한 물건을 건드리기 전에 눌러서 쫓아요!', 'Reven is here! Tap her away before she knocks something over!') + keys)
    this.#root.dataset['reven'] = 'here'
  }

  #hideReven(): void {
    this.#reven.hidden = true
    this.#root.dataset['reven'] = 'away'
  }

  start(): void {
    this.#running = true
    this.#momo.src = MOMO_WORK
  }

  pause(): void {
    this.#running = false
    this.#dragEnd(0, 0, true)
  }

  resume(): void { this.#running = true }

  destroy(): void {
    this.#running = false
    this.#wrap.remove()
  }

  step(dt: number, secondsLeft: number): void {
    if (!this.#running || this.#ended) return
    this.#secondsLeft = secondsLeft
    const s = Math.min(dt, 100) / 1000
    const r = this.#round
    const wasBetween = r.between > 0
    const out = r.step(s)
    if (wasBetween) {
      // MOMO's dance: a frame every 0.12 s, as long as the pause between piles.
      this.#danceT += s
      const img = this.#wrap.querySelector<HTMLImageElement>('.tidy__party img')
      const f = MOMO_DANCE[Math.floor(this.#danceT / 0.12) % MOMO_DANCE.length]!
      if (img && !img.src.endsWith(f)) img.src = f
    }
    if (out.dealt) {
      this.#wrap.querySelector<HTMLElement>('.tidy__party')!.hidden = true
      this.#root.dataset['party'] = ''
      this.#deal()
      setText(this.#toast, r.wave === REVEN_FROM
        ? L(`${r.wave}번째 더미! 상자가 늘었어요. 이제 레븐이 놀러 올지도…`, `Pile ${r.wave}! More boxes. Reven may drop by now…`)
        : L(`${r.wave}번째 더미! 물건이 더 많아요`, `Pile ${r.wave}! Even more things`))
    }
    const rv = out.reven
    if (rv?.kind === 'arrive') this.#showReven()
    else if (rv?.kind === 'knock') {
      this.#hideReven()
      this.#host.sfx('cat_meow', 0.4)
      this.#addThing(rv.thing, true)
      flash(this.#boxes[rv.from], 'is-no')
      this.#momo.src = MOMO_OOPS
      setText(this.#toast, L(`냥! 레븐이 ${boxName(rv.thing.kind)}에서 ${thingName(rv.thing.kind)}를 떨어뜨렸어요 (콤보 끝)`, `Nya! Reven knocked a ${thingName(rv.thing.kind)} out of the ${boxName(rv.thing.kind)} (combo over)`))
      this.#status()
      this.#labelBoxes()
    } else if (rv?.kind === 'nudge') {
      this.#hideReven()
      const el = this.#things.get(rv.thing.id)
      if (el) {
        this.#place(el, rv.thing)
        flash(el, 'is-back')
      }
      setText(this.#toast, L('냥~ 레븐이 바닥의 물건을 굴려 놓았어요', 'Nya~ Reven batted a thing across the floor'))
    } else if (rv?.kind === 'leave') this.#hideReven()
    if (!this.#reven.hidden) {
      // Her walk, a frame every 0.1 s, then a look at the boxes.
      this.#walkT += s
      const f = this.#walkT < 0.8 ? REVEN_WALK[Math.floor(this.#walkT / 0.1) % REVEN_WALK.length]! : REVEN_LOOK
      if (!this.#revenImg.src.endsWith(f)) this.#revenImg.src = f
    }
    this.#host.hud(r.score, secondsLeft)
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
      detail: L(
        `정리한 물건 ${r.sorted}개 · 끝낸 더미 ${r.waves}개 · 최고 ${r.bestCombo}콤보 · 레븐 쫓기 ${r.shooed}번`,
        `${r.sorted} things put away · ${r.waves} piles done · best combo ${r.bestCombo} · Reven shooed ${r.shooed}×`,
      ),
      stars: starsFor(r.score),
      success: true,
    })
  }
}
