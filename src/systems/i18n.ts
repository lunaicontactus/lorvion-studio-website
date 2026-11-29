/**
 * Korean / English (EUNGARAGE 2.0, PART 19).
 *
 * Korean is the site's own language and the default; English is chosen by
 * the visitor (the KO/EN switch in the bar, the SETTINGS page, or `?lang=en`)
 * and remembered in this browser. Never guessed from the browser's language:
 * a Korean visitor on an English phone still gets the Korean site.
 *
 * Copy lives beside the code that shows it, as pairs:
 *
 *     L('방명록 남기기', 'Sign the guestbook')
 *
 * so a line can never exist in one language only. Static HTML carries its
 * English in attributes, swapped once on boot by `applyStaticI18n`:
 *
 *     <h1 data-en="Guestbook">방명록</h1>
 *     <input placeholder="닉네임" data-en-placeholder="Nickname">
 *     <button aria-label="닫기" data-en-aria-label="Close">
 *
 * Build-time rendering (vite.config.ts prerender) has no window: it always
 * writes Korean, and a page script re-renders when the visitor reads English.
 */
export type Lang = 'ko' | 'en'

const KEY = 'eungarage:lang'

function detect(): Lang {
  if (typeof window === 'undefined') return 'ko'
  try {
    const q = new URLSearchParams(location.search).get('lang')?.toLowerCase()
    if (q === 'en' || q === 'ko') {
      try { localStorage.setItem(KEY, q) } catch { /* private mode: this page only */ }
      return q
    }
    return localStorage.getItem(KEY) === 'en' ? 'en' : 'ko'
  } catch {
    return 'ko'
  }
}

export const lang: Lang = detect()
export const isEn = lang === 'en'

/** The visitor's language of a pair. */
export function L(ko: string, en: string): string {
  return lang === 'en' ? en : ko
}

/** Choose and remember a language; the page reloads so every part agrees. */
export function setLang(next: Lang, reload = true): void {
  try { localStorage.setItem(KEY, next) } catch { /* this page only */ }
  if (!reload) return
  const u = new URL(location.href)
  u.searchParams.delete('lang')
  location.replace(u.toString())
}

const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'] as const

/**
 * Swap the static HTML's Korean for its English (`data-en`, `data-en-html`,
 * `data-en-<attr>`, and the page's title and description from
 * `<meta name="title-en">` / `<meta name="description-en">`). Does nothing in Korean. Safe to call again on new nodes.
 */
export function applyStaticI18n(root: ParentNode = document): void {
  if (typeof document !== 'undefined' && root === document) document.documentElement.lang = lang
  if (lang !== 'en') return
  for (const el of root.querySelectorAll<HTMLElement>('[data-en]')) el.textContent = el.dataset['en'] ?? ''
  for (const el of root.querySelectorAll<HTMLElement>('[data-en-html]')) el.innerHTML = el.dataset['enHtml'] ?? ''
  for (const a of ATTRS) {
    for (const el of root.querySelectorAll<HTMLElement>(`[data-en-${a}]`)) el.setAttribute(a, el.getAttribute(`data-en-${a}`) ?? '')
  }
  const title = document.querySelector<HTMLMetaElement>('meta[name="title-en"]')?.content
  if (title) document.title = title
  const desc = document.querySelector<HTMLMetaElement>('meta[name="description-en"]')?.content
  if (desc) document.querySelector<HTMLMetaElement>('meta[name="description"]')?.setAttribute('content', desc)
}

/** Dates in the visitor's language. */
export function fmtDate(d: Date | string, opts: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }): string {
  const v = typeof d === 'string' ? new Date(d) : d
  return v.toLocaleDateString(lang === 'en' ? 'en-US' : 'ko-KR', opts)
}
