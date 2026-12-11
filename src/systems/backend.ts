/**
 * The site's server, when there is one (EUNGARAGE 2.0, PART 24).
 *
 * A Supabase project of its own (user decision 2026-11-19), reached only
 * through the RPC functions in supabase/migrations — the browser cannot read
 * or write a table. The address and the public `anon` key come from the build
 * (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY); the anon key is meant to be
 * public, and nothing secret is ever in the bundle.
 *
 * With no server configured, `configured` is false and every feature that
 * needs it says so plainly (disabled, "준비 중") — no stand-in numbers, no
 * pretend saves.
 */
import { L } from '@/systems/i18n'

const URL_ = (import.meta.env['VITE_SUPABASE_URL'] as string | undefined)?.replace(/\/$/, '') ?? ''
const KEY = (import.meta.env['VITE_SUPABASE_ANON_KEY'] as string | undefined) ?? ''
/**
 * The local stand-in (supabase/local/server.mjs) behind the dev server's
 * /__supabase proxy — counts ONLY in `vite --mode v2` dev; any build folds
 * this to false and still needs an https project.
 */
const LOCAL = import.meta.env.DEV && import.meta.env.MODE === 'v2' && URL_ === '/__supabase'

export const backend = {
  get configured(): boolean {
    return (URL_.startsWith('https://') || LOCAL) && KEY.length > 20
  },
  /** True when "the server" is the local stand-in, for a dev-only hint. */
  local: LOCAL,
}

/** Supabase Storage on the same project (12-11 admin uploads): the base and the public key. */
export const storageApi = { base: `${URL_}/storage/v1`, key: KEY }
/** A picture in the public bucket, by its stored path (yyyy/mm/<uuid>.<ext>). */
export function photoUrl(path: string): string {
  return `${URL_}/storage/v1/object/public/eg-photos/${path.split('/').map(encodeURIComponent).join('/')}`
}

export class BackendError extends Error {
  readonly code: string
  readonly status: number
  constructor(message: string, code: string, status: number) {
    super(message)
    this.code = code
    this.status = status
  }
}

/** What the visitor should read when a call fails, by Postgres error code. */
export function friendly(e: unknown): string {
  if (!(e instanceof BackendError) || e.code === 'offline') return L('서버에 닿지 않았어요. 잠시 뒤에 다시 해 주세요.', 'Could not reach the server. Please try again in a moment.')
  switch (e.code) {
    case '53400': return L('조금 쉬었다가 다시 해 주세요. (짧은 시간에 너무 많이 보냈어요)', 'Please take a short break and try again. (Too many in a short time.)')
    case '23505': return e.message.includes('close') ? L('다른 별과 너무 가까워요.', 'Too close to another star.') : L('이미 남긴 글이에요.', 'This was already sent.')
    case '22023':
      if (e.message.includes('link')) return L('링크는 남길 수 없어요.', 'Links are not allowed.')
      if (e.message.includes('contact')) return L('메일 주소나 전화번호는 남길 수 없어요.', 'E-mail addresses and phone numbers are not allowed.')
      if (e.message.includes('spam')) return L('광고처럼 보여서 받을 수 없어요.', 'This looks like spam, so it was not sent.')
      return L('입력한 내용을 다시 확인해 주세요.', 'Please check what you entered.')
    case '23514': return L('입력한 내용을 다시 확인해 주세요.', 'Please check what you entered.')
    case 'P0002': return L('찾을 수 없어요.', 'Not found.')
    case '42501': return L('권한이 없어요.', 'Not allowed.')
    case 'PGRST301': return L('로그인이 끝났어요. 다시 로그인해 주세요.', 'Your sign-in has ended. Please sign in again.')
    case '0A000': return L('아직 열리지 않은 기능이에요.', 'This is not open yet.')
    default: return L('문제가 생겼어요. 잠시 뒤에 다시 해 주세요.', 'Something went wrong. Please try again in a moment.')
  }
}

