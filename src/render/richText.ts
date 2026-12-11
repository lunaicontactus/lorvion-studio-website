/**
 * The admin's writing, as the site shows it (12-11). Posts stay plain text in
 * the database with three marks the editor's buttons write:
 *
 *   **굵게**                 → bold
 *   [이름](/works.html)      → a link (a site path or an https address only)
 *   ![설명](media:<id>)      → on a line of its own: a picture with its caption
 *
 * Every other character is escaped: no HTML from a post ever reaches the page,
 * so a post can never carry a script, a style or an event handler. Each other
 * line is a paragraph, as the diary has always shown bodies.
 */
import { esc } from '@/render/pages'

export interface MediaRef {
  readonly url: string
  readonly w: number
  readonly h: number
  readonly alt?: string | null
}

const PICTURE = /^!\[([^\]\n]{0,200})\]\(media:([0-9a-f-]{36})\)$/
const LINK = /\[([^\]\n]{1,120})\]\(([^)\s]{1,300})\)/g
const BOLD = /\*\*([^*\n]{1,400})\*\*/g

/** A site path (not //host) or an https address; anything else is not a link. */
export function safeHref(u: string): boolean {
  return (/^\/(?!\/)/.test(u) || /^https:\/\/[^\s"'<>]+$/i.test(u)) && !/[\s"'<>`\\]/.test(u)
}

function bold(text: string): string {
  let out = ''
  let at = 0
  for (const m of text.matchAll(BOLD)) {
    out += esc(text.slice(at, m.index)) + `<strong>${esc(m[1]!)}</strong>`
    at = m.index! + m[0].length
  }
  return out + esc(text.slice(at))
}

/** One line of text with its bold and links, escaped. */
export function inline(line: string): string {
  let out = ''
  let at = 0
  for (const m of line.matchAll(LINK)) {
    const href = m[2]!
    if (!safeHref(href)) continue
    out += bold(line.slice(at, m.index))
    const ext = href.startsWith('https://')
    out += `<a href="${esc(href)}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ''}>${bold(m[1]!)}</a>`
    at = m.index! + m[0].length
  }
  return out + bold(line.slice(at))
}

/** A post body → safe HTML. Pictures not in `media` (private, or not copied yet) are left out. */
export function richHtml(body: string, media: ReadonlyMap<string, MediaRef> = new Map()): string {
  const out: string[] = []
  for (const raw of body.split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const pic = PICTURE.exec(line)
    if (pic) {
      const m = media.get(pic[2]!)
      if (!m) continue
      const cap = pic[1]!.trim()
      out.push(`<figure class="rich-fig"><img src="${esc(m.url)}" alt="${esc(m.alt || cap)}" width="${m.w}" height="${m.h}" loading="lazy" decoding="async">${cap ? `<figcaption>${esc(cap)}</figcaption>` : ''}</figure>`)
      continue
    }
    out.push(`<p>${inline(line)}</p>`)
  }
  return out.join('')
}

/** The words only, for a one-line preview or a search. */
export function plainText(body: string): string {
  return body.split('\n').filter((l) => !PICTURE.test(l.trim()))
    .join(' ').replace(LINK, '$1').replace(BOLD, '$1').replace(/\s+/g, ' ').trim()
}

/** The ids of the pictures a body shows, in order. */
export function pictureIds(body: string): string[] {
  return body.split('\n').map((l) => PICTURE.exec(l.trim())?.[2]).filter((x): x is string => !!x)
}
