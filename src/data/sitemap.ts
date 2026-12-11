/**
 * The site's map, in one place (SITE UPGRADE PHASE B).
 *
 * Every page used to carry its own copy of the nav and the footer: fourteen
 * copies, three different footers, two link styles, and a legal page with no
 * way back to the garage. Now the pages carry markers (`<!--@nav-->`,
 * `<!--@footer-->`, `<!--@pages-->`) and the build fills them from here
 * (vite.config.ts), as plain HTML: the links are in the page before any
 * script runs, for crawlers and for a visitor whose scripts failed. The
 * sitemap is written from the same table.
 *
 * Imported by vite.config.ts, so no `@/` imports in this file.
 *
 * A route is in the nav or the footer only when its page exists; a planned
 * route is listed here so the plan is in the code, and nothing links to it
 * until its page is built. ARCHIVE went live in PHASE G, PRESS in PHASE H.
 */

export const ORIGIN = 'https://eungarage.com'
export const CONTACT_EMAIL = 'eungarage@gmail.com'

export type RouteGroup = 'home' | 'works' | 'crew' | 'diary' | 'photo' | 'guestbook' | 'arcade' | 'stars' | 'radio' | 'settings' | 'archive' | 'studio' | 'support' | 'contact' | 'press' | 'legal' | 'system'

export interface Route {
  /** The URL path. */
  readonly path: string
  readonly group: RouteGroup
  /** What the page is for, in a line (for the docs and the tests). */
  readonly role: string
  /** Built and reachable. A planned route is never linked. */
  readonly live: boolean
  /** Listed in sitemap.xml. */
  readonly indexed: boolean
}

export const ROUTES: readonly Route[] = [
  { path: '/', group: 'home', role: '골목 입구 → 차고(포인트&클릭) → 놀이터 · 비밀 보관소', live: true, indexed: true },
  { path: '/works.html', group: 'works', role: 'WORKS — 작품 5개 목록', live: true, indexed: true },
  // Each work's page: /works/<id>.html, one per entry in src/data/projects.ts.
  { path: '/crew.html', group: 'crew', role: 'CREW — 크루 여섯의 사원증과 캐릭터 시트 (2.0)', live: true, indexed: true },
  { path: '/diary.html', group: 'diary', role: 'DIARY — 개발일지 (2.0)', live: true, indexed: true },
  { path: '/photo.html', group: 'photo', role: 'PHOTO — 사진첩: 게임 화면 · 크루 · 차고 일상 · 제작 과정 · 콘셉트 아트 (2.0)', live: true, indexed: true },
  { path: '/guestbook.html', group: 'guestbook', role: 'GUESTBOOK — 방명록 (2.0, Supabase; 서버 연결 전에는 비활성 안내)', live: true, indexed: true },
  { path: '/arcade.html', group: 'arcade', role: 'ARCADE — 미니게임 (2.0)', live: true, indexed: true },
  { path: '/stars.html', group: 'stars', role: 'STARS — 밤하늘과 별빛 서버 (2.0)', live: true, indexed: true },
  { path: '/radio.html', group: 'radio', role: 'RADIO — 음악 (2.0)', live: true, indexed: true },
  { path: '/settings.html', group: 'settings', role: 'SETTINGS — 소리 · 움직임 · 진입 연출 (2.0)', live: true, indexed: true },
  { path: '/archive.html', group: 'archive', role: 'PUBLIC ARCHIVE — 공식 기록실', live: true, indexed: true },
  { path: '/studio.html', group: 'studio', role: '스튜디오 소개', live: true, indexed: true },
  { path: '/lunai.html', group: 'support', role: 'LUNAI 공식 소개 — 앱 설명 · 로그인 · 방침/약관/지원 링크(Google 로그인 브랜드 인증의 앱 홈페이지)', live: true, indexed: true },
  { path: '/support.html', group: 'support', role: '작품별 고객지원(현재 서비스 중인 LUNAI)', live: true, indexed: true },
  { path: '/contact.html', group: 'contact', role: '문의 — 게임 지원 · 비즈니스 · 언론 · 기타', live: true, indexed: true },
  { path: '/press.html', group: 'press', role: 'PRESS KIT — 언론 · 크리에이터 · 파트너', live: true, indexed: true },
  { path: '/privacy.html', group: 'legal', role: 'LUNAI 개인정보처리방침', live: true, indexed: true },
  { path: '/terms.html', group: 'legal', role: 'LUNAI 이용약관', live: true, indexed: true },
  { path: '/community-guidelines.html', group: 'legal', role: 'LUNAI 커뮤니티 이용규칙', live: true, indexed: true },
  { path: '/account-deletion.html', group: 'legal', role: 'LUNAI 계정 삭제 안내', live: true, indexed: true },
  { path: '/admin.html', group: 'system', role: '운영 (2.0, 관리자만 · noindex · 링크 없음)', live: true, indexed: false },
  { path: '/games.html', group: 'system', role: '예전 주소 → /works.html', live: true, indexed: false },
  { path: '/404.html', group: 'system', role: '없는 주소', live: true, indexed: false },
]

