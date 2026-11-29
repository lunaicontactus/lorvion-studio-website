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

/**
 * The EUNGARAGE 2.0 development server (`npm run dev:v2`, `vite --mode v2`,
 * `.env.v2`) shows every 2.0 preview by default, at the plain address — no
 * query to remember. A production build (`npm run build`, default mode)
 * never sets this, so the live site is unchanged until 2.0 is approved.
 */
const V2_DEFAULT = (import.meta.env?.['VITE_EUNGARAGE_V2'] as string | undefined) === 'on'

const DEFAULTS: Flags = {
  alley: true,
  garage: false,
  characters: false,
  dokkaFire: false,
  miniGames: false,
  newCrew: true,
  mochiCrew: true,
  minihompy: V2_DEFAULT,
  entrance2: V2_DEFAULT,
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
  // The previews follow the visitor from page to page for the rest of the tab
  // (links carry no query), until ?v2=off. Nothing else is remembered.
  try {
    const KEY = 'eungarage:preview'
    if (all !== undefined && FALSY.has(all)) {
      sessionStorage.removeItem(KEY)
      out.minihompy = false
      out.entrance2 = false
    } else if (out.minihompy || out.entrance2) {
      sessionStorage.setItem(KEY, [out.minihompy && 'minihompy', out.entrance2 && 'entrance2'].filter(Boolean).join(','))
    } else {
      const kept = sessionStorage.getItem(KEY)?.split(',') ?? []
      if (kept.includes('minihompy') && params.get('minihompy') === null) out.minihompy = true
      if (kept.includes('entrance2') && params.get('entrance2') === null) out.entrance2 = true
    }
  } catch { /* no storage: the query alone */ }
  return out
}

export const flags: Flags = resolveFlags(
  typeof location === 'undefined' ? '' : location.search,
)
