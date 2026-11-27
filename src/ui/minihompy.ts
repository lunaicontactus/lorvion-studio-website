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
import { foldNav } from '@/ui/navMore'
import { CHARACTERS } from '@/data/characters'
import { DIARY } from '@/data/diary'
import { PROJECTS, STATE_LABEL, coverOf, workHref } from '@/data/projects'
import { MOODS, STATUS } from '@/data/status'
import { STATIONS, type StationId } from '@/data/garage/radio'
import { audio } from '@/systems/audio'
import { sound } from '@/systems/sound'
import { backend, clientId, rpc, type GuestbookEntry } from '@/systems/backend'
import { PHOTOS } from '@/data/photos'
import { ARCADE, playHref } from '@/data/arcade'
import { L, isEn } from '@/systems/i18n'
import { STICKER_BOOK, mountStickerToasts, seoulDay, stickers } from '@/systems/stickers'

/** A diary entry's title in the visitor's language. */
const diaryTitle = (d: { title: string; titleEn?: string }): string => (isEn && d.titleEn ? d.titleEn : d.title)

export interface MinihompyOptions {
  /** Open a thing in the room, the same as touching it. */
  readonly openThing: (id: string) => void
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const VISIT_KEY = 'eungarage:visit-counted'
/** The stations with music on them, in dial order. */
const MUSIC: readonly StationId[] = ['garage', 'night']
/** The top bar: these stay; the rest go under MORE. */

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

const kindEn: Record<string, string> = { '공지사항': 'Notice', '업데이트': 'Update', '개발 진행': 'Progress', '캐릭터 제작': 'Characters' }

/** A strip of the last 14 days, stamped where this browser came by. */
function stampStrip(): string {
  const have = new Set(stickers.stamps())
  const days: string[] = []
  const now = Date.now()
  for (let i = 13; i >= 0; i--) days.push(seoulDay(new Date(now - i * 86_400_000)))
  return days.map((d) => `<li class="${have.has(d) ? 'is-stamped' : ''}" title="${d}"><span>${Number(d.slice(8))}</span></li>`).join('')
}

function stickerGrid(): string {
  const owned = stickers.owned()
  return STICKER_BOOK.map((s) => {
    const got = owned[s.id]
    return `<li class="mh-st${got ? ' is-got' : ''}" style="--tint:${s.tint}">
      <span class="mh-st__s" aria-hidden="true">${got ? s.glyph : '?'}</span>
      <b>${got ? esc(s.name()) : L('아직 못 찾았어요', 'Not found yet')}</b>
      <small>${got ? `${dot(got)}` : esc(s.how())}</small></li>`
  }).join('')
}

function html(): string {
  const who = crewOfTheDay()
  const mood = MOODS[STATUS.mood]
  const en = isEn
  const works = PROJECTS.map((p) => {
    const cover = coverOf(p)
    return `<li class="mh-game"><a href="${workHref(p.id)}">
      ${cover ? `<img src="${esc(cover)}" alt="" loading="lazy" decoding="async">` : '<span class="mh-game__blank" aria-hidden="true"></span>'}
      <span class="mh-game__text"><b>${esc(p.title)}</b><span>${esc(en ? p.tagline : p.taglineKo)}</span><em>${esc(STATE_LABEL[p.releaseState] ?? '')}</em></span></a></li>`
  }).join('')
  const diaryLi = (d: typeof DIARY[number]): string => `<li><a href="/diary.html#${esc(d.id)}"><time datetime="${d.date}">${dot(d.date)}</time><span>${esc(diaryTitle(d))}</span></a></li>`
  const diary = latestDiary(5).map(diaryLi).join('')
  const notices = latestDiary(99).filter((d) => d.kind === '공지사항').slice(0, 3).map(diaryLi).join('')
  const updates = latestDiary(99).filter((d) => d.kind === '업데이트').slice(0, 2).map((d) => `<li><a href="/diary.html#${esc(d.id)}"><span class="mh-tag">${en ? kindEn[d.kind] ?? d.kind : d.kind}</span><span>${esc(diaryTitle(d))}</span></a></li>`).join('')
  const crew = CHARACTERS.map((c) => `<li><a href="/crew.html#${c.id}"><img src="${esc(c.art.portrait ?? c.art.front)}" alt="" width="72" height="72" loading="lazy" decoding="async"><b>${esc(en ? c.name : c.nameKo)}</b><small>${esc((en ? c.role : c.roleKo) ?? '')}</small></a></li>`).join('')
  // A real album page, not the game covers again (they are in GAMES above):
  // the crew, the garage at night and a screen from three of the games.
  const pick = ['crew-overview', 'garage-entrance', ...['lunai', 'liminal', 'wormup'].map((id) => PHOTOS.find((ph) => ph.album === 'games' && ph.href === `/works/${id}.html`)?.id)]
  const photos = pick.map((id) => PHOTOS.find((ph) => ph.id === id)).filter((ph): ph is (typeof PHOTOS)[number] => !!ph)
    .map((ph) => `<li><a class="v2-polaroid" href="/photo.html#${esc(ph.id)}"><img src="${esc(ph.thumb)}" alt="${esc(en ? ph.titleEn : ph.title)}" loading="lazy" decoding="async"><span class="mh-photo__cap">${esc(en ? ph.titleEn : ph.title)}</span></a></li>`).join('')
  // The arcade's seven, each with the crew member it belongs to: one press
  // and the game is open in the garage.
  const arcade = ARCADE.filter((g) => g.where === 'arcade').map((g) => {
    const c = CHARACTERS.find((k) => k.id === g.who)
    return `<li><a href="${playHref(g.id)}">${c ? `<img src="${esc(c.art.portrait ?? c.art.front)}" alt="" width="40" height="40" loading="lazy" decoding="async">` : ''}<span><b>${esc(g.title)}</b><small>${esc(g.tag)} · ${L(`${g.seconds}초`, `${g.seconds}s`)}</small></span></a></li>`
  }).join('')
  const nStickers = Object.keys(stickers.owned()).length
  return `
  <div class="mh__grid">
    <aside class="mh-profile mh-card" aria-labelledby="mh-name">
      <h2 class="mh-profile__name" id="mh-name">EUNGARAGE <span aria-hidden="true">♡</span></h2>
      <p class="mh-profile__tag">Little Garage, Big Worlds.</p>
      <figure class="mh-profile__photo">${document.documentElement.dataset['entrance'] === 'v2'
        ? `<img src="/assets/images/minihompy/profile_crew_v3.webp" alt="${L('밤의 차고 앞에 모인 크루 여섯 — 가운데 모모', 'The six crew in front of the garage at night — MOMO in the middle')}" width="480" height="348" decoding="async">`
        : `<img src="/assets/images/minihompy/profile_shutter.webp" alt="${L('은가라지 셔터 앞', 'In front of the garage shutter')}" width="480" height="423" decoding="async">`}</figure>
      <p class="mh-profile__intro">${L('여섯 크루가 사는 작은 차고. 낮에는 평범한 차고, 밤에는 게임 세계를 만드는 곳이에요.', 'A little garage where six crew live. A plain garage by day; by night, where game worlds get made.')}</p>
      <section class="mh-today" aria-labelledby="mh-today-h">
        <h3 id="mh-today-h" class="mh-chip mh-chip--pink">TODAY IS.. <span aria-hidden="true">${mood.emoji}</span> ${esc(en ? mood.labelEn : mood.label)}</h3>
        <p class="mh-today__msg">${esc(en ? STATUS.messageEn : STATUS.message)}</p>
        <p class="mh-today__line"><img src="${esc(who.art.portrait ?? who.art.front)}" alt="" width="40" height="40" loading="lazy"><span><b>${esc(en ? who.name : who.nameKo)}</b> “${esc((en ? who.lineEn : who.line) ?? '')}”</span></p>
        <time class="mh-today__date" datetime="${STATUS.date}">${L('적은 날', 'Written')} ${dot(STATUS.date)}</time>
      </section>
      <p class="mh-visits" data-mh-visits hidden></p>
      <section class="mh-bgm" aria-labelledby="mh-bgm-h">
        <h3 id="mh-bgm-h" class="mh-chip mh-chip--mint">BGM <span aria-hidden="true">♫</span></h3>
        <div class="mh-bgm__row">
          <span class="mh-bgm__tape" aria-hidden="true"><i></i><i></i></span>
          <button type="button" class="mh-bgm__btn" data-mh-bgm="play" aria-pressed="false">▶</button>
          <p class="mh-bgm__now" data-mh-bgm-now aria-live="polite">${L('소리 꺼짐', 'Sound off')}</p>
          <button type="button" class="mh-bgm__btn" data-mh-bgm="next" aria-label="${L('다음 곡', 'Next')}">⏭</button>
        </div>
        <p class="mh-bgm__note">${L('누르기 전에는 아무 소리도 나지 않아요.', 'Nothing plays until you press it.')} <a href="/radio.html">${L('라디오 전체 듣기 →', 'Full radio →')}</a></p>
      </section>
    </aside>
    <div class="mh-stage">
      <div class="mh-stage__room">
        <div class="mh-slot" data-mh-slot></div>
        <button type="button" class="mh-stage__big" data-mh-big aria-pressed="false">⤢ ${L('크게 보기', 'Full view')}</button>
      </div>
      <p class="mh-stage__hint">${L('크루를 눌러 말을 걸고, 가구를 눌러 보세요. 휴대폰은 좌우로 밀어 차고를 둘러봐요.', 'Tap the crew to talk and the furniture to look. On a phone, swipe sideways to look around.')}</p>
      <div class="mh-under">
      <section class="mh-card mh-notice" aria-labelledby="mh-notice-h">
        <h3 id="mh-notice-h" class="mh-chip mh-chip--yellow">📌 ${L('공지', 'NOTICE')}</h3>
        <ul class="mh-list mh-list--tight">${notices}</ul>
        <a class="mh-more mh-more--small" href="/diary.html?kind=notice">${L('공지 전체 →', 'All notices →')}</a>
      </section>
        <section class="mh-card mh-updates" aria-labelledby="mh-up-h">
        <h3 id="mh-up-h" class="mh-chip mh-chip--sky">✨ ${L('업데이트 소식', 'UPDATES')}</h3>
        <ul class="mh-list mh-list--tight">${updates}</ul>
      </section>
        <section class="mh-card mh-stickers" aria-labelledby="mh-st-h">
        <h3 id="mh-st-h" class="mh-chip mh-chip--lav">🎀 ${L('스티커북', 'STICKER BOOK')}</h3>
        <button type="button" class="mh-stickers__open" data-mh-stickers aria-haspopup="dialog">
          <span class="mh-stickers__row" aria-hidden="true">${STICKER_BOOK.slice(0, 5).map((s) => `<i style="--tint:${s.tint}">${stickers.has(s.id) ? s.glyph : '·'}</i>`).join('')}</span>
          <span data-mh-st-count>${L(`${nStickers} / ${STICKER_BOOK.length} 모았어요`, `${nStickers} / ${STICKER_BOOK.length} collected`)}</span>
        </button>
      </section>
        <section class="mh-card mh-stamps" aria-labelledby="mh-stamp-h">
        <h3 id="mh-stamp-h" class="mh-chip mh-chip--pink">💮 ${L('방문 도장', 'VISIT STAMPS')}</h3>
        <ol class="mh-stamps__days" data-mh-stamps aria-label="${L('최근 14일', 'The last 14 days')}">${stampStrip()}</ol>
        <p class="mh-stamps__note">${L('들른 날에 도장이 찍혀요. 빠진 날이 있어도 괜찮아요.', 'A stamp for each day you drop by. Missing days is fine.')}</p>
      </section>
      </div>
    </div>
    <nav class="mh-quick" aria-label="${L('바로 가기', 'Shortcuts')}">
      <a class="mh-quick__tab mh-quick__tab--sky" href="/works.html"><span aria-hidden="true">🎮</span><b>${L('게임 작품관', 'Our Games')}</b><small>GAMES</small></a>
      <a class="mh-quick__tab mh-quick__tab--lav" href="/arcade.html"><span aria-hidden="true">🕹️</span><b>${L('미니게임룸', 'Mini Games')}</b><small>ARCADE</small></a>
      <a class="mh-quick__tab mh-quick__tab--yellow" href="/stars.html"><span aria-hidden="true">⭐</span><b>${L('별빛 서버', 'Starlight')}</b><small>STARS</small></a>
      <a class="mh-quick__tab mh-quick__tab--pink" href="/guestbook.html"><span aria-hidden="true">💌</span><b>${L('방명록', 'Guestbook')}</b><small>GUESTBOOK</small></a>
      <button type="button" class="mh-quick__tab mh-quick__tab--mint" data-mh-open="radio"><span aria-hidden="true">📻</span><b>${L('라디오', 'Radio')}</b><small>RADIO</small></button>
      <button type="button" class="mh-quick__tab mh-quick__tab--sky" data-mh-open="pc"><span aria-hidden="true">💻</span><b>${L('차고 PC', 'Garage PC')}</b><small>PLAY</small></button>
      <a class="mh-quick__tab mh-quick__tab--cream" href="/stars.html#adopt"><span aria-hidden="true">🌟</span><b>${L('후원하기', 'Support us')}</b><small>${L('준비 중', 'SOON')}</small></a>
    </nav>
  </div>
  <div class="mh-cards">
    <section class="mh-card mh-games" aria-labelledby="mh-games-h">
      <h3 id="mh-games-h" class="mh-chip mh-chip--sky">🎮 ${L('주요 게임', 'GAMES')}</h3>
      <ul class="mh-games__list" data-mh-games>${works}</ul>
      <a class="mh-more" href="/works.html">${L('전체 보기 →', 'All games →')}</a>
    </section>
    <section class="mh-card mh-diary" aria-labelledby="mh-diary-h">
      <h3 id="mh-diary-h" class="mh-chip mh-chip--yellow">✎ ${L('최신 개발일지', 'DEV DIARY')}</h3>
      <ul class="mh-list">${diary}</ul>
      <a class="mh-more" href="/diary.html">${L('더 보기 →', 'More →')}</a>
    </section>
    <section class="mh-card mh-crew" aria-labelledby="mh-crew-h">
      <h3 id="mh-crew-h" class="mh-chip mh-chip--mint">✿ ${L('크루 소개', 'THE CREW')}</h3>
      <ul class="mh-crew__list">${crew}</ul>
    </section>
    <section class="mh-card mh-guest" aria-labelledby="mh-guest-h">
      <h3 id="mh-guest-h" class="mh-chip mh-chip--pink">✉ ${L('최신 방명록', 'GUESTBOOK')}</h3>
      <ul class="mh-list" data-mh-guest><li class="mh-list__empty">${backend.configured ? L('불러오는 중…', 'Loading…') : L('방명록은 서버 연결 후 열려요. (준비 중)', 'The guestbook opens once the server is connected. (Coming soon)')}</li></ul>
      <a class="mh-more mh-more--post" href="/guestbook.html"><span aria-hidden="true">💌</span> ${L('우편함에 편지 남기기 →', 'Leave a letter →')}</a>
    </section>
    <section class="mh-card mh-photo" aria-labelledby="mh-photo-h">
      <h3 id="mh-photo-h" class="mh-chip mh-chip--lav">📷 ${L('사진첩', 'PHOTOS')}</h3>
      <ul class="mh-photo__list">${photos}</ul>
      <a class="mh-more" href="/photo.html">${L('앨범 열기 →', 'Open album →')}</a>
    </section>
    <section class="mh-card mh-arcade" aria-labelledby="mh-arcade-h">
      <h3 id="mh-arcade-h" class="mh-chip mh-chip--lav">🕹️ ${L('미니게임룸', 'MINI GAMES')}</h3>
      <ul class="mh-arcade__list">${arcade}</ul>
      <a class="mh-more" href="/arcade.html">${L('게임 7개 모두 보기 →', 'All seven games →')}</a>
    </section>
  </div>
  <dialog class="mh-book" data-mh-book aria-labelledby="mh-book-h">
    <div class="mh-book__inner">
      <h2 id="mh-book-h">🎀 ${L('나의 스티커북', 'My sticker book')}</h2>
      <p class="mh-book__note">${L('이 브라우저에만 저장돼요. 설정에서 지울 수 있어요.', 'Saved in this browser only. You can clear it in Settings.')}</p>
      <ul class="mh-book__grid" data-mh-book-grid>${stickerGrid()}</ul>
      <form method="dialog"><button class="mh-book__close" type="submit">${L('닫기', 'Close')}</button></form>
    </div>
  </dialog>
  <footer class="mh-foot">
    <a href="/studio.html">Studio</a><a href="/support.html">Support</a><a href="/press.html">Press</a><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a>
    <a href="mailto:eungarage@gmail.com">eungarage@gmail.com</a>
  </footer>`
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
  root.setAttribute('aria-label', L('EUNGARAGE 미니홈피', 'EUNGARAGE minihompy'))
  root.innerHTML = html()
  home.insertBefore(root, marker)
  root.querySelector('[data-mh-slot]')!.append(garage)
  garage.dataset['orientationLock'] = 'landscape'
  document.documentElement.classList.add('is-minihompy')
  const unfold = foldNav()
  // A sticker pressed onto the page (the sound follows the sound switch and the effects knob).
  const offToasts = mountStickerToasts(() => audio.play('sticker_stick', 0.45))
  // Today's stamp, and the shutter sticker — once the visitor is actually in
  // (the minihompy is built behind the entrance before the shutter opens).
  const comeIn = (): void => {
    // A new stamp today: a soft ding (the first visit of the day only).
    if (stickers.stampToday()) audio.play('notify', 0.3)
    stickers.award('shutter')
  }
  let inObs: MutationObserver | null = null
  if (document.body.classList.contains('is-inside')) comeIn()
  else {
    inObs = new MutationObserver(() => {
      if (!document.body.classList.contains('is-inside')) return
      inObs?.disconnect()
      inObs = null
      comeIn()
      repaintStickers()
    })
    inObs.observe(document.body, { attributes: true, attributeFilter: ['class'] })
  }
  const book = root.querySelector<HTMLDialogElement>('[data-mh-book]')!
  const repaintStickers = (): void => {
    root.querySelector('[data-mh-book-grid]')!.innerHTML = stickerGrid()
    root.querySelector('[data-mh-stamps]')!.innerHTML = stampStrip()
    const n = Object.keys(stickers.owned()).length
    root.querySelector('[data-mh-st-count]')!.textContent = L(`${n} / ${STICKER_BOOK.length} 모았어요`, `${n} / ${STICKER_BOOK.length} collected`)
  }
  repaintStickers()
  window.addEventListener('eungarage:sticker', repaintStickers)

  // ── BGM: the site's sound switch and the garage radio ──
  const now = root.querySelector<HTMLElement>('[data-mh-bgm-now]')!
  const play = root.querySelector<HTMLButtonElement>('[data-mh-bgm="play"]')!
  const paint = (): void => {
    const on = sound.enabled
    play.textContent = on ? '⏸' : '▶'
    play.setAttribute('aria-pressed', String(on))
    play.setAttribute('aria-label', on ? L('소리 끄기', 'Sound off') : L('소리 켜기', 'Sound on'))
    const st = audio.radioOn ? STATIONS.find((s) => s.id === audio.station) : STATIONS[0]
    now.textContent = on ? `♪ ${st ? `${st.name} ${st.freq}` : 'GARAGE 88.1'}` : L('소리 꺼짐', 'Sound off')
    root.classList.toggle('is-bgm', on)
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
    if (t.closest('[data-mh-stickers]')) {
      repaintStickers()
      audio.play('ui_open', 0.35)
      if (typeof book.showModal === 'function') book.showModal()
      else book.setAttribute('open', '')
      return
    }
    if (t.closest('[data-mh-big]')) {
      const big = root.classList.toggle('mh--big')
      t.closest('[data-mh-big]')!.setAttribute('aria-pressed', String(big))
      t.closest('[data-mh-big]')!.textContent = big ? `✕ ${L('작게 보기', 'Back')}` : `⤢ ${L('크게 보기', 'Full view')}`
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
      visits.innerHTML = `<span>TODAY <b>${Number(r.today).toLocaleString(isEn ? 'en-US' : 'ko-KR')}</b></span><span>TOTAL <b>${Number(r.total).toLocaleString(isEn ? 'en-US' : 'ko-KR')}</b></span>`
      visits.hidden = false
    }).catch(() => { /* no number rather than a wrong one */ })
    const guest = root.querySelector<HTMLElement>('[data-mh-guest]')!
    void rpc<GuestbookEntry[]>('guestbook_list', { p_limit: 4 }).then((rows) => {
      if (gone) return
      guest.innerHTML = rows.length
        ? rows.map((g) => `<li><span class="mh-guest__nick">${esc(g.nickname)}</span><span>${esc(g.message)}</span></li>`).join('')
        : `<li class="mh-list__empty">${L('아직 남겨진 편지가 없어요. 첫 편지를 남겨 주세요!', 'No letters yet. Be the first!')}</li>`
    }).catch(() => {
      if (!gone) guest.innerHTML = `<li class="mh-list__empty">${L('방명록을 불러오지 못했어요.', "Couldn't load the guestbook.")}</li>`
    })
  }

