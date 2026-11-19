/**
 * Feature flags.
 *
 * The site is built in 38 steps against a live domain, so half-finished work
 * has to be able to sit on main without being visible. A flag defaults to the
 * safe answer and can be flipped per-visit with ?flag=on for QA.
 */

export interface Flags {
  /** Korean alley entrance. Now the homepage. */
  alley: boolean
  /** DOKKA CREW workshop interior (STEP 3). */
  garage: boolean
  /** Character engine (STEP 5). */
  characters: boolean
  /** Dokka fire (STEP 10). */
  dokkaFire: boolean
  /** Mini games (STEP 20+). */
  miniGames: boolean
  /**
   * The rebuilt crew: sprites rendered from the new GLB masters.
   *
   * On by default. The first crew's frames are still on disk and still
   * wired, so `?newCrew=off` puts them back without a deploy.
   */
  newCrew: boolean
  /**
   * The 2.0 crew: six mochi from the user's character sheets. On by
   * default; `?mochiCrew=off` brings back the dokkaebi (`newCrew` then picks
   * which of them).
   */
  mochiCrew: boolean
  /**
   * EUNGARAGE 2.0 minihompy layout around the garage — PREVIEW, off by
   * default: `?minihompy=on` (src/ui/minihompy.ts). Not shown to visitors
   * until the design is approved.
   */
  minihompy: boolean
  /**
   * EUNGARAGE 2.0 entrance (the approved cream building, pink shutter,
   * REVEN at the door) and the 2.0 logo — PREVIEW, off by default:
   * `?entrance2=on`. `?v2=on` turns on every 2.0 preview at once.
   */
  entrance2: boolean
  /** Verbose system logging. */
  debug: boolean
}

const DEFAULTS: Flags = {
  alley: true,
  garage: false,
  characters: false,
  dokkaFire: false,
  miniGames: false,
  newCrew: true,
  mochiCrew: true,
  minihompy: false,
  entrance2: false,
  debug: false,
}

const TRUTHY = new Set(['1', 'true', 'on', 'yes'])
const FALSY = new Set(['0', 'false', 'off', 'no'])

/** Read overrides from a query string, e.g. ?garage=on&debug=on */
export function resolveFlags(search = '', defaults: Flags = DEFAULTS): Flags {
  const out: Flags = { ...defaults }
  let params: URLSearchParams
  try {
    params = new URLSearchParams(search)
  } catch {
    return out
  }
  for (const key of Object.keys(out) as (keyof Flags)[]) {
    const raw = params.get(key)
    if (raw === null) continue
    const v = raw.toLowerCase()
    if (TRUTHY.has(v) || v === '') out[key] = true
    else if (FALSY.has(v)) out[key] = false
  }
  // One switch for every 2.0 preview.
  const all = params.get('v2')?.toLowerCase()
  if (all !== undefined && (TRUTHY.has(all) || all === '')) {
    out.minihompy = true
    out.entrance2 = true
  }
  return out
}

export const flags: Flags = resolveFlags(
  typeof location === 'undefined' ? '' : location.search,
)
