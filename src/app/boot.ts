/**
 * Application entry.
 *
 * Every subsystem is mounted behind its own try/catch: a failure in the sound
 * toggle must not stop navigation from working. There is no framework to catch
 * errors for us, so the boundary is explicit.
 */
import { flags } from '@/systems/flags'
import { L, applyStaticI18n, lang, setLang } from '@/systems/i18n'
import { log } from '@/systems/log'
import { clock } from '@/systems/clock'
import { installVisibilityGate } from '@/systems/tick'
import { registerVisit, save } from '@/systems/storage'
import { installImageFallback } from '@/systems/assets'
import { motion } from '@/systems/motion'
import { setMochiCrew, setNewCrew } from '@/data/sprites'
import { newYearActive } from '@/season/season'
import { mountNav } from '@/ui/nav'
import { mountReveal } from '@/ui/reveal'
import { mountSoundToggle } from '@/ui/soundToggle'

type Teardown = () => void

/** Run a mount step; a thrown error is contained and reported, never fatal. */
function guard(name: string, fn: () => Teardown | void): Teardown {
  try {
    return fn() ?? ((): void => undefined)
  } catch (err) {
    log.error(`"${name}" failed to mount`, err)
    document.documentElement.dataset['bootError'] = name
    return (): void => undefined
  }
}