const isLive = (path: string): boolean => path.startsWith('/#') || ROUTES.some((r) => r.path === path && r.live)

export interface Link {
  readonly label: string
  readonly href: string
  /** The page group this link stands for, for `aria-current`. */
  readonly group?: RouteGroup
}

/**
 * The top nav (EUNGARAGE 2.0, PART 3): the minihompy tabs, in the brief's
 * order. GAMES is the works index and PHOTO the public archive — the same
 * pages under the 2.0 names, so nothing is duplicated. A tab whose page is
 * not built yet is not shown (isLive). STUDIO, SUPPORT and PRESS stay in the
 * footer: SUPPORT is LUNAI's store-listed support address and must stay
 * reachable from every page.
 */
const NAV_ALL: readonly Link[] = [
  { label: 'Home', href: '/', group: 'home' },
  { label: 'Garage', href: '/#garage' },
  { label: 'Games', href: '/works.html', group: 'works' },
  { label: 'Crew', href: '/crew.html', group: 'crew' },
  { label: 'Diary', href: '/diary.html', group: 'diary' },
  { label: 'Photo', href: '/photo.html', group: 'photo' },
  { label: 'Guestbook', href: '/guestbook.html', group: 'guestbook' },
  { label: 'Arcade', href: '/arcade.html', group: 'arcade' },
  { label: 'Stars', href: '/stars.html', group: 'stars' },
  { label: 'Radio', href: '/radio.html', group: 'radio' },
  { label: 'Contact', href: '/contact.html', group: 'contact' },
  { label: 'Settings', href: '/settings.html', group: 'settings' },
]
export const NAV: readonly Link[] = NAV_ALL.filter((l) => isLive(l.href))

/**
 * After the tabs, small: the studio's own page and SUPPORT. SUPPORT is LUNAI's
 * store-listed support address and the garage page has no footer, so it has
 * to be in the bar to be one click from every page.
 */
export const NAV_UTIL: readonly Link[] = ([
  { label: 'Studio', href: '/studio.html', group: 'studio' },
  { label: 'Support', href: '/support.html', group: 'support' },
  { label: 'Press', href: '/press.html', group: 'press' },
] as const satisfies readonly Link[]).filter((l) => isLive(l.href))

/** The footer: the studio's pages, then LUNAI's documents, then the address. */
const FOOTER_ALL: readonly { readonly title: string; readonly links: readonly Link[] }[] = [
  {
    title: 'EUNGARAGE',
    links: [
      { label: 'Garage', href: '/' },
      { label: 'Games', href: '/works.html' },
      { label: 'Crew', href: '/crew.html' },
      { label: 'Diary', href: '/diary.html' },
      { label: 'Photo', href: '/photo.html' },
      { label: 'Archive', href: '/archive.html' },
      { label: 'Studio', href: '/studio.html' },
      { label: 'Press', href: '/press.html' },
      { label: 'Contact', href: '/contact.html' },
    ],
  },
  {
    title: 'SUPPORT',
    links: [
      { label: 'Support', href: '/support.html' },
      { label: 'LUNAI Privacy', href: '/privacy.html' },
      { label: 'Terms', href: '/terms.html' },
      { label: 'Community', href: '/community-guidelines.html' },
      { label: 'Account deletion', href: '/account-deletion.html' },
    ],
  },
]
export const FOOTER = FOOTER_ALL.map((g) => ({ ...g, links: g.links.filter((l) => isLive(l.href)) }))

