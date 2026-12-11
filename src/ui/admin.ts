/**
 * The operator's page (EUNGARAGE 2.0, PART 24). /admin.html — noindex, not
 * linked anywhere. Hiding the address is not the security: every action is
 * an RPC that checks is_admin() on the server (supabase/migrations), and a
 * visitor or a signed-in non-admin gets "admin only" from the database.
 *
 * Sign-in is Supabase Auth's emailed one-time code; the access token lives
 * in sessionStorage (gone with the tab) and an expired one goes back to the
 * sign-in. Everything shown is escaped; everything saved is plain text.
 *
 * Sections: guestbook · reports · stars · posts (notices, updates, diary,
 * photos) · game info · today's status · character lines · visits · music
 * (read-only, from the site's records) · audit log.
 */
import { esc } from '@/render/pages'
import { L } from '@/systems/i18n'
import { auth, backend, BackendError, friendly, rpc } from '@/systems/backend'
import { PROJECTS } from '@/data/projects'
import { CHARACTERS } from '@/data/characters'
import { PUBLIC_ARCHIVE, type ArchiveTrack } from '@/data/publicArchive'
import { STATIONS } from '@/data/garage/radio'
import { MOODS } from '@/data/status'
import { createDesk } from '@/ui/adminPosts'

const TOKEN = 'eungarage:admin-token'
const REFRESH = 'eungarage:admin-refresh'

export interface GbRow { id: number; nickname: string; message: string; sticker: string; status: string; reply: string | null; reports: number; open_reports?: number; auto_hidden?: boolean; delete_requested?: boolean; created_at: string }
export interface StarRow { code: string; kind: string; name: string; message: string | null; color: string; shape?: string; grade: number; status: string; is_public: boolean; source?: string; x?: number; y?: number; reports: number; open_reports?: number; created_at: string }
interface AuditRow { actor: string | null; action: string; target: string | null; detail: unknown; at: string }
interface ReportRow { kind: 'guestbook' | 'star'; report_id: number; target: string; target_text: string; target_status: string; reason: string; status: string; created_at: string }
interface StatusRow { id: number; mood: string; message: string; message_en: string | null; status: string; created_at: string }
interface GameRow { project_id: string; tagline_ko: string | null; tagline_en: string | null; status_note_ko: string | null; status_note_en: string | null; release_state: string | null; link_label: string | null; link_href: string | null; published: boolean; updated_at: string }
interface LineRow { id: number; character_id: string; line_ko: string; line_en: string | null; status: string; updated_at: string }

const COLORS = ['gold', 'pink', 'mint', 'sky', 'lavender', 'white'] as const
const SHAPES = ['star', 'heart', 'moon', 'ribbon', 'sparkle', 'flower'] as const
const STATES = ['concept', 'inDevelopment', 'comingSoon', 'testing', 'available', 'released'] as const
// 12-11: the dashboard first, then the four kinds of writing and their pictures, then the rest.
const SECTIONS = [
  ['dashboard', '대시보드', 'Dashboard'],
  ['notice', '공지', 'Notices'], ['update', '스튜디오 소식', 'Studio news'], ['diary', '개발일지 · 일기', 'Dev diary'], ['photo', '사진첩', 'Photo album'], ['media', '사진 보관함', 'Pictures'],
  ['guestbook', '방명록', 'Guestbook'], ['reports', '신고', 'Reports'], ['stars', '별', 'Stars'],
  ['games', '게임 정보', 'Game info'], ['lines', '캐릭터 대사', 'Character lines'], ['status', '오늘 상태', "Today's status"],
  ['visits', '방문 통계', 'Visits'], ['settings', '설정', 'Settings'], ['music', '음악', 'Music'], ['audit', '운영 기록', 'Audit log'],
] as const
type Section = (typeof SECTIONS)[number][0]

const t = (iso: string): string => String(iso ?? '').replace('T', ' ').slice(0, 16)
const v = (s: string | null | undefined): string => esc(s ?? '')
const opt = (value: string, labelText: string, sel: string | null | undefined): string => `<option value="${esc(value)}"${value === (sel ?? '') ? ' selected' : ''}>${esc(labelText)}</option>`
const STATUS_KO: Readonly<Record<string, string>> = { pending: '승인 대기', approved: '승인됨', hidden: '숨김', draft: '초안', published: '공개됨', open: '미처리', dismissed: '문제 없음', resolved: '처리됨' }
const st = (s: string): string => `<span class="adm-pill adm-pill--${esc(s)}">${esc(L(STATUS_KO[s] ?? s, s))}</span>`
/** A destructive button: the first press arms it, the second does it. */
const danger = (act: string, text: string, data = ''): string => `<button type="button" class="adm-danger" data-act="${act}" data-armable ${data}>${esc(text)}</button>`

export function gbRowHtml(r: GbRow): string {
  return `<li class="adm-row" data-gb="${r.id}">
    <p class="adm-row__head"><b>${esc(r.nickname)}</b> ${st(r.status)}${r.delete_requested ? ` <span class="adm-pill adm-pill--gone">${L('작성자 삭제 요청', 'Writer asked to delete')}</span>` : ''}${r.auto_hidden ? ` <span class="adm-pill adm-pill--hidden">${L('신고로 자동 숨김', 'Hidden by reports')}</span>` : ''}
      <small>#${r.id} · ${L('신고', 'reports')} ${r.reports}${r.open_reports ? ` (${L('미처리', 'open')} ${r.open_reports})` : ''} · ${esc(t(r.created_at))}</small></p>
    <p class="adm-msg">${esc(r.message)}</p>
    ${r.reply ? `<p class="adm-reply">${L('모모 답글', 'Momo replied')}: ${esc(r.reply)}</p>` : ''}
    <div class="adm-actions">
      <button type="button" data-act="gb-status" data-status="approved">${L('승인', 'Approve')}</button>
      <button type="button" data-act="gb-status" data-status="hidden">${L('숨김', 'Hide')}</button>
      <button type="button" data-act="gb-status" data-status="pending">${L('대기로', 'Back to pending')}</button>
      ${danger('gb-delete', L('삭제', 'Delete'))}
    </div>
    <form class="adm-inline-form" data-form="gb-reply">
      <label>${L('모모 답글', 'Reply as Momo')} <input name="reply" maxlength="300" value="${v(r.reply)}" placeholder="${L('비우고 저장하면 답글 삭제', 'Empty + save removes it')}"></label>
      <button type="submit">${L('답글 저장', 'Save reply')}</button>
    </form>
  </li>`
}

