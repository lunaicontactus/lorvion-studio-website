/**
 * The sticker book and the visit stamps (EUNGARAGE 2.0, PART 17).
 *
 * Small things to collect while looking around: talk to a crew member, touch
 * a thing in the room, finish a mini game. Kept in this browser only (no
 * account, nothing sent anywhere). No streaks, no "you missed a day": a stamp
 * is simply the days you came by.
 *
 * Storage is versioned and defensive: a damaged save is moved aside
 * (`…:broken`) and the book starts again rather than throwing on every page.
 */
import { L } from '@/systems/i18n'

export type StickerId =
  | 'momo-pin' | 'nunu-goggles' | 'ruki-note' | 'poko-ribbon' | 'yomi-cassette' | 'reven-paw'
  | 'shutter' | 'moon' | 'pink-ribbon'

export interface StickerDef {
  readonly id: StickerId
  readonly glyph: string
  /** Sticker colour (the die-cut circle). */
  readonly tint: string
  readonly name: () => string
  readonly how: () => string
}

export const STICKER_BOOK: readonly StickerDef[] = [
  { id: 'momo-pin', glyph: '⭐', tint: '#ffd6e4', name: () => L('모모 별 머리핀', "Momo's star hairpin"), how: () => L('차고에서 모모와 이야기해요.', 'Talk to Momo in the garage.') },
  { id: 'nunu-goggles', glyph: '🥽', tint: '#fff1b8', name: () => L('누누 고글', "Nunu's goggles"), how: () => L('차고에서 누누와 이야기해요.', 'Talk to Nunu in the garage.') },
  { id: 'ruki-note', glyph: '📒', tint: '#cdf2e3', name: () => L('루키 별 노트', "Ruki's star notebook"), how: () => L('차고에서 루키와 이야기해요.', 'Talk to Ruki in the garage.') },
  { id: 'poko-ribbon', glyph: '🎀', tint: '#e7ddff', name: () => L('포코 리본', "Poko's ribbon"), how: () => L('차고에서 포코와 이야기해요.', 'Talk to Poko in the garage.') },
  { id: 'yomi-cassette', glyph: '📼', tint: '#d8ecff', name: () => L('요미 카세트', "Yomi's cassette"), how: () => L('차고에서 요미와 이야기하거나 라디오를 들어요.', 'Talk to Yomi or play the radio.') },
  { id: 'reven-paw', glyph: '🐾', tint: '#fff8ee', name: () => L('임레븐 발바닥', "Reven's paw"), how: () => L('임레븐을 쓰다듬어요.', 'Pet Reven.') },
  { id: 'shutter', glyph: '🏠', tint: '#ffc2d6', name: () => L('은가라지 셔터', 'The garage shutter'), how: () => L('셔터를 열고 차고에 들어와요.', 'Open the shutter and come in.') },
  { id: 'moon', glyph: '🌙', tint: '#e7ddff', name: () => L('작은 달', 'A little moon'), how: () => L('망원경으로 별빛 서버를 열어요.', 'Open the starlight server.') },
  { id: 'pink-ribbon', glyph: '🎀', tint: '#ffd6e4', name: () => L('분홍 리본', 'Pink ribbon'), how: () => L('미니게임을 한 판 끝까지 해요.', 'Finish a round of any mini game.') },
]

const KEY = 'eungarage:stickerbook'
interface Book { v: 1; stickers: Partial<Record<StickerId, string>>; stamps: string[] }
const empty = (): Book => ({ v: 1, stickers: {}, stamps: [] })

/** Today in Seoul, YYYY-MM-DD. */
export function seoulDay(now = new Date()): string {
  return new Date(now.getTime() + 9 * 3_600_000).toISOString().slice(0, 10)
}

function read(): Book {
  let raw: string | null = null
  try { raw = localStorage.getItem(KEY) } catch { return empty() }
  if (!raw) return empty()
  try {
    const b = JSON.parse(raw) as Partial<Book>
    if (b.v !== 1 || typeof b.stickers !== 'object' || !Array.isArray(b.stamps)) throw new Error('shape')
    const ids = new Set(STICKER_BOOK.map((s) => s.id))
    const stickers: Book['stickers'] = {}
    for (const [k, v] of Object.entries(b.stickers ?? {})) if (ids.has(k as StickerId) && typeof v === 'string') stickers[k as StickerId] = v
    const stamps = [...new Set(b.stamps.filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort()
    return { v: 1, stickers, stamps }
  } catch {
    // Damaged: keep it aside for a human, start a fresh book.
    try { localStorage.setItem(`${KEY}:broken`, raw); localStorage.removeItem(KEY) } catch { /* nothing to do */ }
    return empty()
  }
}
function write(b: Book): void {
  try { localStorage.setItem(KEY, JSON.stringify(b)) } catch { /* private mode: this page only */ }
}

export const stickers = {
  /** Owned sticker ids → the day each was found. */
  owned(): Partial<Record<StickerId, string>> { return read().stickers },
  has(id: StickerId): boolean { return Boolean(read().stickers[id]) },
  /** Give a sticker. Returns true the first time, and tells the page. */
  award(id: StickerId): boolean {
    const b = read()
    if (b.stickers[id]) return false
    b.stickers[id] = seoulDay()
    write(b)
    try { window.dispatchEvent(new CustomEvent('eungarage:sticker', { detail: { id } })) } catch { /* no window */ }
    return true
  },
  /** Stamp today (once a day). Returns true when it is a new stamp. */
  stampToday(now = new Date()): boolean {
    const b = read()
    const d = seoulDay(now)
    if (b.stamps.includes(d)) return false
    b.stamps.push(d)
    b.stamps.sort()
    write(b)
    return true
  },
  stamps(): readonly string[] { return read().stamps },
  /** Clear the book and the stamps (SETTINGS). */
  reset(): void {
    try { localStorage.removeItem(KEY) } catch { /* nothing */ }
  },
}

/**
 * A small "new sticker" note at the bottom of the screen. Polite live
 * region, gone after a few seconds, never in the way of a click.
 */
export function mountStickerToasts(onToast?: () => void): () => void {
  const host = document.createElement('div')
  host.className = 'v2-toasts'
  host.setAttribute('role', 'status')
  host.setAttribute('aria-live', 'polite')
  document.body.append(host)
  const on = (e: Event): void => {
    const id = (e as CustomEvent<{ id: StickerId }>).detail?.id
    const def = STICKER_BOOK.find((s) => s.id === id)
    if (!def) return
    const t = document.createElement('p')
    t.className = 'v2-toast'
    t.innerHTML = `<span class="v2-toast__s" style="--tint:${def.tint}" aria-hidden="true">${def.glyph}</span><span><b>${L('스티커를 얻었어요!', 'New sticker!')}</b> ${def.name()}</span>`
    host.append(t)
    onToast?.()
    setTimeout(() => t.classList.add('is-out'), 3200)
    setTimeout(() => t.remove(), 3700)
  }
  window.addEventListener('eungarage:sticker', on)
  return () => { window.removeEventListener('eungarage:sticker', on); host.remove() }
}