/** Call an RPC. `token` is a signed-in admin's access token; otherwise anon. */
export async function rpc<T>(name: string, args: Record<string, unknown> = {}, token?: string): Promise<T> {
  if (!backend.configured) throw new BackendError('not configured', 'offline', 0)
  const res = await fetch(`${URL_}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${token ?? KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  })
  const text = await res.text()
  let body: unknown = null
  try { body = text ? JSON.parse(text) : null } catch { if (res.ok) throw new BackendError('not JSON', 'offline', res.status) }
  if (!res.ok) {
    const b = (body ?? {}) as { message?: string; code?: string }
    throw new BackendError(b.message ?? res.statusText, b.code ?? String(res.status), res.status)
  }
  return body as T
}

/**
 * Supabase Auth, for the admin page only: an e-mailed sign-in. On a Free
 * project with Supabase's own mail sender the e-mail can only carry a link
 * (templates with {{ .Token }} need a paid plan or custom SMTP, 11-26), so
 * the link comes back to /admin.html with the session in the URL fragment
 * (`sessionFromLink`); with a code template the code still works (`verify`).
 */
export const auth = {
  async sendCode(email: string): Promise<void> {
    const back = typeof location !== 'undefined' ? `?redirect_to=${encodeURIComponent(`${location.origin}/admin.html`)}` : ''
    const res = await fetch(`${URL_}/auth/v1/otp${back}`, {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, create_user: false }),
    })
    if (!res.ok) throw new BackendError('could not send the code', String(res.status), res.status)
  },
  /**
   * A sign-in link brought the visitor back: `#access_token=…&type=magiclink`
   * (or `#error=…`). Returns the token, or an error message, and takes the
   * fragment out of the address bar so the token is not left in history.
   */
  sessionFromLink(hash: string = typeof location !== 'undefined' ? location.hash : ''): { token?: string; error?: string } | null {
    if (!hash || hash.length < 2) return null
    const p = new URLSearchParams(hash.slice(1))
    const token = p.get('access_token')
    const error = p.get('error_description') ?? p.get('error')
    if (!token && !error) return null
    if (typeof history !== 'undefined' && typeof location !== 'undefined') history.replaceState(null, '', location.pathname + location.search)
    return token ? { token } : { error: error ?? 'sign-in failed' }
  },
  /** 12-11: the same link's refresh token (read before sessionFromLink clears the address). */
  refreshFromLink(hash: string = typeof location !== 'undefined' ? location.hash : ''): string | null {
    if (!hash || hash.length < 2) return null
    const p = new URLSearchParams(hash.slice(1))
    return p.get('access_token') ? p.get('refresh_token') : null
  },
  /**
   * 12-11: a new access token from the sign-in's refresh token, so an hour-long
   * session ending in the middle of writing does not throw the writing away.
   * null when there is none or it no longer works (then: sign in again).
   */
  async refresh(refreshToken: string): Promise<{ token: string; refresh: string } | null> {
    try {
      const res = await fetch(`${URL_}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: { apikey: KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      })
      const b = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string }
      return res.ok && b.access_token && b.refresh_token ? { token: b.access_token, refresh: b.refresh_token } : null
    } catch {
      return null
    }
  },
  async signOut(token: string): Promise<void> {
    await fetch(`${URL_}/auth/v1/logout`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token}` } }).catch(() => undefined)
  },
  async verify(email: string, token: string): Promise<string> {
    const res = await fetch(`${URL_}/auth/v1/verify`, {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'email', email, token }),
    })
    const b = (await res.json().catch(() => ({}))) as { access_token?: string }
    if (!res.ok || !b.access_token) throw new BackendError('wrong or expired code', String(res.status), res.status)
    return b.access_token
  },
}

/**
 * This browser's random id, for "one visit a day" and the guestbook's
 * limits. Not a person: 24 random characters, kept in local storage; the
 * server only ever stores it hashed with a secret salt.
 */
export function clientId(): string {
  const KEY_ = 'eungarage:client'
  try {
    const have = localStorage.getItem(KEY_)
    if (have && /^[a-z0-9]{24}$/.test(have)) return have
    const id = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('')
    localStorage.setItem(KEY_, id)
    return id
  } catch {
    // No storage: a fresh id per page. Counted more than once, never wrong about a person.
    return Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('')
  }
}

export interface GuestbookEntry {
  readonly id: number
  readonly nickname: string
  readonly message: string
  readonly sticker: Sticker
  readonly reply: string | null
  readonly reply_at: string | null
  readonly created_at: string
}

export type Sticker = 'heart' | 'star' | 'moon' | 'ribbon' | 'flower' | 'paw'
export const STICKERS: readonly { readonly id: Sticker; readonly label: string; readonly glyph: string }[] = [
  { id: 'heart', label: '하트', glyph: '♥' },
  { id: 'star', label: '별', glyph: '★' },
  { id: 'moon', label: '달', glyph: '☾' },
  { id: 'ribbon', label: '리본', glyph: '🎀' },
  { id: 'flower', label: '꽃', glyph: '✿' },
  { id: 'paw', label: '고양이 발바닥', glyph: '🐾' },
]

export interface SkyStar {
  readonly code: string
  readonly kind: 'supporter' | 'event'
  readonly name: string
  readonly message: string | null
  readonly color: 'gold' | 'pink' | 'mint' | 'sky' | 'lavender' | 'white'
  /** Added by the 20261120 migration; older rows are 'star'. */
  readonly shape?: 'star' | 'heart' | 'moon' | 'ribbon' | 'sparkle' | 'flower'
  readonly grade: 1 | 2 | 3
  readonly x: number
  readonly y: number
  readonly created_at: string
}
