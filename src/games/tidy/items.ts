/**
 * 모모의 차고 정리 대작전 — the things on the floor and their boxes, drawn in SVG like the arcade's
 * other little pictures (src/games/v2/icons.ts): nothing generated, the site's own pastels.
 */
import { L } from '@/systems/i18n'
import type { Kind } from '@/games/tidy/round'

/** A thing's colour: pink, sky, mint, butter (the minihompy's pastels). */
const TINT: readonly (readonly [string, string])[] = [
  ['#ff8fbd', '#d6669a'],
  ['#7fb2ec', '#4a7fbd'],
  ['#5fc99a', '#2f8d64'],
  ['#f5c242', '#c08f12'],
]
const INK = '#4b3a3f'

const tool = (c: string, d: string): string => `<svg viewBox="0 0 48 48" aria-hidden="true">
  <rect x="21" y="5" width="8" height="30" rx="3" transform="rotate(35 25 20)" fill="${c}" stroke="${d}" stroke-width="2"/>
  <path d="M10 41l4-9 5 4z" fill="#ffe7c2" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
  <circle cx="35" cy="9" r="3.4" fill="#fffdf8" stroke="${d}" stroke-width="1.8"/>
  <rect x="27" y="27" width="14" height="10" rx="3" fill="#fffdf8" stroke="${INK}" stroke-width="1.8"/>
  <path d="M30 32h8" stroke="${d}" stroke-width="2.2" stroke-linecap="round"/>
</svg>`

const sticker = (c: string, d: string): string => `<svg viewBox="0 0 48 48" aria-hidden="true">
  <rect x="5" y="5" width="38" height="38" rx="10" fill="#fffdf8" stroke="${INK}" stroke-width="1.8"/>
  <path d="M24 10l4.2 8.8 9.6 1.2-7 6.6 1.8 9.6L24 31.6l-8.6 4.6 1.8-9.6-7-6.6 9.6-1.2z" fill="${c}" stroke="${d}" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M33 43l10-10v6a4 4 0 0 1-4 4z" fill="#f3e7ee" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
  <circle cx="21" cy="21" r="1.4" fill="${INK}"/><circle cx="27" cy="21" r="1.4" fill="${INK}"/>
</svg>`

const cassette = (c: string, d: string): string => `<svg viewBox="0 0 48 48" aria-hidden="true">
  <rect x="4" y="10" width="40" height="28" rx="5" fill="${c}" stroke="${d}" stroke-width="2"/>
  <rect x="9" y="14" width="30" height="13" rx="3" fill="#fffdf8" stroke="${INK}" stroke-width="1.6"/>
  <circle cx="17" cy="20.5" r="3.6" fill="#fff" stroke="${INK}" stroke-width="1.6"/>
  <circle cx="31" cy="20.5" r="3.6" fill="#fff" stroke="${INK}" stroke-width="1.6"/>
  <path d="M14 38l3-7h14l3 7" fill="#fffdf8" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
</svg>`

const ribbon = (c: string, d: string): string => `<svg viewBox="0 0 48 48" aria-hidden="true">
  <path d="M24 22C17 12 6 11 6 19s10 10 18 3z" fill="${c}" stroke="${d}" stroke-width="2" stroke-linejoin="round"/>
  <path d="M24 22c7-10 18-11 18-3s-10 10-18 3z" fill="${c}" stroke="${d}" stroke-width="2" stroke-linejoin="round"/>
  <path d="M21 25l-7 16 6-3 3 5 3-16zM27 25l7 16-6-3-3 5-3-16z" fill="${c}" stroke="${d}" stroke-width="1.8" stroke-linejoin="round"/>
  <rect x="20" y="18" width="8" height="8" rx="3" fill="#fffdf8" stroke="${d}" stroke-width="2"/>
</svg>`

const pack = (c: string, d: string): string => `<svg viewBox="0 0 48 48" aria-hidden="true">
  <path d="M9 6h30a3 3 0 0 1 3 3v30a3 3 0 0 1-3 3H15l-6-6z" fill="${c}" stroke="${d}" stroke-width="2" stroke-linejoin="round"/>
  <rect x="14" y="11" width="22" height="16" rx="3" fill="#fffdf8" stroke="${INK}" stroke-width="1.6"/>
  <path d="M19 19h6m-3-3v6" stroke="${d}" stroke-width="2.4" stroke-linecap="round"/>
  <circle cx="30" cy="17" r="1.8" fill="${d}"/><circle cx="32" cy="21.5" r="1.8" fill="${d}"/>
  <path d="M17 35h3m3 0h3m3 0h3" stroke="#fffdf8" stroke-width="2.4" stroke-linecap="round"/>
</svg>`

const DRAW: Readonly<Record<Kind, (c: string, d: string) => string>> = { tool, sticker, cassette, ribbon, pack }

/** A thing's picture, in its colour. */
export function thingSvg(kind: Kind, tint: number): string {
  const [c, d] = TINT[tint % TINT.length]!
  return DRAW[kind](c, d)
}

/** A box's picture: its kind, in the box's own soft colour. */
export function boxSvg(kind: Kind): string {
  return DRAW[kind]('#fffdf8', '#b79aa8')
}

/** A thing's name, for a screen reader and the toasts. */
export function thingName(kind: Kind): string {
  return {
    tool: L('게임 제작 도구', 'game-making tool'),
    sticker: L('별 스티커', 'star sticker'),
    cassette: L('카세트', 'cassette'),
    ribbon: L('리본', 'ribbon'),
    pack: L('게임팩', 'game pack'),
  }[kind]
}

/** A box's name. */
export function boxName(kind: Kind): string {
  return {
    tool: L('도구함', 'Toolbox'),
    sticker: L('스티커북', 'Sticker book'),
    cassette: L('카세트 선반', 'Cassette shelf'),
    ribbon: L('리본 바구니', 'Ribbon basket'),
    pack: L('게임팩 서랍', 'Game-pack drawer'),
  }[kind]
}

/** A colour's name, so two things of a kind read apart. */
export function tintName(tint: number): string {
  return [L('분홍', 'pink'), L('하늘색', 'blue'), L('민트', 'mint'), L('노랑', 'yellow')][tint % 4]!
}