/** Which group a path belongs to. */
export function groupOf(path: string): RouteGroup | null {
  const p = path === '/index.html' ? '/' : path
  if (/^\/works\/[^/]+\.html$/.test(p)) return 'works'
  return ROUTES.find((r) => r.path === p)?.group ?? null
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** `aria-current`: the page itself, or the section a page sits in. */
function current(link: Link, path: string): string {
  const p = path === '/index.html' ? '/' : path
  if (link.href === p) return ' aria-current="page"'
  if (link.group && link.group === groupOf(p)) return ' aria-current="true"'
  return ''
}

const SOUND_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path class="sound-toggle__on" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path class="sound-toggle__off" d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'

/**
 * The nav for the page at `path`. The garage's own bar is light, so it takes
 * the dark logo; every other page is dark and takes the light one.
 */
export function renderNav(path: string): string {
  const home = groupOf(path) === 'home'
  const logo = home ? 'eungarage_logo_nav.webp' : 'eungarage_logo_nav_light.webp'
  const links = [
    ...NAV.map((l) => `      <a href="${l.href}"${current(l, path)}>${esc(l.label)}</a>`),
    ...NAV_UTIL.map((l, i) => `      <a class="nav-util${i === 0 ? ' nav-util--first' : ''}" href="${l.href}"${current(l, path)}>${esc(l.label)}</a>`),
  ].join('\n')
  return `<nav class="site-nav">
  <div class="container nav-inner">
    <a class="brand" href="/" aria-label="EUNGARAGE home">
      <img class="brand-logo" src="/assets/images/brand/${logo}" width="671" height="128" alt="EUNGARAGE" decoding="async">
    </a>
    <div class="nav-links">
${links}
    </div>
    <button class="sound-toggle" type="button" data-sound-toggle aria-pressed="false" aria-label="소리 켜기" data-en-aria-label="Sound on">
      ${SOUND_ICON}
    </button>
    <button class="lang-toggle" type="button" data-lang-toggle aria-label="View in English" lang="en">EN</button>
    <button class="menu-toggle" aria-label="메뉴 열기" data-en-aria-label="Open menu"><span></span><span></span></button>
  </div>
</nav>`
}

/** The footer, the same on every page that has one (the garage does not). */
export function renderFooter(path: string): string {
  const groups = FOOTER.map((g) => `      <div class="footer-group">
        <p class="footer-group__title">${esc(g.title)}</p>
${g.links.map((l) => `        <a href="${l.href}"${current(l, path).replace(' aria-current="true"', '')}>${esc(l.label)}</a>`).join('\n')}
      </div>`).join('\n')
  return `<footer class="site-footer">
  <div class="container footer-inner">
    <div class="footer-brand">
      <img class="footer-logo" src="/assets/images/brand/eungarage_logo_lockup_light_sm.webp" width="686" height="132" alt="EUNGARAGE" loading="lazy" decoding="async">
      <p data-en="A plain garage by day; by night, where worlds get made.">낮에는 평범한 차고, 밤에는 세계를 만드는 곳.</p>
    </div>
    <div class="footer-links">
${groups}
      <div class="footer-group">
        <p class="footer-group__title">EMAIL</p>
        <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>
      </div>
    </div>
    <div class="footer-copy">
      <span>© <span data-year></span> EUNGARAGE. All rights reserved.</span>
      <span>Seoul, Republic of Korea · Independent studio</span>
      <a class="footer-admin" href="/admin.html" rel="nofollow" aria-label="관리자 로그인 (ADMIN)" data-en-aria-label="Admin sign-in (ADMIN)"><svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14"><rect x="3" y="7" width="10" height="7.5" rx="2" fill="currentColor"/><path d="M5.2 7V5.3a2.8 2.8 0 0 1 5.6 0V7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>ADMIN</a>
    </div>
  </div>
</footer>`
}

/**
 * The garage page's own list of every page, hidden from sight: the garage has
 * no footer, and a crawler or a visitor without scripts still finds the rest.
 */
export function renderPageIndex(): string {
  const links = [...NAV, ...NAV_UTIL, ...FOOTER.flatMap((g) => g.links)]
    .filter((l, i, all) => l.href !== '/' && all.findIndex((m) => m.href === l.href) === i)
  return `<nav class="visually-hidden page-links" aria-label="EUNGARAGE 페이지" data-en-aria-label="EUNGARAGE pages">
${links.map((l) => `    <a href="${l.href}">${esc(l.label)}</a>`).join('\n')}
    <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>
  </nav>`
}

/** sitemap.xml: every live, indexed route and every work's page. */
export function sitemapXml(workIds: readonly string[]): string {
  const paths = [
    ...ROUTES.filter((r) => r.live && r.indexed).map((r) => r.path),
  ]
  // The works' own pages go straight after the list of works.
  const at = paths.indexOf('/works.html') + 1
  paths.splice(at, 0, ...workIds.map((id) => `/works/${id}.html`))
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((p) => `<url><loc>${ORIGIN}${p}</loc></url>`).join('\n')}
</urlset>
`
}
