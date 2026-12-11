/**
 * What the admin page publishes, for the site's other pages (EUNGARAGE 2.0).
 *
 * Load it lazily (`await import('@/systems/content')`) from a page that wants
 * it — the main entry does not import it. Every fetcher returns `[]` or
 * `null` when no server is configured, when the call fails, or when nothing
 * is published, and never throws: the page keeps its own static record
 * (src/data/*) and only replaces it with what the server actually returned.
 *
 * Only published rows ever come back (the *_list RPCs filter on the server).
 * Everything is plain text: render it through `esc`, or a body through richHtml
 * (src/render/richText.ts), never as HTML.
 */
import { backend, photoUrl, rpc } from '@/systems/backend'
import type { MediaRef } from '@/render/richText'
import { lang } from '@/systems/i18n'

export type PostKind = 'notice' | 'update' | 'diary' | 'photo'

export interface Post {
  readonly id: number
  readonly kind: PostKind
  readonly title: string
  readonly title_en: string | null
  /** Line breaks are kept: show with `white-space: pre-line` or split on '\n'. */
  readonly body: string
  readonly body_en: string | null
  /** A site path (`/assets/...`) or an https URL, checked by the server. */
  readonly image: string | null
  readonly image_alt: string | null
  /** diary: a work id or EUNGARAGE · photo: the album · update: the work id. */
  readonly tag: string | null
  readonly link: string | null
  readonly pinned: boolean
  /** YYYY-MM-DD, the date the post is about (Asia/Seoul). */
  readonly post_date: string
  readonly published_at: string | null
  /** 12-11: a notice the home page shows first, marked. */
  readonly important?: boolean
  /** 12-11: the diary's category (src/data/diary.ts DiaryKind). */
  readonly category?: string | null
  /** 12-11: the post's pictures in the public bucket (gallery: position 0 = cover; body: inside the text). */
  readonly media?: readonly PostMedia[]
  readonly updated_at?: string
}

export interface PostMedia {
  readonly id: string
  readonly path: string
  readonly w: number
  readonly h: number
  readonly role: 'gallery' | 'body'
  readonly position: number
  readonly caption: string | null
  readonly alt: string | null
}

/** A post's public pictures by id, for richHtml (src/render/richText.ts). */
export function mediaMap(p: Post): Map<string, MediaRef> {
  return new Map((p.media ?? []).map((m) => [m.id, { url: photoUrl(m.path), w: m.w, h: m.h, alt: m.alt }]))
}

export type Mood = 'happy' | 'busy' | 'excited' | 'sleepy' | 'calm'

export interface RemoteStatus {
  readonly mood: Mood
  readonly message: string
  readonly message_en: string | null
  /** YYYY-MM-DD in Korea, the day it was written. */
  readonly day: string
  readonly created_at: string
}

export interface GameOverride {
  /** A work id from src/data/projects.ts. Empty fields mean "use the record". */
  readonly project_id: string
  readonly tagline_ko: string | null
  readonly tagline_en: string | null
  readonly status_note_ko: string | null
  readonly status_note_en: string | null
  readonly release_state: 'concept' | 'inDevelopment' | 'comingSoon' | 'testing' | 'available' | 'released' | null
  readonly link_label: string | null
  readonly link_href: string | null
  readonly updated_at: string
}

export interface CharacterLine {
  readonly id: number
  readonly character_id: string
  readonly line_ko: string
  readonly line_en: string | null
}

async function list<T>(fn: string, args: Record<string, unknown> = {}): Promise<T[]> {
  if (!backend.configured) return []
  try {
    const rows = await rpc<unknown>(fn, args)
    return Array.isArray(rows) ? (rows as T[]) : []
  } catch {
    return []
  }
}

const posts = (kind: PostKind, limit = 20): Promise<Post[]> => list<Post>('posts_list', { p_kind: kind, p_limit: limit })

export const fetchNotices = (limit?: number): Promise<Post[]> => posts('notice', limit)
export const fetchUpdates = (limit?: number): Promise<Post[]> => posts('update', limit)
export const fetchDiaryPosts = (limit?: number): Promise<Post[]> => posts('diary', limit)
export const fetchPhotos = (limit?: number): Promise<Post[]> => posts('photo', limit)

/** The studio's TODAY IS.., or null (then show src/data/status.ts). */
export async function fetchStatus(): Promise<RemoteStatus | null> {
  return (await list<RemoteStatus>('status_current'))[0] ?? null
}

export const fetchGameOverrides = (): Promise<GameOverride[]> => list<GameOverride>('game_overrides_list')
export const fetchCharacterLines = (): Promise<CharacterLine[]> => list<CharacterLine>('character_lines_list')

/** The visitor's language of a Korean/English pair; Korean when there is no English. */
export function pick(ko: string, en: string | null | undefined): string {
  return lang === 'en' && en ? en : ko
}
