/**
 * The crew's own pictures, by name (EUNGARAGE 2.0). The arcade draws with
 * the art that is already on the site — the mochi crew's portraits and their
 * animation frames, the garage's props — and generates nothing.
 */
export const CREW = ['momo', 'nunu', 'ruki', 'poko', 'yomi', 'reven'] as const
export type CrewId = (typeof CREW)[number]

export type Act = 'idle' | 'look' | 'sit' | 'walk' | 'wave' | 'work'
export type Dir = 'front' | 'back' | 'left' | 'right'

const BASE = '/assets/images/crew-mochi'

export const portrait = (id: string): string => `${BASE}/${id}/${id}_portrait.webp`

/** One frame of a crew member's animation: `frame('momo', 'wave', 'front', 3)`. */
export const frame = (id: string, act: Act, dir: Dir, n = 1): string =>
  `${BASE}/${id}/${act}/${dir}/${id}_${act}_${dir}_${String(n).padStart(2, '0')}.webp`

/** The garage's props, as the room has them. */
export const prop = (name: string): string => `/assets/images/garage/${name}.webp`