export function starRowHtml(s: StarRow): string {
  return `<li class="adm-row" data-star="${esc(s.code)}">
    <p class="adm-row__head"><b>${esc(s.name)}</b> ${st(s.status)} <span class="adm-pill">${s.is_public ? L('하늘에 보임', 'listed') : L('비공개', 'private')}</span>
      <small>${esc(s.code)} · ${esc(s.kind)} · ${esc(s.source ?? 'admin')} · ${esc(s.color)} · ${esc(s.shape ?? 'star')} · ${s.grade}${L('등급', '')} · ${L('신고', 'reports')} ${s.reports}${s.x !== undefined ? ` · (${Number(s.x).toFixed(3)}, ${Number(s.y).toFixed(3)})` : ''}</small></p>
    ${s.message ? `<p class="adm-msg">${esc(s.message)}</p>` : ''}
    <form class="adm-grid-form" data-form="star-edit">
      <label>${L('이름', 'Name')} <input name="name" maxlength="24" required value="${v(s.name)}"></label>
      <label>${L('메시지', 'Message')} <input name="message" maxlength="120" value="${v(s.message)}"></label>
      <label>${L('색', 'Colour')} <select name="color">${COLORS.map((c) => opt(c, c, s.color)).join('')}</select></label>
      <label>${L('모양', 'Shape')} <select name="shape">${SHAPES.map((c) => opt(c, c, s.shape ?? 'star')).join('')}</select></label>
      <label>${L('등급', 'Grade')} <select name="grade">${[1, 2, 3].map((g) => opt(String(g), String(g), String(s.grade))).join('')}</select></label>
      <button type="submit">${L('이름 · 모양 저장', 'Save')}</button>
    </form>
    <div class="adm-actions">
      <button type="button" data-act="star-status" data-status="approved">${L('승인 · 공개', 'Approve')}</button>
      <button type="button" data-act="star-status" data-status="hidden">${L('숨김', 'Hide')}</button>
      <button type="button" data-act="star-public">${s.is_public ? L('비공개로', 'Make private') : L('공개로', 'Make public')}</button>
      <button type="button" data-act="star-history">${L('발급 기록', 'History')}</button>
      ${danger('star-delete', L('삭제', 'Delete'))}
    </div>
    <ol class="adm-sublist" data-star-history hidden></ol>
  </li>`
}

function reportRowHtml(r: ReportRow): string {
  return `<li class="adm-row" data-report-kind="${esc(r.kind)}" data-report="${r.report_id}">
    <p class="adm-row__head"><b>${r.kind === 'guestbook' ? L('방명록', 'Guestbook') : L('별', 'Star')} ${esc(r.target)}</b> ${st(r.status)} <small>${L('대상 상태', 'target')}: ${esc(r.target_status)} · ${esc(t(r.created_at))}</small></p>
    <p class="adm-msg">${esc(r.target_text)}</p>
    <p class="adm-reason">${L('사유', 'Reason')}: ${esc(r.reason)}</p>
    ${r.status === 'open' ? `<div class="adm-actions">
      <button type="button" data-act="report" data-do="dismiss">${L('문제 없음 (되돌리기)', 'Dismiss')}</button>
      <button type="button" data-act="report" data-do="hide">${L('숨기기', 'Hide it')}</button>
      ${danger('report', L('지우기', 'Delete it'), 'data-do="delete"')}
    </div>` : ''}
  </li>`
}

function gameHtml(id: string, title: string, rec: { tagline: string; taglineKo: string; releaseState: string; statusNote?: string }, o: GameRow | undefined): string {
  return `<li class="adm-row" data-game="${esc(id)}">
    <p class="adm-row__head"><b>${esc(title)}</b> ${o ? (o.published ? st('published') : st('draft')) : `<span class="adm-pill">${L('기록 그대로', 'record only')}</span>`} <small>${esc(id)}${o ? ` · ${esc(t(o.updated_at))}` : ''}</small></p>
    <p class="adm-hint">${L('사이트 기록', 'Site record')}: ${esc(rec.taglineKo)} · ${esc(rec.releaseState)}${rec.statusNote ? ` · ${esc(rec.statusNote)}` : ''}</p>
    <form class="adm-grid-form" data-form="game">
      <label>${L('한 줄 소개', 'Tagline (KO)')} <input name="tagline_ko" maxlength="120" value="${v(o?.tagline_ko)}" placeholder="${esc(rec.taglineKo)}"></label>
      <label>${L('영어 한 줄', 'Tagline (EN)')} <input name="tagline_en" maxlength="160" value="${v(o?.tagline_en)}" placeholder="${esc(rec.tagline)}"></label>
      <label>${L('상태 한 줄', 'Status note (KO)')} <input name="status_note_ko" maxlength="200" value="${v(o?.status_note_ko)}" placeholder="${v(rec.statusNote)}"></label>
      <label>${L('영어 상태 한 줄', 'Status note (EN)')} <input name="status_note_en" maxlength="240" value="${v(o?.status_note_en)}"></label>
      <label>${L('출시 상태', 'Release state')} <select name="release_state">${opt('', L('기록 그대로', 'as recorded'), o?.release_state)}${STATES.map((s) => opt(s, s, o?.release_state)).join('')}</select></label>
      <label>${L('링크 이름', 'Link label')} <input name="link_label" maxlength="24" value="${v(o?.link_label)}"></label>
      <label>${L('링크 주소', 'Link address')} <input name="link_href" maxlength="300" value="${v(o?.link_href)}" placeholder="/support.html ${L('또는', 'or')} https://..."></label>
      <div class="adm-actions adm-span">
        <button type="submit">${L('저장 (공개 전)', 'Save (unpublished)')}</button>
        ${o ? `<button type="button" data-act="game-publish" data-on="${o.published ? '0' : '1'}">${o.published ? L('공개 내리기', 'Unpublish') : L('공개하기', 'Publish')}</button>${danger('game-delete', L('덮어쓰기 삭제', 'Delete override'))}` : ''}
      </div>
    </form>
  </li>`
}

