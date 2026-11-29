/**
 * STARS: the rules for what comes from the server and what the visitor
 * types, as plain functions (no DOM, no network).
 *
 * Star codes are issued by the server (`star_code`): `STAR-` and six of
 * ABCDEFGHJKLMNPQRSTUVWXYZ23456789 — no I, O, 0 or 1, so a code read aloud
 * or copied by hand is not mistaken. A visitor may type one in lower case,
 * with spaces, without the dash or without `STAR-` at all.
 */
import type { SkyStar } from '@/systems/backend'

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const CODE_RE = /^STAR-[A-HJ-NP-Z2-9]{6}$/
/** The longest name the server keeps (and the longest query it answers). */
export const NAME_MAX = 24
export const MESSAGE_MAX = 120

const COLOURS = new Set<SkyStar['color']>(['gold', 'pink', 'mint', 'sky', 'lavender', 'white'])

/**
 * A star code from what was typed, or null if it is not one.
 * "star-abc234", "STAR ABC234", "abc234", " Star_ABC-234 " → "STAR-ABC234".
 */
export function parseStarCode(raw: string | null | undefined): string | null {
  if (!raw) return null
  let t = raw.normalize('NFKC').toUpperCase().replace(/[\s_\-–—·.]+/g, '')
  if (t.startsWith('STAR')) t = t.slice(4)
  if (t.length !== 6) return null
  for (const ch of t) if (!CODE_ALPHABET.includes(ch)) return null
  return `STAR-${t}`
}

/** A name, for comparing: the same width of character, one case, single spaces. */
export function normalizeName(s: string): string {
  return s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
}

export type Query =
  | { readonly kind: 'empty' }
  | { readonly kind: 'code'; readonly code: string }
  | { readonly kind: 'name'; readonly text: string }

/**
 * What a search box holds. The same as the server's `star_find`: LIKE's
 * wildcards are taken out (so "%" finds nothing, not everything), at most
 * 24 characters, and a code is a code.
 */
export function normalizeQuery(raw: string): Query {
  const t = raw.normalize('NFKC').replace(/[%_\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX)
  if (!t) return { kind: 'empty' }
  // Only something that looks like a code is read as one: "STAR-…" in any
  // spelling. A bare six letters is a name ("Bright") as well, and is tried
  // both ways by `searchStars`.
  if (/^star[\s_\-–—]?/i.test(t)) {
    const code = parseStarCode(t)
    if (code) return { kind: 'code', code }
  }
  return { kind: 'name', text: t }
}

/** The string to send to `star_find` for a query (a code is sent whole). */
export function queryText(q: Query): string {
  return q.kind === 'empty' ? '' : q.kind === 'code' ? q.code : q.text
}

/**
 * Search a list the way the server does: the exact code, or names that
 * begin with the query (any case). At most 20, in the list's order.
 */
export function searchStars(stars: readonly SkyStar[], raw: string, limit = 20): SkyStar[] {
  const q = normalizeQuery(raw)
  if (q.kind === 'empty') return []
  if (q.kind === 'code') return stars.filter((s) => s.code === q.code).slice(0, limit)
  const name = normalizeName(q.text)
  const code = parseStarCode(q.text)
  return stars.filter((s) => s.code === code || normalizeName(s.name).startsWith(name)).slice(0, limit)
}

/**
 * The star a link asks for: `?star=STAR-ABC234` (the share link), or the
 * first version's `#STAR-ABC234`. Null when there is none or it is not a code.
 */
export function readDeepLink(search: string, hash = ''): string | null {
  let p: string | null = null
  try {
    p = new URLSearchParams(search).get('star')
  } catch {
    p = null
  }
  if (p !== null) return parseStarCode(p)
  const h = (() => {
    try { return decodeURIComponent(hash.replace(/^#/, '')) } catch { return '' }
  })()
  return /^star/i.test(h) ? parseStarCode(h) : null
}

/** Where the visitor came from, for the opening and the way back. */
export type Arrival = 'menu' | 'telescope' | 'archive'

export function readArrival(search: string): Arrival {
  try {
    const f = new URLSearchParams(search).get('from')
    return f === 'telescope' || f === 'archive' ? f : 'menu'
  } catch {
    return 'menu'
  }
}

/** The link a star is shared by. */
export function shareUrl(origin: string, code: string): string {
  return `${origin.replace(/\/$/, '')}/stars.html?star=${encodeURIComponent(code)}`
}

/**
 * This page's address with the star in it, or without (closing the card).
 * Everything else in the query stays (?lang, ?stardemo); `from` (the
 * opening has been played) and the old `#STAR-…` go.
 */
export function withStar(href: string, code: string | null): string {
  const u = new URL(href)
  if (code) u.searchParams.set('star', code)
  else u.searchParams.delete('star')
  u.searchParams.delete('from')
  if (/^#star/i.test(u.hash)) u.hash = ''
  return `${u.pathname}${u.search}${u.hash}`
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/**
 * One row from `stars_list` / `star_find`, held to what the page can show,
 * or null. The server already checks all of this; the page does not trust
 * the wire to have.
 */
export function sanitizeStar(row: unknown): SkyStar | null {
  if (!isObj(row)) return null
  const code = typeof row['code'] === 'string' ? row['code'].toUpperCase() : ''
  if (!CODE_RE.test(code)) return null
  const name = typeof row['name'] === 'string' ? row['name'].trim().slice(0, NAME_MAX) : ''
  if (!name) return null
  const x = Number(row['x'])
  const y = Number(row['y'])
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  const msg = typeof row['message'] === 'string' ? row['message'].trim().slice(0, MESSAGE_MAX) : ''
  const colour = row['color'] as SkyStar['color']
  const g = Math.round(Number(row['grade']))
  const created = typeof row['created_at'] === 'string' && !Number.isNaN(Date.parse(row['created_at'])) ? row['created_at'] : new Date(0).toISOString()
  return {
    code,
    kind: row['kind'] === 'event' ? 'event' : 'supporter',
    name,
    message: msg || null,
    color: COLOURS.has(colour) ? colour : 'gold',
    grade: (g === 2 || g === 3 ? g : 1) as SkyStar['grade'],
    x: Math.min(1, Math.max(0, x)),
    y: Math.min(1, Math.max(0, y)),
    created_at: created,
  }
}

/** A list from the server: rows that pass, each code once. */
export function sanitizeList(rows: unknown): SkyStar[] {
  if (!Array.isArray(rows)) return []
  const seen = new Set<string>()
  const out: SkyStar[] = []
  for (const r of rows) {
    const s = sanitizeStar(r)
    if (s && !seen.has(s.code)) {
      seen.add(s.code)
      out.push(s)
    }
  }
  return out
}

const localDay = (d: Date): string => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`

/**
 * "Today's stars": the ones that came out today (the visitor's day), newest
 * first; when there are none, the most recent few, so the row is not empty
 * on a quiet day.
 */
export function starsOfDay(stars: readonly SkyStar[], now: Date, recent = 6): { today: SkyStar[]; recent: SkyStar[] } {
  const newest = [...stars].sort((a, b) => b.created_at.localeCompare(a.created_at))
  const day = localDay(now)
  const today = newest.filter((s) => localDay(new Date(s.created_at)) === day)
  return { today, recent: today.length ? [] : newest.slice(0, recent) }
}

/** The saved picture's file name. */
export function photoName(code: string | null, now: Date): string {
  const d = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
  return code ? `eungarage-${code.toLowerCase()}.png` : `eungarage-night-sky-${d}.png`
}
