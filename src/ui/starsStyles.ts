/**
 * STARS: what a star can look like — the colours and sizes the starlight
 * server keeps today (`stars.color`, `stars.grade`), and the shapes it may
 * keep later. Pure data, shared by the sky, the saved picture and the
 * "응원의 별 달기" preview; nothing here talks to the server.
 */
import type { SkyStar } from '@/systems/backend'
import { L } from '@/systems/i18n'

export interface Colour {
  readonly id: SkyStar['color']
  readonly hex: string
  readonly ko: string
  readonly en: string
}

/** The server's six colours (supabase/migrations: stars.color). */
export const COLOURS: readonly Colour[] = [
  { id: 'gold', hex: '#ffe08a', ko: '금빛', en: 'Gold' },
  { id: 'pink', hex: '#ff9fcd', ko: '분홍', en: 'Pink' },
  { id: 'mint', hex: '#9ff0cf', ko: '민트', en: 'Mint' },
  { id: 'sky', hex: '#a8d4ff', ko: '하늘', en: 'Sky' },
  { id: 'lavender', hex: '#d7b7ff', ko: '라벤더', en: 'Lavender' },
  { id: 'white', hex: '#ffffff', ko: '하양', en: 'White' },
]

export const colourHex = (id: string): string => COLOURS.find((c) => c.id === id)?.hex ?? '#ffe08a'
export const colourName = (id: string): string => {
  const c = COLOURS.find((x) => x.id === id)
  return c ? L(c.ko, c.en) : id
}

/** The server's three sizes (stars.grade). */
export const GRADES: readonly { readonly id: SkyStar['grade']; readonly ko: string; readonly en: string }[] = [
  { id: 1, ko: '작은 별', en: 'Small' },
  { id: 2, ko: '보통 별', en: 'Medium' },
  { id: 3, ko: '큰 별', en: 'Large' },
]

/** A star's light radius in CSS pixels at zoom 1. */
export const gradeRadius = (g: number): number => (g >= 3 ? 7 : g === 2 ? 5.5 : 4.2)

export type ShapeId = 'round' | 'twinkle' | 'heart' | 'moon'

export interface Shape {
  readonly id: ShapeId
  readonly ko: string
  readonly en: string
  /** Kept by the server today. The others are previews of what may come. */
  readonly server: boolean
}

/** Every star in the sky today is round: the server has no shape yet. */
export const SHAPES: readonly Shape[] = [
  { id: 'round', ko: '동그란 별', en: 'Round', server: true },
  { id: 'twinkle', ko: '반짝 별', en: 'Twinkle', server: false },
  { id: 'heart', ko: '하트 별', en: 'Heart', server: false },
  { id: 'moon', ko: '초승달 별', en: 'Crescent', server: false },
]

/** A shape's outline in a 24 × 24 box, for the sticker previews. */
export const SHAPE_PATH: Readonly<Record<ShapeId, string>> = {
  round: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16Z',
  twinkle: 'M12 2c.9 5.2 2.8 7.1 8 8c-5.2.9-7.1 2.8-8 8c-.9-5.2-2.8-7.1-8-8c5.2-.9 7.1-2.8 8-8Z',
  heart: 'M12 20s-7.5-4.6-7.5-10A4.1 4.1 0 0 1 12 7.6A4.1 4.1 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z',
  moon: 'M15.5 3.5a8.5 8.5 0 1 0 5 13.6A7 7 0 0 1 15.5 3.5Z',
}

/** A small sticker of a star, as SVG markup (decorative: aria-hidden). */
export function stickerSvg(shape: ShapeId, hex: string, size = 28): string {
  return `<svg class="star-sticker" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false">` +
    `<path d="${SHAPE_PATH[shape]}" fill="${hex}" stroke="#fff" stroke-width="2.2" stroke-linejoin="round" paint-order="stroke"/></svg>`
}
