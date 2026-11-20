/**
 * What the arcade's DOM games share (EUNGARAGE 2.0): the frame each one is
 * drawn in, and the one tricky bit of input — Enter on a focused button.
 *
 * The shared input (src/games/input.ts) takes Enter at the document and
 * turns it into SELECT, so a focused button never gets its own click. These
 * games want Tab-then-Enter to work like a tap, so a SELECT with no choice
 * of its own is read as "the focused thing in this game".
 */
import type { GameHost } from '@/games/types'
import type { GameInputEvent } from '@/games/input'

/** The choice an input means: its own, or the focused button's for Enter. */
export function chosen(e: GameInputEvent, root: HTMLElement): string | null {
  if (e.kind !== 'SELECT') return null
  if (e.choice) return e.choice
  if (e.key !== 'Enter') return null
  const active = document.activeElement as HTMLElement | null
  if (!active || !root.contains(active)) return null
  return active.closest<HTMLElement>('[data-choice]')?.dataset['choice'] ?? null
}

/** The game's frame: the crew member and their line on top, the field under. */
export function frameGame(host: GameHost, name: string, html: string): HTMLElement {
  const root = host.root
  root.classList.add('v2g', `v2g--${name}`)
  root.classList.toggle('is-reduced', host.reduced)
  root.classList.toggle('is-touch', host.touch)
  const wrap = document.createElement('div')
  wrap.className = 'v2g__wrap'
  wrap.innerHTML = html
  root.append(wrap)
  return wrap
}

/** A little "+20" that floats up from a point inside `parent`, then goes. */
export function floatText(parent: HTMLElement, text: string, cls = '', ms = 800): void {
  const p = document.createElement('span')
  p.className = `v2g__float ${cls}`.trim()
  p.textContent = text
  p.setAttribute('aria-hidden', 'true')
  parent.append(p)
  setTimeout(() => p.remove(), ms)
}

/** Fetch pictures ahead, so the first one shown is not a blank. */
export function warm(srcs: readonly string[]): void {
  for (const src of srcs) {
    const img = new Image()
    img.decoding = 'async'
    img.src = src
  }
}

/** Restart a one-shot CSS class (a flash, a shake) on an element. */
export function flash(el: Element | null | undefined, cls: string): void {
  if (!el) return
  el.classList.remove(cls)
  void (el as HTMLElement).offsetWidth
  el.classList.add(cls)
}
