/**
 * STARS (EUNGARAGE 2.0): the starlight server's page — a night sky where the
 * people who support the studio are stars.
 *
 * The parts, each in its own file:
 *   - src/ui/starsView.ts   the view (pan, zoom, flight) as plain numbers
 *   - src/ui/starsWorld.ts  the sky painted in world units, one seed for all
 *   - src/ui/starsData.ts   codes, search, links, what the server sends
 *   - src/ui/starsSource.ts where stars come from (server / off / dev demo)
 *   - src/ui/starsPhoto.ts  "사진 저장" as a PNG with the 2.0 mark
 *   - src/ui/starsAdopt.ts  "응원의 별 달기": look only, not open yet
 *
 * Stars are drawn at the server's positions on one fixed sky, so every
 * visitor sees the same stars among the same neighbours. With no server the
 * sky is still the sky to look round, and the page says so; nothing that is
 * not real is drawn as a person.
 */
import { esc } from '@/render/pages'
import { motion } from '@/systems/motion'
import { fmtDate, L } from '@/systems/i18n'
import { friendly, type SkyStar } from '@/systems/backend'
import {
  clampView, flyAt, flyDuration, fromUnit, HOME, HORIZON, inView, keyView, LOW, panBy, pinch, SKY, toScreen, viewOn, viewString, zoomAt, ZOOM,
  type Box, type Point, type View,
} from '@/ui/starsView'
import { normalizeQuery, readArrival, readDeepLink, searchStars, shareUrl, starsOfDay, withStar, NAME_MAX, type Arrival } from '@/ui/starsData'
import { offSource, pickSource, type StarSource } from '@/ui/starsSource'
import { colourHex, colourName, gradeRadius, stickerSvg } from '@/ui/starsStyles'
import { drawWorld, hasBackdrop, loadBackdrop, makeDecor, PAINTED_FIELD_END } from '@/ui/starsWorld'
import { savePhoto } from '@/ui/starsPhoto'
import { mountAdopt } from '@/ui/starsAdopt'
import { audio, LOOPS } from '@/systems/audio'

type Status = 'loading' | 'ready' | 'empty' | 'off' | 'error'

const REPORT_REASONS: readonly (readonly [string, string, string])[] = [
  ['name', '이름이나 메시지가 불쾌해요', 'The name or message is hurtful'],
  ['private', '개인정보가 들어 있어요', 'It contains personal information'],
  ['spam', '광고나 스팸이에요', 'It is an ad or spam'],
  ['other', '다른 이유예요', 'Something else'],
]

const kindLabel = (s: SkyStar, demo: boolean): string =>
  demo ? L('테스트 별 · 데모 데이터', 'Test star · demo data') : s.kind === 'event' ? L('운영자 이벤트 별', 'Event star') : L('응원의 별', 'Supporter star')

