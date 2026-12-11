/**
 * The 2.0 top bar (preview): the seven core tabs stay; PHOTO, ARCADE, RADIO,
 * CONTACT, SETTINGS, STUDIO and SUPPORT fold under MORE. The links are moved,
 * not copied, so whatever is listening to them keeps listening; undoing it
 * puts them back where they were. Idempotent: a second call does nothing.
 */
import '@/styles/navMore.css'
import { audio } from '@/systems/audio'

/** The top bar: these stay; the rest go under MORE. */
const CORE = new Set(['home', 'garage', 'games', 'crew', 'diary', 'guestbook', 'stars'])

/** The top bar: core tabs stay, the rest fold under MORE (links moved, not copied, so their handlers stay). */
export function foldNav(): () => void {
  const links = document.querySelector<HTMLElement>('.nav-links')
  if (!links || links.querySelector('.nav-more')) return () => undefined
  const more = document.createElement('div')
  more.className = 'nav-more'
  more.innerHTML = '<button type="button" class="nav-more__btn" aria-expanded="false" aria-controls="nav-more-menu">MORE ▾</button><div class="nav-more__menu" id="nav-more-menu" hidden></div>'
  const menu = more.querySelector<HTMLElement>('.nav-more__menu')!
  const btn = more.querySelector<HTMLButtonElement>('.nav-more__btn')!
  const moved: { el: HTMLElement; next: Node | null }[] = []
  for (const a of [...links.querySelectorAll<HTMLAnchorElement>(':scope > a')]) {
    const key = (a.textContent ?? '').trim().toLowerCase()
    if (CORE.has(key)) continue
    moved.push({ el: a, next: a.nextSibling })
    menu.append(a)
  }
  links.append(more)
  const set = (open: boolean): void => {
    menu.hidden = !open
    btn.setAttribute('aria-expanded', String(open))
  }
  const onBtn = (): void => {
    if (menu.hidden) audio.play('ui_menu', 0.35)
    set(menu.hidden)
  }
  const onDoc = (e: Event): void => { if (!more.contains(e.target as Node)) set(false) }
  const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape' && !menu.hidden) { set(false); btn.focus() } }
  const onClose = (): void => set(false)
  btn.addEventListener('click', onBtn)
  links.addEventListener('nav:close', onClose)
  document.addEventListener('pointerdown', onDoc)
  more.addEventListener('keydown', onKey)
  document.documentElement.classList.add('has-nav-more')
  return () => {
    btn.removeEventListener('click', onBtn)
    links.removeEventListener('nav:close', onClose)
    document.removeEventListener('pointerdown', onDoc)
    more.removeEventListener('keydown', onKey)
    for (const { el, next } of moved.reverse()) links.insertBefore(el, next && next.parentNode === links ? next : more)
    more.remove()
    document.documentElement.classList.remove('has-nav-more')
  }
}

