/**
 * EUNGARAGE 2.0 minihompy — PREVIEW ONLY, behind `?minihompy=on`.
 *
 * The layout of the approved screen plan C (docs/EUNGARAGE_2_0_ART_BRIEF.md,
 * ~/Desktop/EUNGARAGE_2.0_QA/시안_레이아웃_1119): profile on the left, the
 * explorable garage in the middle, shortcuts on the right, and the games,
 * diary, crew and guestbook below. It is UI only — the garage inside it is the
 * existing room, unchanged, moved into the middle slot. The garage measures
 * its own box (ResizeObserver), so the camera, hit areas and crew follow.
 *
 * Everything here is wired to something real:
 *   - TODAY IS.. from src/data/status.ts (written by the studio, dated);
 *   - the crew line of the day from src/data/characters.ts;
 *   - BGM = the garage's own sound switch and radio (no second player, no
 *     autoplay — sound starts only on a press);
 *   - visitors and guestbook only from the server, hidden/“준비 중” without it;
 *   - games, diary and crew from the same data the pages use.
 */
import '@/styles/minihompy.css'
import { CHARACTERS } from '@/data/characters'
import { DIARY } from '@/data/diary'
import { PROJECTS, STATE_LABEL, coverOf, workHref } from '@/data/projects'
import { MOODS, STATUS } from '@/data/status'
import { STATIONS, type StationId } from '@/data/garage/radio'
import { audio } from '@/systems/audio'
import { sound } from '@/systems/sound'
import { backend, clientId, rpc, type GuestbookEntry } from '@/systems/backend'