function template(arrival: Arrival): string {
  const back = arrival === 'archive'
    ? `<a class="sky-pill sky-back" href="/index.html#archive"><span aria-hidden="true">←</span> ${L('비밀 창고로', 'Back to the archive')}</a>`
    : `<a class="sky-pill sky-back" href="/index.html#garage"><span aria-hidden="true">←</span> ${L('차고로 돌아가기', 'Back to the garage')}</a>`
  return `
  <section class="sky-frame" data-sky-frame data-sky-state="loading" tabindex="0" aria-label="${L('별빛 서버의 밤하늘', 'The starlight server’s night sky')}" aria-describedby="sky-help">
    <div class="sky-stage" data-sky-stage>
      <canvas class="sky-world" data-sky-world aria-hidden="true"></canvas>
      <canvas class="sky-canvas" data-sky-canvas aria-hidden="true"></canvas>
      <ul class="sky-stars" data-sky-stars aria-label="${L('하늘의 기념 별', 'Keepsake stars in the sky')}"></ul>
    </div>
    <span class="sky-iris" aria-hidden="true"></span>
    ${back}
    <div class="sky-zoom" role="group" aria-label="${L('확대와 축소', 'Zoom')}">
      <button type="button" data-sky-zoom="in" aria-label="${L('확대', 'Zoom in')}">+</button>
      <button type="button" data-sky-zoom="out" aria-label="${L('축소', 'Zoom out')}">−</button>
      <button type="button" data-sky-zoom="home" aria-label="${L('처음 보기로', 'Reset view')}">⌂</button>
    </div>
    <p class="sky-hint" id="sky-help">${L('끌어서 둘러보고, 휠·두 손가락·＋－로 확대해요. 키보드는 화살표로 이동, ＋/－로 확대, 0으로 처음으로.', 'Drag to look around; zoom with the wheel, two fingers or ＋/－. Keys: arrows move, ＋/－ zoom, 0 resets.')}</p>
    <p class="sky-toast" data-sky-toast role="status" aria-live="polite"></p>
    <button type="button" class="sky-pill sky-snap" data-sky-save><span aria-hidden="true">📷</span> ${L('지금 하늘 사진 저장', 'Save this view')}</button>
  </section>
  <aside class="sky-side" aria-label="${L('별빛 서버', 'Starlight server')}">
    <p class="sky-demo" data-sky-demo hidden>${L('테스트 별 — 개발 서버의 데모 데이터예요. 실제 후원자가 아니에요.', 'Test stars — demo data on the development server. Not real supporters.')}</p>
    <div class="sky-status" data-sky-status role="status"><span data-sky-status-text>${L('별빛 서버에서 별을 불러오는 중…', 'Loading stars from the starlight server…')}</span></div>
    <article class="sky-card" data-sky-card aria-live="polite"></article>
    <form class="sky-search" data-sky-search role="search">
      <label for="sky-q">${L('별 찾기', 'Find a star')}</label>
      <div class="sky-search__row">
        <input id="sky-q" name="q" maxlength="${NAME_MAX + 6}" placeholder="${L('별 이름 또는 STAR-코드', 'Star name or STAR-code')}" autocomplete="off" enterkeyhint="search">
        <button type="submit" class="sky-btn sky-btn--pink">${L('찾기', 'Find')}</button>
      </div>
    </form>
    <ul class="sky-results" data-sky-results aria-live="polite"></ul>
  </aside>
  <section class="sky-today" aria-labelledby="sky-today-h">
    <h2 id="sky-today-h" class="sky-chip sky-chip--lav">${L('오늘 뜬 별', 'Today’s stars')}</h2>
    <p class="sky-today__note" data-sky-today-note></p>
    <ul class="sky-today__list" data-sky-today></ul>
  </section>
  <section class="sky-adopt" id="adopt" data-sky-adopt aria-labelledby="sky-adopt-h"></section>
  <section class="sky-about" aria-labelledby="sky-about-h">
    <h2 id="sky-about-h" class="sky-chip sky-chip--mint">${L('별에 대해', 'About these stars')}</h2>
    <ul>
      <li>${L('여기 있는 별은 EUNGARAGE 사이트 안의 <b>가상 기념 별</b>이에요. 실제 하늘의 천체가 아니며, 천체의 이름이나 소유권과는 관계가 없어요.', 'These are <b>virtual keepsake stars</b> inside the EUNGARAGE site — not real celestial objects, and nothing to do with naming or owning one.')}</li>
      <li>${L('모든 방문자에게 같은 자리에 보여요. 별의 자리는 별빛 서버가 정해요.', 'Every visitor sees each star in the same place; the starlight server sets it.')}</li>
      <li>${L('후원으로 별을 다는 기능은 운영 정책과 결제 방식이 확정된 뒤에 열려요. 지금은 판매하지 않아요.', 'Hanging a star as support opens once the policy and payment are settled. Nothing is sold today.')}</li>
      <li>${L('별의 이름과 메시지는 공개에 동의한 내용만 보여요. 문제가 있는 별은 카드에서 신고할 수 있어요.', 'Only names and messages agreed to be public are shown. A star can be reported from its card.')}</li>
    </ul>
  </section>`
}