  // What the studio wrote on the admin page, over the built-in copy: today's
  // mood and line, and the newest notices and updates.
  if (backend.configured) {
    void import('@/systems/content').then(async (c) => {
      const [status, notices, updates] = await Promise.all([c.fetchStatus(), c.fetchNotices(3), c.fetchUpdates(2)])
      if (gone) return
      if (status) {
        const m = MOODS[status.mood]
        const chip = root.querySelector('#mh-today-h')
        if (chip && m) chip.innerHTML = `TODAY IS.. <span aria-hidden="true">${m.emoji}</span> ${esc(isEn ? m.labelEn : m.label)}`
        const msg = root.querySelector('.mh-today__msg')
        if (msg) msg.textContent = c.pick(status.message, status.message_en)
        const when = root.querySelector<HTMLTimeElement>('.mh-today__date')
        if (when) { when.dateTime = status.day; when.textContent = dot(status.day) }
      }
      const li = (p: { title: string; title_en: string | null; post_date: string; link: string | null }, tag?: string): string =>
        `<li><a href="${esc(p.link ?? '/diary.html')}">${tag ? `<span class="mh-tag">${tag}</span>` : `<time datetime="${p.post_date}">${dot(p.post_date)}</time>`}<span>${esc(c.pick(p.title, p.title_en))}</span></a></li>`
      if (notices.length) {
        for (const ul of root.querySelectorAll('.mh-notice ul, .mh-notices ul')) {
          const keep = [...ul.children].slice(0, Math.max(0, 3 - notices.length)).map((e) => e.outerHTML).join('')
          ul.innerHTML = notices.map((p) => li(p)).join('') + keep
        }
      }
      if (updates.length) {
        const ul = root.querySelector('.mh-updates ul')
        if (ul) ul.innerHTML = updates.map((p) => li(p, L('업데이트', 'Update'))).join('') + [...ul.children].slice(0, Math.max(0, 2 - updates.length)).map((e) => e.outerHTML).join('')
      }
    }).catch(() => { /* the built-in copy stays */ })
  }

  return () => {
    gone = true
    inObs?.disconnect()
    offToasts()
    window.removeEventListener('eungarage:sticker', repaintStickers)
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