export function mountAdmin(): (() => void) | undefined {
  const host = document.querySelector<HTMLElement>('[data-admin]')
  if (!host) return undefined
  if (!backend.configured) {
    host.innerHTML = `<p class="adm-note">${L('서버가 아직 연결되지 않았어요. 연결 방법은 저장소의 docs/SUPABASE_SETUP.md 에 있어요.', 'No server is connected yet. See docs/SUPABASE_SETUP.md in the repository.')}</p>`
    return undefined
  }
  let token: string | null = null
  try { token = sessionStorage.getItem(TOKEN) } catch { token = null }
  // Back from the e-mailed sign-in link: the session is in the fragment.
  const linkRefresh = auth.refreshFromLink()
  const fromLink = auth.sessionFromLink()
  let linkNote = ''
  if (fromLink?.token) {
    token = fromLink.token
    try {
      sessionStorage.setItem(TOKEN, token)
      if (linkRefresh) sessionStorage.setItem(REFRESH, linkRefresh)
    } catch { /* this tab only */ }
  } else if (fromLink?.error) {
    linkNote = L('로그인 링크가 맞지 않거나 시간이 지났어요. 다시 받아 주세요.', 'That sign-in link is wrong or expired. Please ask for a new one.')
  }
  // #posts (the 11-20 page) opens the notices.
  let section: Section = location.hash === '#posts' ? 'notice' : (SECTIONS.find(([id]) => `#${id}` === location.hash)?.[0]) ?? 'dashboard'
  let gbStatus = 'pending'
  let reportStatus = 'open'
  let stars: StarRow[] = []

  const say = (msg: string, bad = false): void => {
    const s = host.querySelector<HTMLElement>('[data-adm-status]')
    if (!s) return
    s.textContent = msg
    s.dataset['kind'] = bad ? 'error' : 'ok'
  }
  const forget = (): void => {
    try { sessionStorage.removeItem(TOKEN); sessionStorage.removeItem(REFRESH) } catch { /* ignore */ }
    token = null
  }

  const login = (note = ''): void => {
    host.innerHTML = `
      <form class="adm-login adm-card" data-adm-login>
        <h2>${L('관리자 로그인', 'Admin sign-in')}</h2>
        <label>${L('관리자 이메일', 'Admin e-mail')} <input type="email" name="email" required autocomplete="email"></label>
        <button type="submit" class="adm-primary" data-step="send">${L('로그인 메일 받기', 'E-mail me a sign-in')}</button>
        ${backend.local ? `<label hidden data-code>${L('메일로 받은 숫자 코드', 'The code from the e-mail')} <input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10"></label>
        <button type="submit" class="adm-primary" hidden data-step="verify">${L('로그인', 'Sign in')}</button>
        <p class="adm-hint">${L('로컬 서버: 코드는 npm run db:local 터미널과 supabase/.local/last-code.txt 에 있어요.', 'Local server: the code is printed by npm run db:local and in supabase/.local/last-code.txt.')}</p>` : ''}
        <p data-adm-status role="status" aria-live="polite"></p>
      </form>`
    if (note) say(note, true)
    const form = host.querySelector<HTMLFormElement>('[data-adm-login]')!
    let sent = false
    form.addEventListener('submit', async (e) => {
      e.preventDefault()
      const f = new FormData(form)
      const email = String(f.get('email') ?? '').trim()
      try {
        if (!sent && !backend.local) {
          // 11-29: the real mail has no code — only a "Sign in" button that opens this page signed in.
          // A code box here only confused the owner, so on the real server none is drawn at all: the page says
          // where to press, and the button sends the mail again after a minute if it is needed.
          const send = form.querySelector<HTMLButtonElement>('[data-step="send"]')!
          await auth.sendCode(email)
          send.disabled = true
          say(L(`메일을 보냈어요. ${email} 메일함에서 ‘Sign in’ 버튼을 누르면 관리자 페이지가 바로 열려요. (10분 안에, 한 번만 쓸 수 있어요)`, `Sent. In ${email}'s inbox, press “Sign in” and the admin page opens signed in. (Within 10 minutes, once.)`))
          send.textContent = L('1분 뒤에 다시 보낼 수 있어요', 'You can send again in a minute')
          setTimeout(() => { send.disabled = false; send.textContent = L('로그인 메일 다시 받기', 'E-mail me again') }, 60_000)
          return
        }
        if (!sent) {
          await auth.sendCode(email)
          sent = true
          form.querySelector<HTMLElement>('[data-code]')!.hidden = false
          form.querySelector<HTMLElement>('[data-step="verify"]')!.hidden = false
          form.querySelector<HTMLElement>('[data-step="send"]')!.hidden = true
          form.querySelector<HTMLInputElement>('input[name="code"]')!.focus()
          say(L('관리자로 등록된 이메일이면 메일이 가요. 메일의 로그인 링크를 누르면 이 페이지로 돌아와 로그인돼요. (메일에 숫자 코드가 있으면 아래에 입력해도 돼요.)', 'If that address is an admin, an e-mail is on its way. Its sign-in link brings you back here signed in. (If it shows a code, you can type it below instead.)'))
          return
        }
        token = await auth.verify(email, String(f.get('code') ?? '').trim())
        try { sessionStorage.setItem(TOKEN, token) } catch { /* this tab only */ }
        await panel()
      } catch (err) {
        // 11-28: the mailer has an hourly limit (2 on the built-in one, 30 since Gmail SMTP on 11-29); say so
        // instead of "something went wrong", so the owner uses the e-mail already sent or waits.
        const tooMany = err instanceof BackendError && err.status === 429
        // 11-29: an address that is not the admin's is refused by the server (422 "signups not allowed")
        const notAdmin = err instanceof BackendError && (err.status === 422 || err.status === 400) && !sent
        if (notAdmin) { say(L('이 이메일로는 로그인할 수 없어요. 관리자 이메일이 맞는지 확인해 주세요.', 'This address cannot sign in. Please check it is the admin e-mail.'), true); return }
        say(tooMany ? L('로그인 메일을 너무 자주 보냈어요. 이미 받은 메일의 ‘Sign in’ 버튼을 10분 안에 누르거나, 잠시 뒤에 다시 보내 주세요.', 'Too many sign-in e-mails were sent. Press “Sign in” in the e-mail you already have within 10 minutes, or send again a little later.')
          : err instanceof BackendError && err.status === 403 ? L('코드가 맞지 않거나 시간이 지났어요.', 'Wrong or expired code.') : friendly(err), true)
      }
    })
  }

  // 12-11: an ended session first tries the sign-in's refresh token (an hour is short when writing);
  // only then back to the sign-in — and what was being written stays on this device (adminPosts.ts).
  const renew = async (): Promise<boolean> => {
    let r: string | null = null
    try { r = sessionStorage.getItem(REFRESH) } catch { r = null }
    const next = r ? await auth.refresh(r) : null
    if (!next) return false
    token = next.token
    try { sessionStorage.setItem(TOKEN, next.token); sessionStorage.setItem(REFRESH, next.refresh) } catch { /* this tab only */ }
    return true
  }
  const ended = (e: unknown): boolean => e instanceof BackendError && (e.status === 401 || e.code === 'PGRST301' || e.code === 'PGRST303')
  const call = async <T>(name: string, args: Record<string, unknown> = {}): Promise<T> => {
    try {
      return await rpc<T>(name, args, token ?? undefined)
    } catch (e) {
      if (ended(e)) {
        if (await renew()) return rpc<T>(name, args, token ?? undefined)
        forget()
        login(L('로그인이 끝났어요. 다시 로그인해 주세요. 쓰던 글은 이 기기에 남아 있어서, 다시 열면 되살아나요.', 'Your sign-in has ended. Please sign in again — your unsaved writing is kept on this device.'))
      }
      throw e
    }
  }
  const desk = createDesk({
    call, token: () => token ?? '', say: (m, bad) => say(m, bad), sec: () => sec(),
    rerender: async () => { await show(section) },
  })

  const panel = async (): Promise<void> => {
    const ok = await rpc<boolean>('is_admin', {}, token ?? undefined).catch(() => false)
    if (!ok) {
      if (token) void auth.signOut(token)
      forget()
      login(L('이 계정에는 관리자 권한이 없어요.', 'This account is not an admin.'))
      return
    }
    host.innerHTML = `
      <nav class="adm-nav" aria-label="${L('운영 메뉴', 'Admin sections')}">
        ${SECTIONS.map(([id, ko, en]) => `<button type="button" data-section="${id}" aria-pressed="${id === section}">${L(ko, en)}</button>`).join('')}
        <button type="button" class="adm-nav__out" data-act="logout">${L('로그아웃', 'Sign out')}</button>
      </nav>
      <p class="adm-status" data-adm-status role="status" aria-live="polite"></p>
      <section class="adm-sec adm-card" data-sec aria-live="off"></section>`
    await show(section)
  }

  const sec = (): HTMLElement => host.querySelector<HTMLElement>('[data-sec]')!
  const tabs = (name: string, list: readonly (readonly [string, string, string])[], cur: string): string =>
    `<div class="adm-tabs" role="group">${list.map(([id, ko, en]) => `<button type="button" data-${name}="${id}" aria-pressed="${id === cur}">${L(ko, en)}</button>`).join('')}</div>`

  const show = async (s: Section): Promise<void> => {
    section = s
    for (const b of host.querySelectorAll('[data-section]')) b.setAttribute('aria-pressed', String(b.getAttribute('data-section') === s))
    try { history.replaceState(null, '', `#${s}`) } catch { /* ignore */ }
    const el = sec()
    el.innerHTML = `<p class="adm-hint">${L('불러오는 중…', 'Loading…')}</p>`
    try {
      el.innerHTML = await RENDER[s]()
      desk.afterRender()
    } catch (e) {
      el.innerHTML = `<p class="adm-hint">${esc(friendly(e))}</p>`
    }
  }

  const RENDER: Record<Section, () => Promise<string>> = {
    guestbook: async () => {
      const [rows, settings] = await Promise.all([
        call<GbRow[]>('admin_guestbook', { p_status: gbStatus === 'all' ? null : gbStatus, p_limit: 200 }),
        call<{ key: string; value: string }[]>('admin_settings'),
      ])
      const set = Object.fromEntries(settings.map((r) => [r.key, r.value]))
      return `<h2>${L('방명록', 'Guestbook')}</h2>
        ${tabs('gb-filter', [['pending', '승인 대기', 'Pending'], ['approved', '공개', 'Public'], ['hidden', '숨김', 'Hidden'], ['delete_requested', '삭제 요청', 'Delete requests'], ['all', '전체', 'All']], gbStatus)}
        <div class="adm-settings">
          <label class="adm-check"><input type="checkbox" data-moderation${set['guestbook_moderation'] === 'off' ? ' checked' : ''}> ${L('새 글을 승인 없이 바로 공개', 'Publish new notes without review')}</label>
          <form class="adm-inline-form" data-form="spam-words"><label>${L('막을 낱말 (쉼표로)', 'Blocked words (comma separated)')} <input name="words" maxlength="2000" value="${v(set['spam_words'])}"></label><button type="submit">${L('저장', 'Save')}</button></form>
        </div>
        <ol class="adm-list">${rows.map(gbRowHtml).join('') || `<li class="adm-empty">${L('없어요.', 'Nothing here.')}</li>`}</ol>`
    },
    reports: async () => {
      const rows = await call<ReportRow[]>('admin_reports', { p_status: reportStatus === 'all' ? null : reportStatus, p_limit: 200 })
      return `<h2>${L('신고', 'Reports')}</h2>
        <p class="adm-hint">${L('한 대상에 대한 결정은 그 대상의 미처리 신고 전부에 적용돼요. 방명록 글은 미처리 신고 3건이면 자동으로 숨겨져요.', 'A decision covers every open report on the same target. A note with three open reports is hidden automatically.')}</p>
        ${tabs('report-filter', [['open', '미처리', 'Open'], ['dismissed', '문제 없음', 'Dismissed'], ['resolved', '처리됨', 'Resolved'], ['all', '전체', 'All']], reportStatus)}
        <ol class="adm-list">${rows.map(reportRowHtml).join('') || `<li class="adm-empty">${L('신고가 없어요.', 'No reports.')}</li>`}</ol>`
    },
    stars: async () => {
      stars = await call<StarRow[]>('admin_stars')
      return `<h2>${L('별', 'Stars')}</h2>
        <p class="adm-hint">${L('운영자가 직접 발급하는 별이에요. 후원 결제는 열려 있지 않아요 (source=support 는 서버에서 거절).', 'Stars issued by hand. Paid support is not open (source=support is refused by the server).')}</p>
        <form class="adm-card adm-grid-form" data-form="star-issue">
          <h3 class="adm-span">${L('새 별 발급', 'Issue a star')}</h3>
          <label>${L('이름', 'Name')} <input name="name" maxlength="24" required></label>
          <label>${L('메시지', 'Message')} <input name="message" maxlength="120"></label>
          <label>${L('색', 'Colour')} <select name="color">${COLORS.map((c) => opt(c, c, 'gold')).join('')}</select></label>
          <label>${L('모양', 'Shape')} <select name="shape">${SHAPES.map((c) => opt(c, c, 'star')).join('')}</select></label>
          <label>${L('등급', 'Grade')} <select name="grade"><option value="1">1 ${L('반짝별', 'twinkle')}</option><option value="2">2 ${L('리본별', 'ribbon')}</option><option value="3">3 ${L('슈퍼별', 'super')}</option></select></label>
          <label>${L('종류', 'Kind')} <select name="kind"><option value="event">${L('운영자 이벤트', 'Studio event')}</option><option value="supporter">${L('후원자 (수동 발급)', 'Supporter (by hand)')}</option></select></label>
          <label>${L('상태', 'State')} <select name="status"><option value="approved">${L('바로 공개', 'Approved')}</option><option value="pending">${L('승인 대기', 'Pending')}</option></select></label>
          <label>x <input name="x" type="number" min="0.02" max="0.98" step="0.001" placeholder="${L('비우면 자동', 'auto')}"></label>
          <label>y <input name="y" type="number" min="0.02" max="0.98" step="0.001" placeholder="${L('비우면 자동', 'auto')}"></label>
          <label class="adm-check"><input type="checkbox" name="public" checked> ${L('공개', 'Public')}</label>
          <div class="adm-actions adm-span"><button type="submit" class="adm-primary">${L('별 발급', 'Issue')}</button><button type="button" data-act="star-history-all">${L('전체 발급 기록', 'Full history')}</button></div>
        </form>
        <ol class="adm-sublist" data-star-history-all hidden></ol>
        <ol class="adm-list">${stars.map(starRowHtml).join('') || `<li class="adm-empty">${L('아직 별이 없어요.', 'No stars yet.')}</li>`}</ol>`
    },
    dashboard: async () => {
      interface Dash { visits: { today: number; total: number } | null; guestbook_pending: number; reports_open: number; stars: number; posts: Record<string, number>; trash: number
        recent: { id: number; kind: string; title: string; status: string; post_date: string; updated_at: string }[]; media: { total: number; public: number; pending: number }; audit: { action: string; target: string | null; at: string }[] }
      const d = await call<Dash>('admin_dashboard')
      const n = (k: string, st: string): number => Number(d.posts[`${k}:${st}`] ?? 0)
      const card = (to: Section, label: string, value: string, hot = false, sub = ''): string =>
        `<li><button type="button" data-section="${to}" class="adm-glance__i${hot ? ' is-hot' : ''}"><b>${esc(value)}</b><span>${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</button></li>`
      const kinds: [Section, string, string][] = [['notice', '공지', 'Notices'], ['update', '스튜디오 소식', 'Studio news'], ['diary', '개발일지', 'Diary'], ['photo', '사진첩', 'Photos']]
      return `<h2>${L('대시보드', 'Dashboard')}</h2>
        <ul class="adm-glance adm-glance--dash" data-glance aria-label="${L('한눈에 보기', 'At a glance')}">
          ${card('visits', L('오늘 · 전체 방문', 'Visits today · total'), d.visits ? `${d.visits.today} · ${d.visits.total}` : '–')}
          ${card('guestbook', L('승인 기다리는 방명록', 'Notes waiting'), String(d.guestbook_pending), d.guestbook_pending > 0)}
          ${card('reports', L('처리 안 한 신고', 'Open reports'), String(d.reports_open), d.reports_open > 0)}
          ${card('stars', L('밤하늘의 별', 'Stars in the sky'), String(d.stars))}
          ${kinds.map(([k, ko, en]) => card(k, L(ko, en), `${n(k, 'published')}`, false, L(`공개 · 초안 ${n(k, 'draft')} · 비공개 ${n(k, 'hidden')}`, `public · ${n(k, 'draft')} drafts · ${n(k, 'hidden')} private`))).join('')}
          ${card('media', L('사진 보관함', 'Pictures'), String(d.media.total), d.media.pending > 0, L(`공개 ${d.media.public}${d.media.pending ? ` · 미완료 ${d.media.pending}` : ''}`, `${d.media.public} public${d.media.pending ? ` · ${d.media.pending} unfinished` : ''}`))}
        </ul>
        <div class="adm-dash">
          <section class="adm-card"><h3>${L('최근 글', 'Recent posts')}</h3>
            <ol class="adm-list adm-plain">${d.recent.map((r) => `<li><button type="button" class="adm-link" data-section="${esc(r.kind)}">${esc(r.title)}</button> ${st(r.status)} <small>${esc(r.kind)} · ${esc(r.post_date)} · ${esc(t(r.updated_at))}</small></li>`).join('') || `<li class="adm-empty">${L('아직 없어요.', 'None yet.')}</li>`}</ol>
            ${d.trash ? `<p class="adm-hint">${L(`휴지통에 ${d.trash}개`, `${d.trash} in the trash`)}</p>` : ''}</section>
          <section class="adm-card"><h3>${L('최근 운영 기록', 'Recent activity')}</h3>
            <ol class="adm-list adm-plain adm-audit">${d.audit.map((a) => `<li><small>${esc(t(a.at))}</small> <b>${esc(a.action)}</b> ${esc(a.target ?? '')}</li>`).join('') || `<li class="adm-empty">${L('아직 없어요.', 'Nothing yet.')}</li>`}</ol>
            <p><button type="button" class="adm-link" data-section="audit">${L('전체 기록 보기', 'Full log')}</button></p></section>
        </div>`
    },
    notice: () => desk.render('notice'),
    update: () => desk.render('update'),
    diary: () => desk.render('diary'),
    photo: () => desk.render('photo'),
    media: () => desk.library(),
    settings: async () => {
      const settings = await call<{ key: string; value: string }[]>('admin_settings')
      const set = Object.fromEntries(settings.map((r) => [r.key, r.value]))
      return `<h2>${L('설정', 'Settings')}</h2>
        <div class="adm-settings adm-card">
          <h3>${L('방명록', 'Guestbook')}</h3>
          <label class="adm-check"><input type="checkbox" data-moderation${set['guestbook_moderation'] === 'off' ? ' checked' : ''}> ${L('새 글을 승인 없이 바로 공개', 'Publish new notes without review')}</label>
          <form class="adm-inline-form" data-form="spam-words"><label>${L('막을 낱말 (쉼표로)', 'Blocked words (comma separated)')} <input name="words" maxlength="2000" value="${v(set['spam_words'])}"></label><button type="submit">${L('저장', 'Save')}</button></form>
        </div>
        <div class="adm-settings adm-card">
          <h3>${L('이 기기', 'This device')}</h3>
          <p class="adm-hint">${L('저장하지 않은 글은 이 기기에 3일까지 남고, 로그아웃하면 지워져요.', 'Unsaved writing stays on this device for up to 3 days and is wiped on sign-out.')}</p>
          <button type="button" data-act="wipe-drafts">${L('이 기기의 임시 글 지우기', 'Wipe unsaved writing on this device')}</button>
        </div>
        <div class="adm-settings adm-card">
          <h3>${L('권한', 'Access')}</h3>
          <p class="adm-hint">${L('이 페이지를 연다고 권한이 생기지 않아요. 모든 저장 · 공개 · 삭제는 서버가 관리자인지 확인한 뒤에만 돼요. 관리자 계정은 Supabase 에서만 바꿀 수 있어요.', 'Opening this page grants nothing: every save, publish and delete is checked by the server. Admin accounts are changed in Supabase only.')}</p>
        </div>`
    },
    games: async () => {
      const rows = await call<GameRow[]>('admin_game_overrides')
      const by = new Map(rows.map((r) => [r.project_id, r]))
      return `<h2>${L('게임 정보', 'Game info')}</h2>
        <p class="adm-hint">${L('비운 칸은 사이트 기록(src/data/projects.ts) 그대로 보여요. 저장 뒤 「공개하기」를 눌러야 바뀌어요.', 'Empty fields keep the site record. Save, then Publish.')}</p>
        <ol class="adm-list">${PROJECTS.map((p) => gameHtml(p.id, p.title, p, by.get(p.id))).join('')}</ol>`
    },
    status: async () => {
      const rows = await call<StatusRow[]>('admin_status_history', { p_limit: 30 })
      const mood = (m: string): string => { const x = MOODS[m as keyof typeof MOODS]; return x ? `${x.emoji} ${x.label}` : m }
      return `<h2>${L('오늘 상태 (TODAY IS..)', "Today's status")}</h2>
        <form class="adm-card adm-grid-form" data-form="status">
          <label>${L('기분', 'Mood')} <select name="mood">${Object.keys(MOODS).map((m) => opt(m, mood(m), rows[0]?.mood ?? 'busy')).join('')}</select></label>
          <label class="adm-span">${L('한마디', 'Message')} <input name="message" maxlength="120" required></label>
          <label class="adm-span">${L('영어 한마디 (선택)', 'English (optional)')} <input name="message_en" maxlength="160"></label>
          <div class="adm-actions adm-span"><button type="submit" class="adm-primary">${L('지금 상태로 올리기', 'Post as current')}</button></div>
        </form>
        <ol class="adm-list">${rows.map((r, i) => `<li class="adm-row" data-status-id="${r.id}">
          <p class="adm-row__head"><b>${esc(mood(r.mood))}</b> ${st(r.status)}${i === 0 && r.status === 'published' ? ` <span class="adm-pill adm-pill--published">${L('지금 보이는 것', 'showing now')}</span>` : ''} <small>${esc(t(r.created_at))}</small></p>
          <p class="adm-msg">${esc(r.message)}${r.message_en ? ` / ${esc(r.message_en)}` : ''}</p>
          <div class="adm-actions">${r.status === 'published' ? `<button type="button" data-act="status-vis" data-status="hidden">${L('내리기', 'Hide')}</button>` : `<button type="button" data-act="status-vis" data-status="published">${L('다시 올리기', 'Show again')}</button>`}</div>
        </li>`).join('') || `<li class="adm-empty">${L('아직 서버에 올린 상태가 없어요. 사이트는 src/data/status.ts 를 보여 줘요.', 'Nothing posted yet; the site shows src/data/status.ts.')}</li>`}</ol>`
    },
    lines: async () => {
      const rows = await call<LineRow[]>('admin_character_lines')
      const who = (id: string): string => CHARACTERS.find((c) => c.id === id)?.nameKo ?? id
      return `<h2>${L('캐릭터 대사', 'Character lines')}</h2>
        <p class="adm-hint">${L('차고가 가져다 쓸 수 있는 추가 대사예요. 공개한 것만 사이트에 나가요.', 'Extra lines the garage may use. Only published ones leave this page.')}</p>
        <form class="adm-card adm-grid-form" data-form="line">
          <label>${L('캐릭터', 'Character')} <select name="character_id">${CHARACTERS.map((c) => opt(c.id, `${c.nameKo} (${c.id})`, 'momo')).join('')}</select></label>
          <label class="adm-span">${L('대사', 'Line')} <input name="line_ko" maxlength="120" required></label>
          <label class="adm-span">${L('영어 대사 (선택)', 'English (optional)')} <input name="line_en" maxlength="160"></label>
          <div class="adm-actions adm-span"><button type="submit" class="adm-primary">${L('추가 (초안)', 'Add (draft)')}</button></div>
        </form>
        <ol class="adm-list">${rows.map((r) => `<li class="adm-row" data-line="${r.id}">
          <p class="adm-row__head"><b>${esc(who(r.character_id))}</b> ${st(r.status)} <small>#${r.id} · ${esc(t(r.updated_at))}</small></p>
          <p class="adm-msg">${esc(r.line_ko)}${r.line_en ? ` / ${esc(r.line_en)}` : ''}</p>
          <div class="adm-actions">
            <button type="button" data-act="line-status" data-status="published">${L('공개', 'Publish')}</button>
            <button type="button" data-act="line-status" data-status="hidden">${L('숨김', 'Hide')}</button>
            ${danger('line-delete', L('삭제', 'Delete'))}
          </div></li>`).join('') || `<li class="adm-empty">${L('아직 없어요.', 'None yet.')}</li>`}</ol>`
    },
    visits: async () => {
      const [[c], days] = await Promise.all([call<{ today: number; total: number }[]>('visit_counts'), call<{ day: string; visitors: number }[]>('admin_visits', { p_days: 14 })])
      const max = Math.max(1, ...days.map((d) => Number(d.visitors)))
      return `<h2>${L('방문', 'Visits')}</h2>
        <p class="adm-hint">${L('서버에 기록된 숫자 그대로예요. 한 브라우저는 하루 한 번만 세요.', 'Exactly what the server recorded. One browser counts once a day.')}</p>
        <div class="adm-stats"><p><small>TODAY</small><b data-visits-today>${Number(c?.today ?? 0)}</b></p><p><small>TOTAL</small><b data-visits-total>${Number(c?.total ?? 0)}</b></p></div>
        <ol class="adm-bars">${days.map((d) => `<li><span>${esc(d.day)}</span><i style="--w:${Math.round((Number(d.visitors) / max) * 100)}%"></i><b>${Number(d.visitors)}</b></li>`).join('') || `<li class="adm-empty">${L('아직 방문 기록이 없어요.', 'No visits recorded yet.')}</li>`}</ol>`
    },
    music: async () => {
      const tracks = PUBLIC_ARCHIVE.filter((e): e is ArchiveTrack => e.kind === 'track')
      const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
      return `<h2>${L('음악', 'Music')}</h2>
        <p class="adm-hint">${L('사이트에 있는 곡 목록이에요 (읽기 전용 — 바꾸려면 src/data/publicArchive.ts 와 radio.ts).', 'The tracks on the site (read-only — change them in src/data/publicArchive.ts and radio.ts).')}</p>
        <table class="adm-table"><thead><tr><th>${L('곡', 'Track')}</th><th>${L('설명', 'Note')}</th><th>${L('길이', 'Length')}</th><th>${L('파일', 'File')}</th></tr></thead>
        <tbody>${tracks.map((x) => `<tr><td>${esc(x.title)}</td><td>${esc(x.note)}</td><td>${mmss(x.length)}</td><td><code>${esc(x.src)}</code></td></tr>`).join('')}</tbody></table>
        <h3>${L('라디오 채널', 'Radio stations')}</h3>
        <ul class="adm-list adm-plain">${STATIONS.map((s) => `<li>${esc(s.freq)} ${esc(s.name)} — <code>${esc(s.track ?? '')}</code></li>`).join('')}</ul>`
    },
    audit: async () => {
      const rows = await call<AuditRow[]>('admin_audit', { p_limit: 200 })
      return `<h2>${L('운영 기록', 'Audit log')}</h2>
        <ol class="adm-list adm-audit">${rows.map((r) => `<li><small>${esc(t(r.at))}</small> <b>${esc(r.action)}</b> ${esc(r.target ?? '')} <code>${esc(r.detail ? JSON.stringify(r.detail) : '')}</code></li>`).join('') || `<li class="adm-empty">${L('아직 기록이 없어요.', 'Nothing yet.')}</li>`}</ol>`
    },
  }

  const historyHtml = (rows: AuditRow[]): string => rows.map((r) => `<li><small>${esc(t(r.at))}</small> <b>${esc(r.action)}</b> ${esc(r.target ?? '')} <code>${esc(r.detail ? JSON.stringify(r.detail) : '')}</code></li>`).join('') || `<li>${L('기록 없음', 'No history')}</li>`

  const done = async (msg = L('저장했어요.', 'Saved.')): Promise<void> => {
    await show(section)
    say(msg)
  }

  const onClick = async (e: MouseEvent): Promise<void> => {
    const el = e.target as HTMLElement
    try {
      const nav = el.closest<HTMLElement>('[data-section]')
      if (nav) return void (await show(nav.dataset['section'] as Section))
      // A destructive button (here or on the writing desk): the first press only arms it.
      const armable = el.closest<HTMLElement>('[data-armable]')
      if (armable && armable.dataset['armed'] !== '1') {
        armable.dataset['armed'] = '1'
        armable.textContent = armable.dataset['armText'] ?? L('정말요? 한 번 더 누르면 되돌릴 수 없어요', 'Sure? Press again — this cannot be undone')
        return
      }
      if (await desk.click(el)) return
      const filter = el.closest<HTMLElement>('[data-gb-filter],[data-report-filter]')
      if (filter) {
        if (filter.dataset['gbFilter']) gbStatus = filter.dataset['gbFilter']
        if (filter.dataset['reportFilter']) reportStatus = filter.dataset['reportFilter']
        return void (await show(section))
      }
      const btn = el.closest<HTMLButtonElement>('[data-act]')
      if (!btn) return
      if (btn.hasAttribute('data-armable') && btn.dataset['armed'] !== '1') {
        btn.dataset['armed'] = '1'
        btn.textContent = L('정말요? 한 번 더 누르면 되돌릴 수 없어요', 'Sure? Press again — this cannot be undone')
        return
      }
      const act = btn.dataset['act']
      const row = (sel: string): HTMLElement => btn.closest<HTMLElement>(sel)!
      switch (act) {
        case 'logout':
          if (desk.dirty() && !confirm(L('저장하지 않은 글이 있어요. 로그아웃하면 이 기기에서도 지워져요. 계속할까요?', 'Unsaved writing will be wiped from this device. Sign out anyway?'))) return
          if (token) void auth.signOut(token)
          desk.wipe()
          forget()
          return login()
        case 'wipe-drafts': desk.wipe(); return say(L('지웠어요.', 'Wiped.'))
        case 'gb-status': await call('admin_guestbook_set', { p_id: Number(row('[data-gb]').dataset['gb']), p_status: btn.dataset['status'] }); return done()
        case 'gb-delete': await call('admin_guestbook_delete', { p_id: Number(row('[data-gb]').dataset['gb']) }); return done(L('지웠어요.', 'Deleted.'))
        case 'report': {
          const r = row('[data-report]')
          await call('admin_report_resolve', { p_kind: r.dataset['reportKind'], p_report_id: Number(r.dataset['report']), p_action: btn.dataset['do'] })
          return done(L('처리했어요.', 'Done.'))
        }
        case 'star-status':
        case 'star-public': {
          const s = stars.find((x) => x.code === row('[data-star]').dataset['star'])
          if (!s) return
          await call('admin_star_update', {
            p_code: s.code, p_name: s.name, p_message: s.message ?? '',
            p_status: act === 'star-status' ? btn.dataset['status'] : s.status, p_public: act === 'star-public' ? !s.is_public : s.is_public,
          })
          return done()
        }
        case 'star-delete': await call('admin_star_delete', { p_code: row('[data-star]').dataset['star'] }); return done(L('지웠어요.', 'Deleted.'))
        case 'star-history': {
          const r = row('[data-star]')
          const list = r.querySelector<HTMLElement>('[data-star-history]')!
          list.innerHTML = historyHtml(await call<AuditRow[]>('admin_star_history', { p_code: r.dataset['star'], p_limit: 50 }))
          list.hidden = !list.hidden
          return
        }
        case 'star-history-all': {
          const list = sec().querySelector<HTMLElement>('[data-star-history-all]')!
          list.innerHTML = historyHtml(await call<AuditRow[]>('admin_star_history', { p_code: null, p_limit: 200 }))
          list.hidden = !list.hidden
          return
        }
        case 'game-publish': await call('admin_game_override_publish', { p_project_id: row('[data-game]').dataset['game'], p_published: btn.dataset['on'] === '1' }); return done()
        case 'game-delete': await call('admin_game_override_delete', { p_project_id: row('[data-game]').dataset['game'] }); return done(L('지웠어요.', 'Deleted.'))
        case 'status-vis': await call('admin_status_visibility', { p_id: Number(row('[data-status-id]').dataset['statusId']), p_status: btn.dataset['status'] }); return done()
        case 'line-status': await call('admin_character_line_status', { p_id: Number(row('[data-line]').dataset['line']), p_status: btn.dataset['status'] }); return done()
        case 'line-delete': await call('admin_character_line_delete', { p_id: Number(row('[data-line]').dataset['line']) }); return done(L('지웠어요.', 'Deleted.'))
      }
    } catch (err) {
      say(friendly(err), true)
    }
  }

  const onSubmit = async (e: SubmitEvent): Promise<void> => {
    const form = (e.target as HTMLElement).closest<HTMLFormElement>('[data-form]')
    if (!form) return
    e.preventDefault()
    try {
      if (await desk.submit(form, e.submitter)) return
    } catch (err) {
      return say(friendly(err), true)
    }
    const f = new FormData(form)
    const s = (k: string): string => String(f.get(k) ?? '').trim()
    const orNull = (k: string): string | null => s(k) || null
    try {
      switch (form.dataset['form']) {
        case 'gb-reply': await call('admin_guestbook_reply', { p_id: Number(form.closest<HTMLElement>('[data-gb]')!.dataset['gb']), p_reply: s('reply') }); return done()
        case 'spam-words': await call('admin_setting', { p_key: 'spam_words', p_value: s('words') }); return done()
        case 'star-issue': {
          const x = s('x')
          const y = s('y')
          const r = await call<{ code: string }[]>('admin_star_issue', {
            p_name: s('name'), p_message: s('message'), p_color: s('color'), p_grade: Number(s('grade') || 1), p_kind: s('kind'),
            p_public: f.get('public') === 'on', p_support_ref: null, p_shape: s('shape'), p_source: 'admin', p_status: s('status'),
            p_x: x && y ? Number(x) : null, p_y: x && y ? Number(y) : null,
          })
          return done(`${L('발급했어요', 'Issued')}: ${r[0]?.code ?? ''}`)
        }
        case 'star-edit': {
          const code = form.closest<HTMLElement>('[data-star]')!.dataset['star']!
          const cur = stars.find((x) => x.code === code)
          if (!cur) return
          await call('admin_star_update', { p_code: code, p_name: s('name'), p_message: s('message'), p_status: cur.status, p_public: cur.is_public })
          await call('admin_star_style', { p_code: code, p_color: s('color'), p_shape: s('shape'), p_grade: Number(s('grade') || 1) })
          return done()
        }
        case 'game':
          await call('admin_game_override_save', {
            p_project_id: form.closest<HTMLElement>('[data-game]')!.dataset['game'], p_tagline_ko: orNull('tagline_ko'), p_tagline_en: orNull('tagline_en'),
            p_status_note_ko: orNull('status_note_ko'), p_status_note_en: orNull('status_note_en'), p_release_state: orNull('release_state'),
            p_link_label: orNull('link_label'), p_link_href: orNull('link_href'),
          })
          return done(L('저장했어요 (아직 공개 전).', 'Saved (not published yet).'))
        case 'status': await call('admin_status_set', { p_mood: s('mood'), p_message: s('message'), p_message_en: orNull('message_en') }); return done()
        case 'line': await call('admin_character_line_save', { p_id: null, p_character_id: s('character_id'), p_line_ko: s('line_ko'), p_line_en: orNull('line_en') }); return done()
      }
    } catch (err) {
      say(friendly(err), true)
    }
  }

  const onChange = async (e: Event): Promise<void> => {
    const c = (e.target as HTMLElement).closest<HTMLInputElement>('[data-moderation]')
    if (!c) return
    try {
      await call('admin_setting', { p_key: 'guestbook_moderation', p_value: c.checked ? 'off' : 'on' })
      say(c.checked ? L('이제 새 글이 바로 공개돼요.', 'New notes are now public at once.') : L('이제 새 글은 승인 뒤에 공개돼요.', 'New notes now wait for review.'))
    } catch (err) {
      c.checked = !c.checked
      say(friendly(err), true)
    }
  }
  const onSubmitEv = (e: SubmitEvent): void => {
    if ((e.target as HTMLElement).closest('[data-adm-login]')) return
    void onSubmit(e)
  }
  const onClickEv = (e: MouseEvent): void => void onClick(e)
  const onChangeEv = (e: Event): void => {
    const input = e.target as HTMLInputElement
    if (input.matches?.('input[type=file][data-files]') && input.files?.length) {
      void desk.files(input.files, input).catch((err) => say(friendly(err), true)).finally(() => { input.value = '' })
      return
    }
    void onChange(e)
  }
  const onInputEv = (e: Event): void => desk.input(e)
  // Pictures dropped on the editor's picture area.
  const onDragOver = (e: DragEvent): void => {
    const zone = (e.target as HTMLElement).closest?.('[data-drop]')
    if (!zone || !e.dataTransfer?.types.includes('Files')) return
    e.preventDefault()
    zone.classList.add('is-over')
  }
  const onDragLeave = (e: DragEvent): void => { (e.target as HTMLElement).closest?.('[data-drop]')?.classList.remove('is-over') }
  const onDrop = (e: DragEvent): void => {
    const zone = (e.target as HTMLElement).closest?.<HTMLElement>('[data-drop]')
    if (!zone || !e.dataTransfer?.files.length) return
    e.preventDefault()
    zone.classList.remove('is-over')
    void desk.files(e.dataTransfer.files, zone).catch((err) => say(friendly(err), true))
  }
  // Closing the tab with unsaved writing asks first (the writing is also kept on this device).
  const onLeave = (e: BeforeUnloadEvent): void => {
    if (!desk.dirty()) return
    e.preventDefault()
    e.returnValue = ''
  }
  host.addEventListener('click', onClickEv)
  host.addEventListener('submit', onSubmitEv)
  host.addEventListener('change', onChangeEv)
  host.addEventListener('input', onInputEv)
  host.addEventListener('dragover', onDragOver)
  host.addEventListener('dragleave', onDragLeave)
  host.addEventListener('drop', onDrop)
  window.addEventListener('beforeunload', onLeave)
  if (token) void panel()
  else login(linkNote)
  return () => {
    host.removeEventListener('click', onClickEv)
    host.removeEventListener('submit', onSubmitEv)
    host.removeEventListener('change', onChangeEv)
    host.removeEventListener('input', onInputEv)
    host.removeEventListener('dragover', onDragOver)
    host.removeEventListener('dragleave', onDragLeave)
    host.removeEventListener('drop', onDrop)
    window.removeEventListener('beforeunload', onLeave)
  }
}