export function mountStars(): (() => void) | undefined {
  // The page's own host (other pages use data-stars as a count on other things).
  const host = document.querySelector<HTMLElement>('div.stars[data-stars]')
  if (!host) return undefined
  const arrival = readArrival(location.search)
  const wanted = readDeepLink(location.search, location.hash)
  host.innerHTML = template(arrival)
  host.dataset['ready'] = '1'

  const q = <T extends Element>(sel: string): T => host.querySelector<T>(sel)!
  const frame = q<HTMLElement>('[data-sky-frame]')
  const stage = q<HTMLElement>('[data-sky-stage]')
  const world = q<HTMLCanvasElement>('[data-sky-world]')
  const anim = q<HTMLCanvasElement>('[data-sky-canvas]')
  const layer = q<HTMLElement>('[data-sky-stars]')
  const card = q<HTMLElement>('[data-sky-card]')
  const statusEl = q<HTMLElement>('[data-sky-status]')
  const statusText = q<HTMLElement>('[data-sky-status-text]')
  const toast = q<HTMLElement>('[data-sky-toast]')
  const results = q<HTMLElement>('[data-sky-results]')
  const search = q<HTMLFormElement>('[data-sky-search]')
  const input = q<HTMLInputElement>('#sky-q')
  const today = q<HTMLElement>('[data-sky-today]')
  const todayNote = q<HTMLElement>('[data-sky-today-note]')

  const decor = makeDecor()
  const wctx = world.getContext('2d')
  let box: Box = { w: 1, h: 1 }
  let dpr = 1
  let view: View = HOME
  let stars: SkyStar[] = []
  const known = new Map<string, SkyStar>()
  let selected: SkyStar | null = null
  let source: StarSource = offSource
  let status: Status = 'loading'
  let gone = false
  let raf = 0
  let tween: { from: View; to: View; t0: number; ms: number; done?: () => void } | null = null
  let sky: { stop(): void; resize(): void } | null = null
  let toastTimer = 0
  const cleanups: (() => void)[] = []

  // ── drawing ──────────────────────────────────────────────────────────────
  const measure = (): void => {
    const r = stage.getBoundingClientRect()
    box = { w: Math.max(1, Math.round(r.width)), h: Math.max(1, Math.round(r.height)) }
    dpr = Math.min(2, Math.max(1, devicePixelRatio || 1))
    world.width = Math.round(box.w * dpr)
    world.height = Math.round(box.h * dpr)
    view = clampView(view, box)
  }

  const paint = (now: number): void => {
    raf = 0
    if (gone) return
    if (tween) {
      const t = tween.ms <= 0 ? 1 : (now - tween.t0) / tween.ms
      view = flyAt(tween.from, tween.to, Math.min(1, t), box)
      if (t >= 1) {
        view = tween.to
        const done = tween.done
        tween = null
        done?.()
      }
    }
    if (wctx) drawWorld(wctx, view, box, decor, dpr)
    const grow = Math.pow(view.z, 0.45)
    layer.style.setProperty('--k', grow.toFixed(3))
    frame.classList.toggle('is-close', view.z >= 2.2)
    for (const li of layer.children as HTMLCollectionOf<HTMLElement>) {
      const s = known.get(li.dataset['code'] ?? '')
      if (!s) continue
      const w = fromUnit(s.x, s.y)
      const p = toScreen(view, box, w.x, w.y)
      li.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`
    }
    // The drifting field (src/scenes/sky.ts) is behind the hills, not over them.
    const hz = toScreen(view, box, 0, (hasBackdrop() ? PAINTED_FIELD_END : HORIZON) * SKY.h).y
    anim.style.setProperty('--hz', `${Math.round(hz)}px`)
    frame.dataset['view'] = viewString(view)
    if (tween) schedule()
  }
  const schedule = (): void => {
    if (!raf && !gone) raf = requestAnimationFrame(paint)
  }
  // The painted sky: the big one only where the canvas is big enough to show it.
  loadBackdrop(Math.max(innerWidth, innerHeight) * (devicePixelRatio || 1) > 1400, schedule)
  // Through the telescope, the eyepiece's painted ring is the first thing seen.
  if (arrival !== 'menu') new Image().src = '/assets/images/stars/eyepiece_ring.webp'

  /** Stop a flight where it is (a drag, a new flight); the opening ends with it. */
  const stopTween = (): void => {
    tween = null
    delete frame.dataset['flying']
    frame.classList.remove('is-opening')
  }
  /** Move the view: at once, or as a flight. */
  const moveTo = (target: View, opts: { animate?: boolean; ms?: number; done?: () => void } = {}): void => {
    const to = clampView(target, box)
    stopTween()
    if (opts.animate === false || motion.reduced) {
      view = to
      schedule()
      opts.done?.()
      return
    }
    const done = opts.done
    tween = {
      from: view, to, t0: performance.now(), ms: opts.ms ?? flyDuration(view, to, box),
      done: () => {
        delete frame.dataset['flying']
        done?.()
      },
    }
    frame.dataset['flying'] = '1'
    schedule()
  }
  const setView = (v: View): void => {
    stopTween()
    view = clampView(v, box)
    schedule()
  }

  const say = (text: string): void => {
    toast.textContent = text
    toast.classList.add('is-on')
    clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => toast.classList.remove('is-on'), 2600)
  }

  // ── the stars ────────────────────────────────────────────────────────────
  const drawStars = (): void => {
    layer.innerHTML = stars.map((s) => `
      <li data-code="${esc(s.code)}" style="--c:${colourHex(s.color)};--r:${gradeRadius(s.grade)}">
        <button type="button" class="sky-star${s.kind === 'event' ? ' is-event' : ''}" data-star="${esc(s.code)}"
          aria-label="${esc(s.name)} — ${esc(s.code)}${s.kind === 'event' ? ` (${L('이벤트 별', 'event star')})` : ''}">
          <i aria-hidden="true"></i><b class="sky-star__name" aria-hidden="true">${esc(s.name)}</b>
        </button>
      </li>`).join('')
    schedule()
  }

  const markSelected = (): void => {
    for (const b of layer.querySelectorAll<HTMLElement>('.sky-star')) {
      const on = !!selected && b.dataset['star'] === selected.code
      b.classList.toggle('is-selected', on)
      if (on) b.setAttribute('aria-current', 'true')
      else b.removeAttribute('aria-current')
    }
  }

  const emptyCard = (): void => {
    card.classList.remove('is-star')
    card.innerHTML = `
      <p class="sky-card__empty"><span aria-hidden="true">✦</span> ${status === 'off'
        ? L('별빛 서버가 연결되면 응원의 별을 눌러 이름과 메시지를 볼 수 있어요.', 'Once the starlight server is connected, tap a supporter star to read its name and message.')
        : L('하늘의 별을 누르면 이름과 메시지, 별 코드가 여기에 보여요.', 'Tap a star in the sky to see its name, message and star code here.')}</p>`
  }

  const showCard = (s: SkyStar, focus: boolean): void => {
    const demo = source.mode === 'demo'
    card.classList.add('is-star')
    card.innerHTML = `
      <div class="sky-card__head">${stickerSvg('round', colourHex(s.color), 30)}<p class="sky-card__kind">${kindLabel(s, demo)}</p></div>
      <h2 id="sky-card-name" tabindex="-1">${esc(s.name)}</h2>
      ${s.message ? `<p class="sky-card__msg">${esc(s.message)}</p>` : ''}
      <dl class="sky-card__meta">
        <div><dt>${L('별 코드', 'Star code')}</dt><dd><code data-sky-code>${esc(s.code)}</code></dd></div>
        <div><dt>${L('뜬 날', 'Lit on')}</dt><dd><time datetime="${esc(s.created_at)}">${esc(fmtDate(s.created_at))}</time></dd></div>
        <div><dt>${L('색', 'Colour')}</dt><dd>${esc(colourName(s.color))}</dd></div>
      </dl>
      <div class="sky-card__actions">
        <button type="button" class="sky-btn sky-btn--pink" data-sky-share>${L('공유 링크 복사', 'Copy share link')}</button>
        <button type="button" class="sky-btn" data-sky-photo>${L('이 별 사진 저장', 'Save star photo')}</button>
        <button type="button" class="sky-btn" data-sky-go="${esc(s.code)}">${L('이 별로 가기', 'Go to star')}</button>
        <button type="button" class="sky-btn sky-btn--ghost" data-sky-close>${L('닫기', 'Close')}</button>
      </div>
      <p class="sky-card__link" data-sky-link hidden><label>${L('이 주소를 복사해 주세요', 'Copy this address')} <input readonly value="${esc(shareUrl(location.origin, s.code))}"></label></p>
      <details class="sky-report" data-sky-report>
        <summary>${L('이 별 신고하기', 'Report this star')}</summary>
        <form data-sky-report-form>
          <fieldset><legend>${L('어떤 점이 문제인가요?', 'What is wrong?')}</legend>
            ${REPORT_REASONS.map(([id, ko, en], i) => `<label><input type="radio" name="reason" value="${id}"${i === 0 ? ' checked' : ''}> ${L(ko, en)}</label>`).join('')}
          </fieldset>
          <button type="submit" class="sky-btn">${L('신고 보내기', 'Send report')}</button>
          <p class="sky-report__msg" data-sky-report-msg role="status"></p>
        </form>
      </details>`
    if (focus) {
      card.querySelector<HTMLElement>('#sky-card-name')?.focus({ preventScroll: true })
      // On a narrow screen the card is under the sky: bring it up if it is not in sight.
      const r = card.getBoundingClientRect()
      if (r.top > innerHeight - 80) card.scrollIntoView({ block: 'nearest', behavior: motion.reduced ? 'auto' : 'smooth' })
    }
  }

  /** Open a star: its card, its place in the address, the view on it. */
  const open = (s: SkyStar, o: { fly?: boolean; focus?: boolean; instant?: boolean } = {}): void => {
    selected = s
    known.set(s.code, s)
    markSelected()
    showCard(s, o.focus ?? true)
    frame.dataset['selected'] = s.code
    history.replaceState(history.state, '', withStar(location.href, s.code))
    if (o.fly !== false) moveTo(viewOn(s, box, Math.max(view.z, ZOOM.focus)), { animate: !o.instant })
  }
  const close = (): void => {
    if (!selected) return
    const was = selected.code
    selected = null
    markSelected()
    emptyCard()
    delete frame.dataset['selected']
    history.replaceState(history.state, '', withStar(location.href, null))
    layer.querySelector<HTMLElement>(`[data-star="${CSS.escape(was)}"]`)?.focus({ preventScroll: true })
  }
  const go = (code: string): void => {
    const s = known.get(code)
    if (s) open(s)
  }

  // ── status, today, load ──────────────────────────────────────────────────
  const setStatus = (st: Status, text: string, retry = false): void => {
    status = st
    frame.dataset['skyState'] = st
    statusEl.dataset['state'] = st
    statusText.textContent = text
    statusEl.querySelector('[data-sky-retry]')?.remove()
    if (retry) statusEl.insertAdjacentHTML('beforeend', ` <button type="button" class="sky-btn sky-btn--pink" data-sky-retry>${L('다시 시도', 'Try again')}</button>`)
    const off = st === 'off'
    input.disabled = off
    search.querySelector<HTMLButtonElement>('button')!.disabled = off
    input.placeholder = off ? L('서버 연결 뒤에 찾을 수 있어요', 'Search opens with the server') : L('별 이름 또는 STAR-코드', 'Star name or STAR-code')
  }

  const drawToday = (): void => {
    if (status === 'off') {
      todayNote.textContent = L('별빛 서버 연결 준비 중이에요. 서버가 열리면 새로 뜬 별이 여기에 보여요.', 'The starlight server is not connected yet. New stars will show here once it is.')
      today.innerHTML = ''
      return
    }
    if (status === 'error') {
      todayNote.textContent = L('별을 불러오지 못했어요.', 'Could not load the stars.')
      today.innerHTML = ''
      return
    }
    const d = starsOfDay(stars, new Date())
    const list = d.today.length ? d.today : d.recent
    todayNote.textContent = !stars.length
      ? L('아직 뜬 별이 없어요. 첫 별이 뜨면 여기에 보여요.', 'No stars yet. The first one will show here.')
      : d.today.length ? L(`오늘 새로 뜬 별 ${d.today.length}개`, `${d.today.length} new today`) : L('오늘은 아직 새 별이 없어요 · 최근에 뜬 별', 'No new stars today · recent ones')
    today.innerHTML = list.map((s) => `
      <li><button type="button" class="sky-sticker" data-sky-go="${esc(s.code)}">
        ${stickerSvg('round', colourHex(s.color), 26)}<b>${esc(s.name)}</b><span>${esc(fmtDate(s.created_at))}</span>
      </button></li>`).join('')
  }

  const load = async (): Promise<void> => {
    setStatus('loading', L('별빛 서버에서 별을 불러오는 중…', 'Loading stars from the starlight server…'))
    if (source.mode === 'off') {
      setStatus('off', L('별빛 서버는 아직 연결 전이에요. 하늘은 마음껏 둘러볼 수 있어요. 후원자 별은 서버가 열리면 여기에 떠요.', 'The starlight server is not connected yet. The sky is yours to look round; supporter stars will appear once it opens.'))
      emptyCard()
      drawToday()
      return
    }
    try {
      const list = await source.list()
      if (gone) return
      stars = list
      for (const s of list) known.set(s.code, s)
      drawStars()
      setStatus(list.length ? 'ready' : 'empty', list.length
        ? L(`지금 하늘에 기념 별 ${list.length}개가 떠 있어요.`, `${list.length} keepsake stars are in the sky.`)
        : L('아직 하늘에 기념 별이 없어요. 첫 별이 뜨면 여기에 보여요.', 'No keepsake stars yet. The first will appear here.'))
      if (!selected) emptyCard()
      drawToday()
      if (wanted && !selected) {
        let s = known.get(wanted)
        if (!s) {
          try { s = (await source.find(wanted)).find((x) => x.code === wanted) } catch { s = undefined }
        }
        if (gone) return
        if (s) {
          // Straight onto it: no flight from somewhere else.
          stopTween()
          open(s, { instant: true, focus: false })
        } else {
          say(L(`${wanted} 별을 찾지 못했어요. 숨겨졌거나 주소가 틀렸을 수 있어요.`, `Could not find ${wanted}. It may be hidden, or the link is wrong.`))
        }
      }
    } catch (e) {
      if (gone) return
      setStatus('error', `${friendly(e)} ${L('하늘은 그대로 둘러볼 수 있어요.', 'You can still look round the sky.')}`, true)
      emptyCard()
      drawToday()
    }
  }

  // ── search ───────────────────────────────────────────────────────────────
  const showResults = (found: readonly SkyStar[], empty: string): void => {
    for (const s of found) known.set(s.code, s)
    results.innerHTML = found.length
      ? found.map((s) => `<li><button type="button" class="sky-result" data-sky-go="${esc(s.code)}">
          ${stickerSvg('round', colourHex(s.color), 20)}<b>${esc(s.name)}</b><code>${esc(s.code)}</code><span aria-hidden="true">${L('가기 →', 'Go →')}</span></button></li>`).join('')
      : `<li class="sky-results__none">${esc(empty)}</li>`
  }
  const onSearch = async (e: SubmitEvent): Promise<void> => {
    e.preventDefault()
    const query = normalizeQuery(input.value)
    if (query.kind === 'empty') {
      showResults([], L('별 이름이나 STAR-코드를 적어 주세요.', 'Type a star name or a STAR-code.'))
      return
    }
    results.setAttribute('aria-busy', 'true')
    let found: SkyStar[]
    try {
      found = await source.find(input.value)
    } catch (err) {
      // The server did not answer: what is already in the sky still counts.
      found = searchStars(stars, input.value)
      if (!found.length) {
        results.removeAttribute('aria-busy')
        showResults([], friendly(err))
        return
      }
    }
    results.removeAttribute('aria-busy')
    if (gone) return
    showResults(found, L('그런 별은 아직 없어요.', 'No star by that name or code yet.'))
    if (found.length === 1) open(found[0]!)
  }
  let typing = 0
  const onType = (): void => {
    clearTimeout(typing)
    typing = window.setTimeout(() => {
      if (!stars.length) return
      if (!input.value.trim()) { results.innerHTML = ''; return }
      showResults(searchStars(stars, input.value, 8), L('그런 별은 아직 없어요.', 'No star by that name or code yet.'))
    }, 140)
  }

  // ── actions ──────────────────────────────────────────────────────────────
  const copy = async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.setAttribute('readonly', '')
      ta.style.cssText = 'position:fixed;left:-9999px;top:0'
      document.body.append(ta)
      ta.select()
      let ok = false
      try { ok = document.execCommand('copy') } catch { ok = false }
      ta.remove()
      return ok
    }
  }

  const photo = async (star: SkyStar | null): Promise<void> => {
    // A star's photo: the star in the middle, with a little of its sky round it.
    const v = star ? viewOn(star, box, 2.4) : view
    const name = await savePhoto({ view: v, box, decor, stars, selected: star, demo: source.mode === 'demo' })
    say(name ? L('사진을 저장했어요.', 'Photo saved.') : L('이 브라우저에서는 사진을 만들 수 없었어요.', 'This browser could not make the photo.'))
  }

  const report = async (form: HTMLFormElement): Promise<void> => {
    if (!selected) return
    const msg = form.querySelector<HTMLElement>('[data-sky-report-msg]')!
    const btn = form.querySelector<HTMLButtonElement>('button[type="submit"]')!
    const reason = String(new FormData(form).get('reason') ?? 'other')
    btn.disabled = true
    msg.textContent = L('보내는 중…', 'Sending…')
    try {
      await source.report(selected.code, reason)
      msg.textContent = source.mode === 'demo'
        ? L('고마워요! (테스트 별이라 실제로는 보내지 않았어요.)', 'Thank you! (Test star: nothing was really sent.)')
        : L('알려 주셔서 고마워요. 운영자가 살펴볼게요.', 'Thank you for telling us. The operators will take a look.')
      msg.dataset['ok'] = '1'
    } catch (e) {
      msg.textContent = friendly(e)
      btn.disabled = false
    }
  }

  const onClick = (e: MouseEvent): void => {
    const t = e.target as HTMLElement
    // The night air under the sky, from the first touch (and only if sound is on).
    if (!nightOn) { nightOn = true; audio.unlock(); audio.loop('night', LOOPS.night, 0.22, 1500) }
    const star = t.closest<HTMLElement>('[data-star]')
    if (star) {
      const s = known.get(star.dataset['star'] ?? '')
      if (s) { audio.play('star_select', 0.3); open(s); audio.play('message_open', 0.22) }
      return
    }
    const goBtn = t.closest<HTMLElement>('[data-sky-go]')
    if (goBtn) return go(goBtn.dataset['skyGo'] ?? '')
    if (t.closest('[data-sky-close]')) return close()
    if (t.closest('[data-sky-retry]')) return void load()
    const zoomBtn = t.closest<HTMLElement>('[data-sky-zoom]')
    if (zoomBtn) {
      const k = zoomBtn.dataset['skyZoom']
      moveTo(k === 'home' ? HOME : zoomAt(view, box, k === 'in' ? ZOOM.step : 1 / ZOOM.step), { ms: 320 })
      return
    }
    if (t.closest('[data-sky-save]')) return void photo(null)
    if (t.closest('[data-sky-photo]')) return void photo(selected)
    if (t.closest('[data-sky-share]') && selected) {
      const url = shareUrl(location.origin, selected.code)
      void copy(url).then((ok) => {
        const b = t.closest<HTMLButtonElement>('[data-sky-share]')
        if (ok) {
          say(L('공유 링크를 복사했어요.', 'Share link copied.'))
          if (b) b.textContent = L('복사했어요!', 'Copied!')
        } else {
          const p = card.querySelector<HTMLElement>('[data-sky-link]')
          if (p) {
            p.hidden = false
            p.querySelector('input')?.select()
          }
        }
      })
    }
  }

  const onSubmit = (e: SubmitEvent): void => {
    const f = e.target as HTMLFormElement
    if (f.matches('[data-sky-report-form]')) {
      e.preventDefault()
      void report(f)
    }
  }

  // ── pan, zoom, pinch, keys ───────────────────────────────────────────────
  const pointers = new Map<number, Point>()
  let dragged = false
  let downAt: Point | null = null
  const local = (e: PointerEvent | WheelEvent): Point => {
    const r = stage.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const touched = (): void => frame.classList.add('was-touched')

  const onDown = (e: PointerEvent): void => {
    if ((e.target as HTMLElement).closest('.sky-zoom, .sky-pill')) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    pointers.set(e.pointerId, local(e))
    if (pointers.size === 1) {
      dragged = false
      downAt = local(e)
    }
  }
  const onMove = (e: PointerEvent): void => {
    const prev = pointers.get(e.pointerId)
    if (!prev) return
    const p = local(e)
    if (pointers.size === 1) {
      if (!dragged && downAt && Math.hypot(p.x - downAt.x, p.y - downAt.y) < 6) return
      if (!dragged) {
        dragged = true
        touched()
        try { frame.setPointerCapture(e.pointerId) } catch { /* the pointer is gone */ }
        frame.classList.add('is-dragging')
      }
      setView(panBy(view, box, p.x - prev.x, p.y - prev.y))
    } else if (pointers.size === 2) {
      dragged = true
      touched()
      const [aId, bId] = [...pointers.keys()]
      const a0 = pointers.get(aId!)!
      const b0 = pointers.get(bId!)!
      const a1 = aId === e.pointerId ? p : a0
      const b1 = bId === e.pointerId ? p : b0
      setView(pinch(view, box, a0, b0, a1, b1))
    }
    pointers.set(e.pointerId, p)
  }
  const onUp = (e: PointerEvent): void => {
    pointers.delete(e.pointerId)
    if (!pointers.size) frame.classList.remove('is-dragging')
  }
  /** A drag is not also a tap on the star it started on. */
  const onClickCapture = (e: MouseEvent): void => {
    if (dragged && (e.target as HTMLElement).closest('[data-sky-stage]')) {
      e.stopPropagation()
      e.preventDefault()
    }
    dragged = false
  }
  const onWheel = (e: WheelEvent): void => {
    e.preventDefault()
    touched()
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1
    const p = local(e)
    setView(zoomAt(view, box, Math.exp(-e.deltaY * unit * 0.0016), p.x, p.y))
  }
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      if (selected) {
        e.preventDefault()
        close()
      }
      return
    }
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const v = keyView(view, box, e.key, e.shiftKey)
    if (!v) return
    e.preventDefault()
    touched()
    moveTo(v, { ms: 260 })
  }
  /** Tab onto a star that is out of the window: the view comes round to it. */
  const onFocusIn = (e: FocusEvent): void => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-star]')
    const s = b ? known.get(b.dataset['star'] ?? '') : undefined
    if (!s) return
    const w = fromUnit(s.x, s.y)
    if (!inView(view, box, w.x, w.y, -36)) moveTo(viewOn(s, box, view.z), { ms: 420 })
  }

  // ── the opening ──────────────────────────────────────────────────────────
  const opening = (): void => {
    const reduced = motion.reduced
    if (arrival !== 'menu') {
      // Through the telescope: the eyepiece's ring opens out onto the sky.
      frame.dataset['skyOpening'] = reduced ? 'none' : 'iris'
      view = clampView({ ...HOME, z: 1.5 }, box)
      if (reduced) {
        view = clampView(HOME, box)
        return
      }
      const r0 = Math.round(Math.min(72, Math.min(box.w, box.h) * 0.2))
      const r1 = Math.ceil(Math.hypot(box.w, box.h) / 2) + 40
      frame.style.setProperty('--iris0', `${r0}px`)
      frame.style.setProperty('--iris1', `${r1}px`)
      frame.classList.add('is-iris')
      void frame.offsetWidth
      requestAnimationFrame(() => frame.classList.add('is-iris-open'))
      moveTo(HOME, { ms: 1500, done: () => frame.classList.remove('is-opening') })
      frame.classList.add('is-opening')
      const t = window.setTimeout(() => frame.classList.remove('is-iris', 'is-iris-open'), 1500)
      cleanups.push(() => clearTimeout(t))
      return
    }
    if (wanted || reduced) {
      // A star link opens straight onto its star; less motion, straight in.
      frame.dataset['skyOpening'] = 'none'
      view = clampView(HOME, box)
      return
    }
    // From the menu: looking up, from the garage roof to the sky.
    frame.dataset['skyOpening'] = 'tilt'
    view = clampView(LOW, box)
    moveTo(HOME, { ms: 1700, done: () => frame.classList.remove('is-opening') })
    frame.classList.add('is-opening')
  }

  // ── start ────────────────────────────────────────────────────────────────
  measure()
  opening()
  if (arrival !== 'menu') history.replaceState(history.state, '', withStar(location.href, readDeepLink(location.search, location.hash)))
  paint(performance.now())
  emptyCard()
  cleanups.push(mountAdopt(q<HTMLElement>('[data-sky-adopt]')))
  // The sticker book's little moon: opening the starlight server.
  void import('@/systems/stickers').then((m) => {
    const off = m.mountStickerToasts()
    cleanups.push(off)
    m.stickers.award('moon')
  }).catch(() => { /* no sticker, the sky is the same */ })

  void import('@/scenes/sky').then(({ mountSky }) => {
    if (gone) return
    const h = mountSky(anim, { reduced: () => motion.reduced })
    h.start()
    sky = h
  })

  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    measure()
    sky?.resize()
    schedule()
  })
  ro?.observe(stage)
  const onResize = (): void => { measure(); sky?.resize(); schedule() }
  if (!ro) window.addEventListener('resize', onResize)

  let nightOn = false
  host.addEventListener('click', onClick)
  host.addEventListener('submit', onSubmit)
  search.addEventListener('submit', onSearch)
  input.addEventListener('input', onType)
  frame.addEventListener('pointerdown', onDown)
  frame.addEventListener('pointermove', onMove)
  frame.addEventListener('pointerup', onUp)
  frame.addEventListener('pointercancel', onUp)
  frame.addEventListener('click', onClickCapture, true)
  frame.addEventListener('wheel', onWheel, { passive: false })
  frame.addEventListener('keydown', onKey)
  layer.addEventListener('focusin', onFocusIn)
  const onDocKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && selected && !frame.contains(e.target as Node) && !document.querySelector('dialog[open]')) close()
  }
  document.addEventListener('keydown', onDocKey)

  void pickSource().then((s) => {
    if (gone) return
    source = s
    q<HTMLElement>('[data-sky-demo]').hidden = s.mode !== 'demo'
    frame.dataset['source'] = s.mode
    return load()
  })

  return () => {
    gone = true
    cancelAnimationFrame(raf)
    clearTimeout(toastTimer)
    clearTimeout(typing)
    sky?.stop()
    ro?.disconnect()
    for (const c of cleanups) c()
    window.removeEventListener('resize', onResize)
    host.removeEventListener('click', onClick)
    if (nightOn) audio.unloop('night', 300)
    host.removeEventListener('submit', onSubmit)
    search.removeEventListener('submit', onSearch)
    input.removeEventListener('input', onType)
    frame.removeEventListener('pointerdown', onDown)
    frame.removeEventListener('pointermove', onMove)
    frame.removeEventListener('pointerup', onUp)
    frame.removeEventListener('pointercancel', onUp)
    frame.removeEventListener('click', onClickCapture, true)
    frame.removeEventListener('wheel', onWheel)
    frame.removeEventListener('keydown', onKey)
    layer.removeEventListener('focusin', onFocusIn)
    document.removeEventListener('keydown', onDocKey)
  }
}