export function boot(): Teardown {
  const teardowns: Teardown[] = []
  const root = document.documentElement

  // Publish world state as data attributes so CSS can dress without JS hooks.
  root.dataset['phase'] = clock.phase
  root.dataset['motion'] = motion.reduced ? 'reduced' : 'full'
  root.dataset['storage'] = save.persistent ? 'persistent' : 'ephemeral'
  root.dataset['lang'] = lang
  guard('i18n', () => {
    applyStaticI18n()
    // The bar's KO/EN switch: it names the language it switches to.
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-lang-toggle]')) {
      b.textContent = lang === 'en' ? 'KO' : 'EN'
      b.setAttribute('aria-label', lang === 'en' ? '한국어로 보기' : 'View in English')
      b.addEventListener('click', () => setLang(lang === 'en' ? 'ko' : 'en'))
    }
  })

  // body.loading holds scroll until the first paint is dressed. If `load`
  // already fired (bfcache, a cached reload) the listener would never run, so
  // check the state as well as listening for it — leaving the class on locks
  // the page at the top forever.
  const clearLoading = (): void => document.body.classList.remove('loading')
  if (document.readyState === 'complete') clearLoading()
  else window.addEventListener('load', clearLoading, { once: true })
  // Whatever happens, never leave the page unscrollable.
  const loadingSafety = setTimeout(clearLoading, 4000)

  teardowns.push(
    () => {
      clearTimeout(loadingSafety)
      window.removeEventListener('load', clearLoading)
    },
    guard('visibility-gate', () => installVisibilityGate()),
    guard('image-fallback', () => installImageFallback()),
    guard('visit', () => {
      registerVisit()
    }),
    guard('nav', () => mountNav()),
    guard('reveal', () => mountReveal()),
    guard('sound-toggle', () => mountSoundToggle()),
  )

  const offPhase = clock.subscribe((p) => {
    root.dataset['phase'] = p
  })
  clock.start()
  teardowns.push(() => {
    offPhase()
    clock.stop()
  })

  teardowns.push(
    motion.subscribe((reduced) => {
      root.dataset['motion'] = reduced ? 'reduced' : 'full'
    }),
  )

  // Which crew's frames the room asks for. Set before anything mounts, so no
  // character is built against one set and drawn from the other.
  setNewCrew(flags.newCrew)
  setMochiCrew(flags.mochiCrew)
  if (flags.mochiCrew) document.documentElement.dataset['crewArt'] = 'mochi'
  if (flags.minihompy) {
    document.documentElement.dataset['minihompy'] = 'on'
    // The 2.0 bar (seven tabs + MORE) on every page of the preview.
    void import('@/ui/navMore').then((m) => m.foldNav())
    // 12-26: the 2027 new-year dressing, only while it is on (src/season/season.ts) and
    // never on the studio's own admin page.
    if (newYearActive() && !document.querySelector('[data-admin]')) {
      void import('@/season/newyear').then((m) => m.mountNewYear())
        .catch((err: unknown) => log.error('"season" failed to load', err))
    }
  }
  if (flags.entrance2) useEntrance2()
  // The one character drawn in the markup rather than by the room: whoever
  // leans round the door while the shutter is still going up. It has to be
  // the same crew as the room behind it, including on the rollback path.
  for (const img of document.querySelectorAll<HTMLImageElement>('[data-alley-peek] img')) {
    const want = img.dataset[flags.mochiCrew ? 'crewMochi' : flags.newCrew ? 'crewV2' : 'crewV1']
    if (want && img.getAttribute('src') !== want) img.src = want
  }

  // EUNGARAGE 2.0 pages: each page's script is loaded on its own page only,
  // so the rest of the site does not download it (the PHASE K budgets).
  const PAGES: readonly [string, string, () => Promise<() => (() => void) | undefined>][] = [
    // The works, the archive, the studio and the press kit: their content is
    // in the page already (prerendered), so their scripts wait their turn
    // rather than riding in the main bundle on every page (PHASE K).
    ['[data-records], [data-works-detail]', 'works', () => import('@/ui/works').then((m) => () => { m.mountWorks(); return undefined })],
    ['[data-records-shelves]', 'records', () => import('@/ui/records').then((m) => () => { m.mountRecords(); return undefined })],
    ['[data-fallback-studio]', 'fallback', () => import('@/ui/fallback').then((m) => () => { m.mountFallback(); return undefined })],
    ['[data-press]', 'press', () => import('@/ui/press').then((m) => () => { m.mountPress(); return undefined })],
    ['[data-crew]', 'crew', () => import('@/ui/crew').then((m) => m.mountCrew)],
    ['[data-diary]', 'diary', () => import('@/ui/diary').then((m) => m.mountDiary)],
    ['[data-photo]', 'photo', () => import('@/ui/photo').then((m) => m.mountPhoto)],
    ['[data-arcade]', 'arcade', () => import('@/ui/arcade').then((m) => m.mountArcade)],
    ['[data-guestbook]', 'guestbook', () => import('@/ui/guestbook').then((m) => m.mountGuestbook)],
    ['div.stars[data-stars]', 'stars', () => import('@/ui/stars').then((m) => m.mountStars)],
    ['[data-radio]', 'radio', () => import('@/ui/radio').then((m) => m.mountRadio)],
    ['[data-settings]', 'settings', () => import('@/ui/settings').then((m) => m.mountSettings)],
    ['[data-admin]', 'admin', () => import('@/ui/admin').then((m) => m.mountAdmin)],
  ]
  for (const [sel, name, load] of PAGES) {
    const root = document.querySelector(sel)
    if (!root) continue
    let off: Teardown | undefined
    let gone = false
    // A button pressed before the page's script has arrived (a fast click,
    // or Enter on a focused button) is held and pressed again once it has:
    // the content is already on the page, so it must not be a dead button.
    let early: HTMLElement | null = null
    const hold = (ev: MouseEvent): void => {
      const b = (ev.target as Element | null)?.closest<HTMLElement>('button:not([type="submit"]), [role="button"]')
      if (!b || !root.contains(b)) return
      ev.preventDefault()
      ev.stopPropagation()
      early = b
    }
    document.addEventListener('click', hold, true)
    const release = (): void => {
      document.removeEventListener('click', hold, true)
      const b = early
      early = null
      if (b?.isConnected) b.click()
    }
    void load()
      .then((mount) => { if (!gone) off = guard(name, () => mount()) })
      .finally(release)
      .catch((err: unknown) => {
        log.error(`"${name}" failed to load`, err)
        document.documentElement.dataset['bootError'] = name
      })
    teardowns.push(() => {
      gone = true
      document.removeEventListener('click', hold, true)
      off?.()
    })
  }

  if (flags.alley && document.querySelector('[data-alley]')) {
    // On demand (PHASE K): only the home page has the alley, and the rest of
    // the site need not download or run the room. The build preloads this
    // chunk on the home page (vite.config.ts preloadWorld).
    let off: Teardown | undefined
    let gone = false
    // The door is on the page before its script (11-29): ENTER pressed in that
    // moment — by keyboard, or a click on a slow line once the picture is in —
    // was lost and the door never opened. Held, and pressed again once the
    // room's script has mounted, the same as the pages' early buttons above.
    let early: HTMLElement | null = null
    const hold = (ev: MouseEvent): void => {
      const b = (ev.target as Element | null)?.closest<HTMLElement>('[data-alley-enter]')
      if (!b) return
      ev.preventDefault()
      ev.stopPropagation()
      early = b
    }
    document.addEventListener('click', hold, true)
    const release = (): void => {
      document.removeEventListener('click', hold, true)
      const b = early
      early = null
      if (b?.isConnected && !gone) b.click()
    }
    void import('@/app/world')
      .then((m) => { if (!gone) off = guard('world', () => m.mountWorld()) })
      .finally(release)
      .catch((err: unknown) => {
        log.error('"world" failed to load', err)
        document.documentElement.dataset['bootError'] = 'world'
      })
    teardowns.push(() => {
      gone = true
      document.removeEventListener('click', hold, true)
      off?.()
    })
  }

  for (const el of document.querySelectorAll<HTMLElement>('[data-year]')) {
    el.textContent = String(new Date().getFullYear())
  }

  log.debug('booted', { flags, phase: clock.phase, save: save.data })

  return () => {
    for (const fn of teardowns.reverse()) fn()
  }
}

