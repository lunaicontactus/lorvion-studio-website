/**
 * Site navigation.
 *
 * The old menu button announced nothing, could not be closed with Escape, and
 * locked body scroll in a way that survived the menu closing. Fixed here once,
 * for every page, since all six pages share this markup.
 */
import { L } from '@/systems/i18n'
const FOCUSABLE = 'a[href], button:not([disabled])'

export function mountNav(root: ParentNode = document): () => void {
  const toggle = root.querySelector<HTMLButtonElement>('.menu-toggle')
  const links = root.querySelector<HTMLElement>('.nav-links')
  const nav = root.querySelector<HTMLElement>('.site-nav')
  const off: (() => void)[] = []

  if (nav) {
    const onScroll = (): void => {
      nav.classList.toggle('scrolled', window.scrollY > 30)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    off.push(() => window.removeEventListener('scroll', onScroll))
    onScroll()
  }

  if (toggle && links) {
    if (!links.id) links.id = 'primaryNav'
    toggle.setAttribute('aria-controls', links.id)
    toggle.setAttribute('aria-expanded', 'false')

    const setOpen = (open: boolean): void => {
      toggle.classList.toggle('open', open)
      links.classList.toggle('open', open)
      toggle.setAttribute('aria-expanded', String(open))
      toggle.setAttribute('aria-label', open ? L('메뉴 닫기', 'Close menu') : L('메뉴 열기', 'Open menu'))
      document.body.classList.toggle('is-nav-open', open)
      if (open) links.querySelector<HTMLElement>(FOCUSABLE)?.focus()
      // MORE (src/ui/navMore.ts) folds its links away again with the menu.
      else links.dispatchEvent(new Event('nav:close'))
    }
    const isOpen = (): boolean => links.classList.contains('open')

    const onToggle = (): void => setOpen(!isOpen())
    toggle.addEventListener('click', onToggle)
    off.push(() => toggle.removeEventListener('click', onToggle))

    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && isOpen()) {
        setOpen(false)
        toggle.focus()
      }
      // While the menu is open it is the page: Tab goes round its links and the
      // button that closes it, never into the page behind (PHASE I, I-4).
      if (e.key === 'Tab' && isOpen()) {
        const stops = [toggle, ...links.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length > 0)
        const at = stops.indexOf(document.activeElement as HTMLElement)
        const next = at === -1 ? 0 : (at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length
        e.preventDefault()
        stops[next]?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    off.push(() => document.removeEventListener('keydown', onKey))

    // A tap on the menu's own background, beside the links, closes it.
    const onBackdrop = (e: MouseEvent): void => {
      if (isOpen() && e.target === links) setOpen(false)
    }
    links.addEventListener('click', onBackdrop)
    off.push(() => links.removeEventListener('click', onBackdrop))

    // 12-11: widened past the fold (1240 px: src/styles/responsive.css) with the menu open, the
    // panel is gone but the page stayed locked (body.is-nav-open). Close it with the fold.
    const folded = window.matchMedia('(max-width:1240px)')
    const onFold = (): void => { if (!folded.matches && isOpen()) setOpen(false) }
    folded.addEventListener('change', onFold)
    off.push(() => folded.removeEventListener('change', onFold))

    const onLink = (): void => setOpen(false)
    for (const a of links.querySelectorAll('a')) {
      a.addEventListener('click', onLink)
      off.push(() => a.removeEventListener('click', onLink))
    }
  }

  return () => {
    for (const fn of off) fn()
    document.body.classList.remove('is-nav-open')
  }
}
