/**
 * The visitor's two volume knobs (EUNGARAGE 2.0, 11-26): background music and
 * sound effects, each 0–1 (0 = off), kept in this browser. The master switch
 * (src/systems/sound.ts) still decides whether anything plays at all — these
 * only set how loud each group is once it does, so turning the music off
 * leaves the effects, and the other way round.
 *
 * Groups (src/systems/mixer.ts buses): music = the songs and the radio, plus
 * the air of a place (ambience); effects = the room's and the games' sounds
 * and the machines' small UI clicks.
 *
 * A separate key from the save so the save's schema stays as it is; storage
 * that throws (private mode) just means the defaults, every visit.
 */
export interface Levels {
  readonly music: number
  readonly sfx: number
}

const KEY = 'eungarage:levels'
export const DEFAULT_LEVELS: Levels = { music: 1, sfx: 1 }

const clamp = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d)

export function readLevels(store: Pick<Storage, 'getItem'> | null = safe()): Levels {
  try {
    const raw = store?.getItem(KEY)
    if (!raw) return DEFAULT_LEVELS
    const o = JSON.parse(raw) as Record<string, unknown>
    return { music: clamp(o['music'], 1), sfx: clamp(o['sfx'], 1) }
  } catch {
    return DEFAULT_LEVELS
  }
}

export function writeLevels(l: Levels, store: Pick<Storage, 'setItem'> | null = safe()): void {
  try {
    store?.setItem(KEY, JSON.stringify({ music: clamp(l.music, 1), sfx: clamp(l.sfx, 1) }))
  } catch {
    /* private mode: this visit only */
  }
}

function safe(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}