/**
 * EUNGARAGE 2.0 entrance and logo — preview only (?entrance2=on / ?v2=on).
 * The page's first paint is the current alley in the HTML; this swaps the
 * plate, shutter and sign for the 2.0 layers (scripts/entrance_layers.py),
 * the bar's logo and the tab icon for the 2.0 brand (scripts/brand_v2.py),
 * and the door's words. src/data/alley.ts reads data-entrance for the
 * placements, src/scenes/entrance2.ts adds REVEN and the lights.
 */
function useEntrance2(): void {
  const root = document.documentElement
  root.dataset['entrance'] = 'v2'
  const E = '/assets/images/entrance'
  const set = (sel: string, attr: string, value: string, w?: number, h?: number): void => {
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      el.setAttribute(attr, value)
      if (w) el.setAttribute('width', String(w))
      if (h) el.setAttribute('height', String(h))
    }
  }
  set('[data-alley] picture source', 'srcset', `${E}/base_mobile.webp`, 1080, 1920)
  set('[data-alley-base]', 'src', `${E}/base_desktop.webp`, 1672, 871)
  set('[data-alley-shutter-img], .alley__drum', 'src', `${E}/shutter.webp`, 614, 364)
  set('[data-alley-layer="sign"]', 'src', `${E}/sign.webp`, 458, 212)
  set('.site-nav .brand-logo', 'src', '/assets/images/brand/v3/lockup.svg', 422, 128)
  set('.footer-logo', 'src', '/assets/images/brand/v3/wordmark.svg', 544, 236)
  for (const l of document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')) l.href = '/assets/images/brand/v3/favicon.ico'
  const enter = document.querySelector<HTMLElement>('[data-alley-enter]')
  if (enter) enter.innerHTML = '<span aria-hidden="true">♡</span> OPEN THE GARAGE <span aria-hidden="true">♡</span>'
  const line = document.querySelector<HTMLElement>('[data-alley-tagline]')
  // What this place is, said plainly (11-28): a studio that makes games and apps.
  if (line) line.innerHTML = `<span class="alley__tagline-en" lang="en">Little Garage, Big Worlds.</span>${L('여섯 크루가 게임과 앱을 만드는 작은 스튜디오', 'A little studio where a crew of six makes games and apps')}`
  // Not everybody came for the garage: the games are one press away, without the door, the walk in or the room.
  if (enter && !document.querySelector('[data-alley-direct]')) {
    const direct = document.createElement('a')
    direct.className = 'alley__direct'
    direct.dataset['alleyDirect'] = ''
    direct.href = '/works.html'
    direct.textContent = L('게임 바로 보기 →', 'Straight to the games →')
    enter.after(direct)
  }
  // 12-11: the admin's own way in from the first screen, small in the corner
  // (the full-screen home has no footer). Rights stay on the server.
  const alley = document.querySelector<HTMLElement>('[data-alley]')
  if (alley && !alley.querySelector('[data-home-admin]')) {
    const a = document.createElement('a')
    a.className = 'home-admin'
    a.dataset['homeAdmin'] = ''
    a.href = '/admin.html'
    a.rel = 'nofollow'
    a.setAttribute('aria-label', L('관리자 로그인 (ADMIN)', 'Admin sign-in (ADMIN)'))
    a.setAttribute('data-en-aria-label', 'Admin sign-in (ADMIN)')
    a.innerHTML = '<svg aria-hidden="true" viewBox="0 0 16 16" width="12" height="12"><rect x="3" y="7" width="10" height="7.5" rx="2" fill="currentColor"/><path d="M5.2 7V5.3a2.8 2.8 0 0 1 5.6 0V7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>ADMIN'
    alley.append(a)
  }
}