export interface MinihompyOptions {
  /** Open a thing in the room, the same as touching it. */
  readonly openThing: (id: string) => void
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const VISIT_KEY = 'eungarage:visit-counted'
/** The stations with music on them, in dial order. */
const MUSIC: readonly StationId[] = ['garage', 'night']
/** The top bar: these stay; the rest go under MORE. */
const CORE = new Set(['home', 'garage', 'games', 'crew', 'diary', 'guestbook', 'stars'])

/** One crew member a day, the same for everybody that day (Asia/Seoul). */
export function crewOfTheDay(now = new Date()): (typeof CHARACTERS)[number] {
  const day = Math.floor((now.getTime() + 9 * 3_600_000) / 86_400_000)
  return CHARACTERS[day % CHARACTERS.length]!
}

/** The newest diary entries first. */
export function latestDiary(n: number): typeof DIARY[number][] {
  return [...DIARY].sort((a, b) => b.date.localeCompare(a.date)).slice(0, n)
}

const dot = (iso: string): string => iso.slice(0, 10).replace(/-/g, '.')

function html(): string {
  const who = crewOfTheDay()
  const mood = MOODS[STATUS.mood]
  const works = PROJECTS.map((p) => {
    const cover = coverOf(p)
    return `<li class="mh-game"><a href="${workHref(p.id)}">
      ${cover ? `<img src="${esc(cover)}" alt="" loading="lazy" decoding="async">` : '<span class="mh-game__blank" aria-hidden="true"></span>'}
      <span class="mh-game__text"><b>${esc(p.title)}</b><span>${esc(p.taglineKo)}</span><em>${esc(STATE_LABEL[p.releaseState] ?? '')}</em></span></a></li>`
  }).join('')
  const diary = latestDiary(3).map((d) => `<li><a href="/diary.html#${esc(d.id)}"><time datetime="${d.date}">${dot(d.date)}</time><span>${esc(d.title)}</span></a></li>`).join('')
  const crew = CHARACTERS.map((c) => `<li><a href="/crew.html#${c.id}"><img src="${esc(c.art.portrait ?? c.art.front)}" alt="" width="72" height="72" loading="lazy" decoding="async"><b>${esc(c.nameKo)}</b><small>${esc(c.roleKo ?? '')}</small></a></li>`).join('')
  return `
  <div class="mh__grid">
    <aside class="mh-profile mh-card" aria-labelledby="mh-name">
      <h2 class="mh-profile__name" id="mh-name">EUNGARAGE <span aria-hidden="true">♡</span></h2>
      <p class="mh-profile__tag">Little Garage, Big Worlds.</p>
      <figure class="mh-profile__photo"><img src="/assets/images/minihompy/profile_shutter.webp" alt="은가라지 셔터 앞" width="480" height="423" decoding="async"></figure>
      <section class="mh-today" aria-labelledby="mh-today-h">
        <h3 id="mh-today-h" class="mh-chip mh-chip--pink">TODAY IS.. <span aria-hidden="true">${mood.emoji}</span> ${esc(mood.label)}</h3>
        <p class="mh-today__msg">${esc(STATUS.message)}</p>
        <p class="mh-today__line"><img src="${esc(who.art.portrait ?? who.art.front)}" alt="" width="40" height="40" loading="lazy"><span><b>${esc(who.nameKo)}</b> “${esc(who.line ?? '')}”</span></p>
        <time class="mh-today__date" datetime="${STATUS.date}">${dot(STATUS.date)}</time>
      </section>
      <section class="mh-bgm" aria-labelledby="mh-bgm-h">
        <h3 id="mh-bgm-h" class="mh-chip mh-chip--mint">BGM <span aria-hidden="true">♫</span></h3>
        <div class="mh-bgm__row">
          <button type="button" class="mh-bgm__btn" data-mh-bgm="play" aria-pressed="false">▶</button>
          <p class="mh-bgm__now" data-mh-bgm-now aria-live="polite">소리 꺼짐</p>
          <button type="button" class="mh-bgm__btn" data-mh-bgm="next" aria-label="다음 곡">⏭</button>
        </div>
        <p class="mh-bgm__note">누르기 전에는 아무 소리도 나지 않아요.</p>
      </section>
      <p class="mh-visits" data-mh-visits hidden></p>
      <nav class="mh-profile__links" aria-label="미니홈피 메뉴">
        <a href="/diary.html">✎ 개발일지</a><a href="/crew.html">✿ 크루</a><a href="/guestbook.html">✉ 방명록</a><a href="/contact.html">☏ 문의</a>
      </nav>
    </aside>
    <div class="mh-stage">
      <div class="mh-slot" data-mh-slot></div>
      <button type="button" class="mh-stage__big" data-mh-big aria-pressed="false">⤢ 크게 보기</button>
    </div>
    <nav class="mh-quick" aria-label="바로 가기">
      <button type="button" class="mh-quick__tab mh-quick__tab--sky" data-mh-open="pc"><span aria-hidden="true">🎮</span><b>게임하기</b><small>GAMES</small></button>
      <a class="mh-quick__tab mh-quick__tab--yellow" href="/stars.html"><span aria-hidden="true">⭐</span><b>별 보기</b><small>STARS</small></a>
      <a class="mh-quick__tab mh-quick__tab--pink" href="/guestbook.html"><span aria-hidden="true">💌</span><b>방명록</b><small>GUESTBOOK</small></a>
      <a class="mh-quick__tab mh-quick__tab--lav" href="/arcade.html"><span aria-hidden="true">🕹️</span><b>미니게임</b><small>ARCADE</small></a>
      <button type="button" class="mh-quick__tab mh-quick__tab--mint" data-mh-open="radio"><span aria-hidden="true">📻</span><b>라디오</b><small>RADIO</small></button>
      <span class="mh-quick__tab mh-quick__tab--off" aria-disabled="true"><b>후원하기</b><small>준비 중</small></span>
    </nav>
  </div>
  <div class="mh-cards">
    <section class="mh-card mh-games" aria-labelledby="mh-games-h">
      <h3 id="mh-games-h" class="mh-chip mh-chip--sky">🎮 게임 소개</h3>
      <ul class="mh-games__list" data-mh-games>${works}</ul>
      <a class="mh-more" href="/works.html">전체 보기 →</a>
    </section>
    <section class="mh-card mh-diary" aria-labelledby="mh-diary-h">
      <h3 id="mh-diary-h" class="mh-chip mh-chip--yellow">✎ 개발일지</h3>
      <ul class="mh-list">${diary}</ul>
      <a class="mh-more" href="/diary.html">더 보기 →</a>
    </section>
    <section class="mh-card mh-crew" aria-labelledby="mh-crew-h">
      <h3 id="mh-crew-h" class="mh-chip mh-chip--mint">✿ 크루 소개</h3>
      <ul class="mh-crew__list">${crew}</ul>
    </section>
    <section class="mh-card mh-guest" aria-labelledby="mh-guest-h">
      <h3 id="mh-guest-h" class="mh-chip mh-chip--pink">✉ 방명록</h3>
      <ul class="mh-list" data-mh-guest><li class="mh-list__empty">${backend.configured ? '불러오는 중…' : '방명록은 서버 연결 후 열려요. (준비 중)'}</li></ul>
      <a class="mh-more" href="/guestbook.html">남기러 가기 →</a>
    </section>
  </div>
  <footer class="mh-foot">
    <a href="/studio.html">Studio</a><a href="/support.html">Support</a><a href="/press.html">Press</a><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a>
    <a href="mailto:eungarage@gmail.com">eungarage@gmail.com</a>
  </footer>`
}

/** The top bar: core tabs stay, the rest fold under MORE (links moved, not copied, so their handlers stay). */
function foldNav(): () => void {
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
  const onBtn = (): void => set(menu.hidden)
  const onDoc = (e: Event): void => { if (!more.contains(e.target as Node)) set(false) }
  const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape' && !menu.hidden) { set(false); btn.focus() } }
  btn.addEventListener('click', onBtn)
  document.addEventListener('pointerdown', onDoc)
  more.addEventListener('keydown', onKey)
  document.documentElement.classList.add('has-nav-more')
  return () => {
    btn.removeEventListener('click', onBtn)
    document.removeEventListener('pointerdown', onDoc)
    more.removeEventListener('keydown', onKey)
    for (const { el, next } of moved.reverse()) links.insertBefore(el, next && next.parentNode === links ? next : more)
    more.remove()
    document.documentElement.classList.remove('has-nav-more')
  }
}

export function mountMinihompy(o: MinihompyOptions): () => void {
  const garage = document.querySelector<HTMLElement>('[data-garage]')
  if (!garage || document.querySelector('[data-mh]')) return () => undefined
  const home = garage.parentElement!
  const marker = document.createComment('garage home')
  home.insertBefore(marker, garage)

  const root = document.createElement('section')
  root.className = 'mh'
  root.dataset['mh'] = ''
  root.setAttribute('aria-label', 'EUNGARAGE 미니홈피')
  root.innerHTML = html()
  home.insertBefore(root, marker)
  root.querySelector('[data-mh-slot]')!.append(garage)
  garage.dataset['orientationLock'] = 'landscape'
  document.documentElement.classList.add('is-minihompy')
  const unfold = foldNav()

  // ── BGM: the site's sound switch and the garage radio ──
  const now = root.querySelector<HTMLElement>('[data-mh-bgm-now]')!
  const play = root.querySelector<HTMLButtonElement>('[data-mh-bgm="play"]')!
  const paint = (): void => {
    const on = sound.enabled
    play.textContent = on ? '⏸' : '▶'
    play.setAttribute('aria-pressed', String(on))
    play.setAttribute('aria-label', on ? '소리 끄기' : '소리 켜기')
    const st = audio.radioOn ? STATIONS.find((s) => s.id === audio.station) : STATIONS[0]
    now.textContent = on ? `♪ ${st ? `${st.name} ${st.freq}` : 'GARAGE 88.1'}` : '소리 꺼짐'
  }
  paint()
  const offSound = sound.subscribe(paint)

  const onClick = (e: MouseEvent): void => {
    const t = e.target as HTMLElement
    const open = t.closest<HTMLElement>('[data-mh-open]')
    if (open) {
      o.openThing(open.dataset['mhOpen']!)
      return
    }
    const bgm = t.closest<HTMLElement>('[data-mh-bgm]')?.dataset['mhBgm']
    if (bgm === 'play') {
      void sound.toggle().then(paint)
      return
    }
    if (bgm === 'next') {
      const cur = audio.radioOn ? audio.station : 'garage'
      const next = MUSIC[(MUSIC.indexOf(cur as StationId) + 1) % MUSIC.length]!
      audio.setRadio(true, next)
      if (!sound.enabled) void sound.setEnabled(true).then(paint)
      else paint()
      return
    }
    if (t.closest('[data-mh-big]')) {
      const big = root.classList.toggle('mh--big')
      t.closest('[data-mh-big]')!.setAttribute('aria-pressed', String(big))
      t.closest('[data-mh-big]')!.textContent = big ? '✕ 작게 보기' : '⤢ 크게 보기'
    }
  }
  root.addEventListener('click', onClick)

  // ── From the server, or nothing ──
  let gone = false
  if (backend.configured) {
    const visits = root.querySelector<HTMLElement>('[data-mh-visits]')!
    let counted = false
    try { counted = sessionStorage.getItem(VISIT_KEY) === '1' } catch { /* private mode */ }
    void (counted
      ? rpc<{ today: number; total: number }[]>('visit_counts')
      : rpc<{ today: number; total: number }[]>('visit_hit', { p_client: clientId() })
    ).then((rows) => {
      const r = rows[0]
      if (gone || !r) return
      try { sessionStorage.setItem(VISIT_KEY, '1') } catch { /* private mode */ }
      visits.innerHTML = `<span>TODAY <b>${Number(r.today).toLocaleString('ko-KR')}</b></span><span>TOTAL <b>${Number(r.total).toLocaleString('ko-KR')}</b></span>`
      visits.hidden = false
    }).catch(() => { /* no number rather than a wrong one */ })
    const guest = root.querySelector<HTMLElement>('[data-mh-guest]')!
    void rpc<GuestbookEntry[]>('guestbook_list', { p_limit: 3 }).then((rows) => {
      if (gone) return
      guest.innerHTML = rows.length
        ? rows.map((g) => `<li><span class="mh-guest__nick">${esc(g.nickname)}</span><span>${esc(g.message)}</span></li>`).join('')
        : '<li class="mh-list__empty">아직 남겨진 편지가 없어요. 첫 편지를 남겨 주세요!</li>'
    }).catch(() => {
      if (!gone) guest.innerHTML = '<li class="mh-list__empty">방명록을 불러오지 못했어요.</li>'
    })
  }

  return () => {
    gone = true
    root.removeEventListener('click', onClick)
    offSound()
    unfold()
    delete garage.dataset['orientationLock']
    home.insertBefore(garage, marker)
    marker.remove()
    root.remove()
    document.documentElement.classList.remove('is-minihompy')
  }
}
