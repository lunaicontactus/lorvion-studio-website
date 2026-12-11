/**
 * GUESTBOOK (EUNGARAGE 2.0, PART 13): a mailbox, a letter, a stamp.
 *
 * Press the mailbox and a sheet of letter paper unfolds: nickname, a short
 * message, a sticker. Sending stamps it and posts it. Success is only said
 * after the server has said it — a note held for review says "관리자 확인
 * 뒤에 보여요", a refused one says why (friendly()).
 *
 * This browser's own notes (guestbook_mine, by its random id) are listed
 * with their state, and each can be asked to be taken down. Every public
 * note has a report button. Admin replies are Momo's speech bubble.
 *
 * Everything a visitor writes is shown back through `esc` — never as HTML.
 * With no server configured the page says so and shows no notes at all.
 */
import { esc } from '@/render/pages'
import { L } from '@/systems/i18n'
import { motion } from '@/systems/motion'
import { backend, clientId, friendly, rpc, STICKERS, type GuestbookEntry, type Sticker } from '@/systems/backend'
import { audio } from '@/systems/audio'
import { makeGuestbookMomo } from '@/ui/guestbookMomo'

const PAGE = 10
const MAX = 200
const MOMO = '/assets/images/crew-mochi/momo/momo_portrait.webp'

interface MineEntry {
  readonly id: number
  readonly nickname: string
  readonly message: string
  readonly sticker: Sticker
  readonly status: 'pending' | 'approved' | 'hidden'
  readonly reply: string | null
  readonly delete_requested: boolean
  readonly created_at: string
}

const STICKER_EN: Readonly<Record<Sticker, string>> = { heart: 'heart', star: 'star', moon: 'moon', ribbon: 'ribbon', flower: 'flower', paw: 'paw' }
const glyph = (s: Sticker): string => STICKERS.find((x) => x.id === s)?.glyph ?? '♥'
const label = (s: Sticker): string => L(STICKERS.find((x) => x.id === s)?.label ?? '', STICKER_EN[s] ?? '')
const when = (iso: string): string => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
}
const REASONS: readonly (readonly [string, string])[] = [
  ['광고 · 스팸', 'Ads / spam'],
  ['욕설 · 괴롭힘', 'Abuse / harassment'],
  ['개인정보가 들어 있어요', 'Contains personal information'],
  ['기타', 'Other'],
]

/** Momo's speech bubble: the operator's reply under a note. */
function replyHtml(reply: string): string {
  return `<div class="gb-reply">
          <img class="gb-reply__face" src="${MOMO}" alt="" width="48" height="48" loading="lazy" decoding="async">
          <p class="gb-reply__bubble"><span class="gb-reply__who"><b>${L('모모', 'Momo')}</b> <small>${L('운영자 답글', 'Reply from the studio')}</small></span>${esc(reply)}</p>
        </div>`
}

export function entryHtml(e: GuestbookEntry, own = false): string {
  return `
      <li class="gb-note${own ? ' is-mine' : ''}" data-entry="${e.id}" data-sticker="${esc(e.sticker)}">
        <span class="gb-note__tape" aria-hidden="true"></span>
        <span class="gb-note__sticker" role="img" aria-label="${esc(label(e.sticker))} ${L('스티커', 'sticker')}">${glyph(e.sticker)}</span>
        <p class="gb-note__head"><b>${esc(e.nickname)}</b> <time datetime="${esc(e.created_at)}">${when(e.created_at)}</time>${own ? ` <span class="gb-badge gb-badge--mine">${L('내 편지', 'Mine')}</span>` : ''}</p>
        <p class="gb-note__msg">${esc(e.message)}</p>
        ${e.reply ? replyHtml(e.reply) : ''}
        <div class="gb-note__tools">
          ${own
            ? `<button type="button" class="gb-chip" data-delete-req="${e.id}">${L('지워 주세요', 'Take it down')}</button>`
            : `<button type="button" class="gb-chip gb-note__report" data-report="${e.id}">${L('신고', 'Report')}</button>`}
        </div>
      </li>`
}

export function mineHtml(m: MineEntry): string {
  const state = m.delete_requested
    ? `<span class="gb-badge gb-badge--gone">${L('삭제 요청됨 · 곧 지워져요', 'Removal requested')}</span>`
    : m.status === 'pending'
      ? `<span class="gb-badge gb-badge--wait">${L('관리자 확인 뒤에 보여요', 'Shown after the studio checks it')}</span>`
      : m.status === 'approved'
        ? `<span class="gb-badge gb-badge--ok">${L('공개됨', 'Public')}</span>`
        : `<span class="gb-badge gb-badge--hidden">${L('비공개', 'Not shown')}</span>`
  return `<li class="gb-mine__item" data-mine="${m.id}">
      <span class="gb-mine__sticker" aria-hidden="true">${glyph(m.sticker)}</span>
      <div class="gb-mine__text">
        <p><b>${esc(m.nickname)}</b> <time datetime="${esc(m.created_at)}">${when(m.created_at)}</time> ${state}</p>
        <p class="gb-mine__msg">${esc(m.message)}</p>
        ${m.reply && m.status === 'approved' ? replyHtml(m.reply) : ''}
      </div>
      ${m.delete_requested ? '' : `<button type="button" class="gb-chip" data-delete-req="${m.id}">${L('지워 주세요', 'Take it down')}</button>`}
    </li>`
}

function mailboxSvg(): string {
  return `<svg class="gb-mailbox__art" viewBox="0 0 160 170" aria-hidden="true" focusable="false">
      <rect x="72" y="104" width="16" height="62" rx="4" fill="#d9a3bd"/>
      <path d="M22 58a38 38 0 0 1 76 0v52H22z" fill="#ff9ccc" stroke="#c45a8d" stroke-width="4" stroke-linejoin="round"/>
      <path d="M60 20h40a38 38 0 0 1 38 38v52H98V58a38 38 0 0 0-38-38z" fill="#ffc2de" stroke="#c45a8d" stroke-width="4" stroke-linejoin="round"/>
      <rect class="gb-mailbox__slot" x="36" y="66" width="48" height="8" rx="4" fill="#7a2f57"/>
      <g class="gb-mailbox__flag"><rect x="136" y="44" width="6" height="40" rx="3" fill="#c45a8d"/><path d="M142 44h18v14h-18z" fill="#ff5c8a"/></g>
      <path d="M48 82l12 8 12-8" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="60" y="106" text-anchor="middle" font-size="10" font-weight="800" fill="#7a2f57" letter-spacing="1">POST</text>
    </svg>`
}

/** From the fold to the slot. */
const FLIGHT_MS = 1300
const ENV_W = 92
const ENV_H = 60

const inView = (el: Element): boolean => {
  const r = el.getBoundingClientRect()
  return r.top >= 0 && r.bottom <= window.innerHeight
}

/**
 * The folded letter as an envelope: it appears where the paper folded, its flap
 * closes, it goes up in an arc to the mailbox, turns level above the slot,
 * shrinks to the slot's width and slides in — the part below the slot hidden,
 * so it goes into the box rather than over it. Placed in the desk (not the
 * window), so the arc holds while the page scrolls to the mailbox.
 */
function postLetter(desk: HTMLElement, paper: HTMLElement, box: HTMLElement, sticker: Sticker): HTMLElement {
  const d = desk.getBoundingClientRect()
  const p = paper.getBoundingClientRect()
  const slot = (box.querySelector('.gb-mailbox__slot') ?? box).getBoundingClientRect()
  const env = document.createElement('div')
  env.className = 'gb-envelope'
  env.setAttribute('aria-hidden', 'true')
  env.innerHTML = `<svg viewBox="0 0 ${ENV_W} ${ENV_H}" width="${ENV_W}" height="${ENV_H}">
      <rect x="2" y="2" width="${ENV_W - 4}" height="${ENV_H - 4}" rx="6" fill="#fffdf7" stroke="#e7a9c5" stroke-width="3"/>
      <path d="M4 ${ENV_H - 6}L${ENV_W / 2} 30L${ENV_W - 4} ${ENV_H - 6}" fill="none" stroke="#f3c6da" stroke-width="2.5" stroke-linejoin="round"/>
      <path class="gb-envelope__flap" d="M3 4L${ENV_W / 2} 34L${ENV_W - 3} 4Z" fill="#ffd3e7" stroke="#e7a9c5" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="${ENV_W / 2}" cy="33" r="6" fill="#ff7fb0"/>
    </svg><span class="gb-envelope__stamp">${glyph(sticker)}</span>`
  // Where it starts: the middle of the folded paper, in the desk's own coordinates.
  const x0 = p.left + p.width / 2 - d.left - ENV_W / 2
  const y0 = Math.min(p.top + p.height / 2, p.top + 180) - d.top - ENV_H / 2
  Object.assign(env.style, { left: `${x0}px`, top: `${y0}px` })
  desk.append(env)
  // Where it goes: level above the slot, as wide as the slot.
  const s = Math.max(0.28, Math.min(0.6, (slot.width * 0.92) / ENV_W))
  const cx = slot.left + slot.width / 2 - d.left
  const line = slot.top + slot.height / 2 - d.top
  const dx = cx - (x0 + ENV_W / 2)
  const above = line - (ENV_H * s) / 2 - (y0 + ENV_H / 2)
  const sink = ENV_H * s
  const lift = Math.min(-40, above - 26)
  env.animate([
    { transform: 'translate(0,0) scale(.55) rotate(0deg)', opacity: 0, clipPath: 'inset(0 0 0 0)' },
    { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1, offset: 0.14, clipPath: 'inset(0 0 0 0)' },
    { transform: 'translate(0,-6px) scale(1) rotate(-3deg)', opacity: 1, offset: 0.3, clipPath: 'inset(0 0 0 0)', easing: 'cubic-bezier(.3,0,.4,1)' },
    { transform: `translate(${dx * 0.6}px,${lift}px) scale(.8) rotate(-12deg)`, offset: 0.56, clipPath: 'inset(0 0 0 0)', easing: 'cubic-bezier(.4,0,.6,1)' },
    { transform: `translate(${dx}px,${above}px) scale(${s}) rotate(0deg)`, offset: 0.8, clipPath: 'inset(0 0 0 0)', easing: 'ease-in' },
    { transform: `translate(${dx}px,${above + sink}px) scale(${s}) rotate(0deg)`, offset: 1, clipPath: 'inset(0 0 100% 0)' },
  ], { duration: FLIGHT_MS, fill: 'forwards' })
  env.querySelector('.gb-envelope__flap')?.animate([
    { transform: 'scaleY(-1)' }, { transform: 'scaleY(-1)', offset: 0.08 }, { transform: 'scaleY(1)', offset: 0.24 }, { transform: 'scaleY(1)' },
  ], { duration: FLIGHT_MS, fill: 'forwards', easing: 'ease-in-out' })
  return env
}

export function mountGuestbook(): (() => void) | undefined {
  const host = document.querySelector<HTMLElement>('[data-guestbook]')
  if (!host) return undefined
  const on = backend.configured
  const me = clientId()
  host.innerHTML = `
    <section class="gb-desk" aria-labelledby="gb-desk-h">
      <h2 id="gb-desk-h" class="visually-hidden">${L('편지 쓰기', 'Write a letter')}</h2>
      ${on ? '' : `<p class="gb-offline" role="note"><b>${L('방명록 서버 연결 전이에요', 'The guestbook server is not connected yet')}</b> ${L('지금은 편지를 받을 수 없고, 보여 줄 편지도 없어요. 연결되면 여기서 바로 남길 수 있어요.', 'Letters cannot be sent or shown until it is. Once it is connected you can leave one right here.')}</p>`}
      <div class="gb-post">
        <button type="button" class="gb-mailbox" data-gb-open aria-expanded="false" aria-controls="gb-letter">
          ${mailboxSvg()}
          <span class="gb-mailbox__label">${L('우편함을 눌러 편지 쓰기', 'Press the mailbox to write')}</span>
        </button>
        <span class="gb-post__momo" data-gb-momo></span>
      </div>
      <form id="gb-letter" class="gb-letter" data-gb-form novalidate hidden>
        <div class="gb-letter__paper">
          <span class="gb-letter__postage" data-gb-postage aria-hidden="true">${glyph('heart')}</span>
          <span class="gb-stamp" aria-hidden="true"><b>EUNGARAGE</b><i>♡</i><small>${when(new Date().toISOString())}</small></span>
          <p class="gb-letter__to">To. EUNGARAGE</p>
          <fieldset ${on ? '' : 'disabled'}>
            <legend class="visually-hidden">${L('방명록 쓰기', 'Sign the guestbook')}</legend>
            <label class="gb-field">${L('닉네임', 'Nickname')} <input name="nickname" maxlength="20" required autocomplete="nickname" placeholder="${L('예: 별별', 'e.g. Starry')}"></label>
            <label class="gb-field">${L('메시지', 'Message')} <textarea name="message" maxlength="${MAX}" required rows="4" placeholder="${L('차고에 남길 한마디 (200자까지)', 'A few words for the garage (up to 200)')}"></textarea></label>
            <p class="gb-count" aria-live="polite"><span data-gb-count>0</span> / ${MAX}</p>
            <div class="gb-stickers" role="radiogroup" aria-label="${L('스티커 고르기', 'Pick a sticker')}">
              ${STICKERS.map((s, i) => `<label class="gb-sticker"><input type="radio" name="sticker" value="${s.id}"${i === 0 ? ' checked' : ''}><span aria-hidden="true">${s.glyph}</span><span class="visually-hidden">${label(s.id)}</span></label>`).join('')}
            </div>
            <p class="gb-letter__note">${L('링크 · 메일 주소 · 전화번호는 남길 수 없어요. 남긴 편지는 관리자가 확인한 뒤에 보여요.', 'No links, e-mail addresses or phone numbers. Letters are shown after the studio checks them.')}</p>
            <div class="gb-letter__actions">
              <button type="submit" class="gb-submit">${L('우편함에 넣기', 'Post it in the mailbox')} <span aria-hidden="true">✉</span></button>
              <button type="button" class="gb-chip" data-gb-close>${L('접어 두기', 'Fold it away')}</button>
            </div>
          </fieldset>
        </div>
      </form>
      <p class="gb-status" data-gb-status role="status" aria-live="polite"></p>
    </section>
    <section class="gb-mine" data-gb-mine hidden aria-labelledby="gb-mine-h">
      <h2 id="gb-mine-h" class="gb-h">${L('내가 보낸 편지', 'Letters from this browser')}</h2>
      <p class="gb-mine__about">${L('이 브라우저에서 보낸 편지만 보여요. 다른 사람은 볼 수 없어요.', 'Only letters sent from this browser. Nobody else sees this list.')}</p>
      <ol class="gb-mine__list" data-gb-mine-list></ol>
    </section>
    <h2 class="gb-h">${L('남겨진 편지', 'Letters on the board')}</h2>
    <ol class="gb-list" data-gb-list></ol>
    <p class="gb-more-wrap"><button type="button" class="gb-more" data-gb-more hidden>${L('더 보기', 'More')}</button></p>
    <p class="gb-empty" data-gb-empty hidden>${on ? L('아직 공개된 편지가 없어요. 첫 편지를 남겨 주세요!', 'No letters on the board yet. Be the first!') : L('서버가 연결되면 편지가 여기에 보여요.', 'Letters appear here once the server is connected.')}</p>`

  const form = host.querySelector<HTMLFormElement>('[data-gb-form]')!
  const box = host.querySelector<HTMLButtonElement>('[data-gb-open]')!
  const list = host.querySelector<HTMLElement>('[data-gb-list]')!
  const more = host.querySelector<HTMLButtonElement>('[data-gb-more]')!
  const empty = host.querySelector<HTMLElement>('[data-gb-empty]')!
  const status = host.querySelector<HTMLElement>('[data-gb-status]')!
  const count = host.querySelector<HTMLElement>('[data-gb-count]')!
  const postage = host.querySelector<HTMLElement>('[data-gb-postage]')!
  const mineSec = host.querySelector<HTMLElement>('[data-gb-mine]')!
  const mineList = host.querySelector<HTMLElement>('[data-gb-mine-list]')!
  const desk = host.querySelector<HTMLElement>('.gb-desk')!
  const momo = makeGuestbookMomo()
  host.querySelector('[data-gb-momo]')!.append(momo.el)
  let flying: HTMLElement | null = null
  let oldest: number | null = null
  let busy = false
  let mineIds = new Set<number>()
  const timers: number[] = []
  const later = (fn: () => void, ms: number): void => { timers.push(window.setTimeout(fn, motion.reduced ? 0 : ms)) }

  const say = (msg: string, kind: 'ok' | 'wait' | 'error' | '' = ''): void => {
    status.textContent = msg
    status.dataset['kind'] = kind
  }

  const open = (): void => {
    form.hidden = false
    box.setAttribute('aria-expanded', 'true')
    form.classList.remove('is-sent', 'is-stamped')
    form.classList.add('is-open')
    momo.perk()
    host.querySelector<HTMLInputElement>('input[name="nickname"]')?.focus({ preventScroll: false })
  }
  const close = (): void => {
    form.classList.remove('is-open')
    form.hidden = true
    box.setAttribute('aria-expanded', 'false')
    box.focus()
  }

  const loadMine = async (): Promise<void> => {
    if (!on) return
    try {
      const rows = await rpc<MineEntry[]>('guestbook_mine', { p_client: me })
      mineIds = new Set(rows.filter((r) => !r.delete_requested).map((r) => r.id))
      mineList.innerHTML = rows.map(mineHtml).join('')
      mineSec.hidden = rows.length === 0
    } catch {
      mineSec.hidden = true
    }
  }

  const load = async (): Promise<void> => {
    if (!on) {
      empty.hidden = false
      return
    }
    try {
      const rows = await rpc<GuestbookEntry[]>('guestbook_list', { p_before: oldest, p_limit: PAGE })
      list.insertAdjacentHTML('beforeend', rows.map((r) => entryHtml(r, mineIds.has(r.id))).join(''))
      if (rows.length) oldest = rows[rows.length - 1]!.id
      more.hidden = rows.length < PAGE
      empty.hidden = list.children.length > 0
    } catch (e) {
      empty.hidden = false
      empty.textContent = friendly(e)
    }
  }
  const reload = async (): Promise<void> => {
    await loadMine()
    list.innerHTML = ''
    oldest = null
    await load()
  }

  const onInput = (ev: Event): void => {
    count.textContent = String((form.elements.namedItem('message') as HTMLTextAreaElement).value.length)
    const t = ev.target as HTMLInputElement
    if (t.name === 'sticker') postage.textContent = glyph(t.value as Sticker)
  }
  const onSubmit = async (ev: SubmitEvent): Promise<void> => {
    ev.preventDefault()
    if (!on || busy) return
    const f = new FormData(form)
    const nickname = String(f.get('nickname') ?? '').trim()
    const message = String(f.get('message') ?? '').trim()
    const sticker = String(f.get('sticker') ?? 'heart')
    if (!nickname || !message) {
      say(L('닉네임과 메시지를 적어 주세요.', 'Please write a nickname and a message.'), 'error')
      return
    }
    busy = true
    form.classList.add('is-sending')
    form.classList.remove('is-shake')
    say(L('보내는 중…', 'Sending…'))
    try {
      const rows = await rpc<{ id: number; status: string }[]>('guestbook_submit', { p_nickname: nickname, p_message: message, p_sticker: sticker, p_client: me })
      const st = rows[0]?.status
      // Only now — the server has it — the letter is stamped, folded into an envelope and posted.
      const done = st === 'approved'
        ? L('편지가 도착했어요! 게시판에 붙었어요 ♡', 'Your letter has arrived! It is on the board ♡')
        : L('편지가 도착했어요! 관리자 확인 후 공개됩니다.', 'Your letter has arrived! It will be shown after the studio checks it.')
      const kind = st === 'approved' ? 'ok' : 'wait'
      form.classList.add('is-stamped')
      audio.unlock()
      audio.play('guestbook_post', 0.4)
      const arrive = (): void => {
        flying?.remove()
        flying = null
        box.classList.add('has-mail')
        momo.cheer()
        say(done, kind)
        form.reset()
        postage.textContent = glyph('heart')
        count.textContent = '0'
        form.classList.remove('is-open', 'is-stamped', 'is-sent', 'is-folding')
        form.hidden = true
        box.setAttribute('aria-expanded', 'false')
      }
      if (motion.reduced) {
        arrive()
      } else {
        say(L('우편함에 넣는 중…', 'Posting it…'))
        later(() => {
          form.classList.add('is-folding')
          try {
            flying = postLetter(desk, form.querySelector<HTMLElement>('.gb-letter__paper')!, box, sticker as Sticker)
          } catch {
            flying = null
          }
          if (!inView(box)) box.scrollIntoView({ block: 'center', behavior: 'smooth' })
        }, 520)
        later(arrive, 520 + FLIGHT_MS)
      }
      later(() => box.classList.remove('has-mail'), (motion.reduced ? 0 : 520 + FLIGHT_MS) + 2200)
      // The lists change once the letter is in the box, not while it is still in the air.
      await new Promise<void>((r) => { later(r, 520 + FLIGHT_MS + 40) })
      await reload()
    } catch (e) {
      form.classList.add('is-shake')
      say(friendly(e), 'error')
    } finally {
      busy = false
      form.classList.remove('is-sending')
    }
  }

  const reportForm = (id: string): string => `<form class="gb-report" data-report-form="${id}">
      <fieldset><legend>${L('어떤 점이 문제인가요?', 'What is wrong with it?')}</legend>
      ${REASONS.map(([ko, en], i) => `<label><input type="radio" name="reason" value="${esc(ko)}"${i === 0 ? ' checked' : ''}> ${L(ko, en)}</label>`).join('')}
      </fieldset>
      <div class="gb-report__actions"><button type="submit" class="gb-chip gb-chip--strong">${L('신고 보내기', 'Send report')}</button><button type="button" class="gb-chip" data-report-cancel>${L('취소', 'Cancel')}</button></div>
    </form>`

  const onClick = async (ev: MouseEvent): Promise<void> => {
    const t = ev.target as HTMLElement
    if (t.closest('[data-gb-open]')) {
      if (form.hidden) open()
      else close()
      return
    }
    if (t.closest('[data-gb-close]')) {
      close()
      return
    }
    if (t.closest('[data-gb-more]')) {
      await load()
      return
    }
    if (!on) return
    const rep = t.closest<HTMLButtonElement>('[data-report]')
    if (rep) {
      const tools = rep.parentElement!
      if (!tools.querySelector('[data-report-form]')) tools.insertAdjacentHTML('beforeend', reportForm(rep.dataset['report']!))
      rep.hidden = true
      tools.querySelector<HTMLInputElement>('input[name="reason"]')?.focus()
      return
    }
    const cancel = t.closest('[data-report-cancel]')
    if (cancel) {
      const tools = cancel.closest('.gb-note__tools')!
      tools.querySelector('[data-report-form]')?.remove()
      const b = tools.querySelector<HTMLButtonElement>('[data-report]')
      if (b) { b.hidden = false; b.focus() }
      return
    }
    const del = t.closest<HTMLButtonElement>('[data-delete-req]')
    if (del && !del.disabled) {
      // Two presses: the first asks, the second sends.
      if (del.dataset['armed'] !== '1') {
        del.dataset['armed'] = '1'
        del.textContent = L('정말 지울까요? 한 번 더 눌러 주세요', 'Sure? Press again to ask')
        del.classList.add('gb-chip--strong')
        return
      }
      del.disabled = true
      try {
        const ok = await rpc<boolean>('guestbook_delete_request', { p_id: Number(del.dataset['deleteReq']), p_client: me })
        say(ok ? L('삭제를 요청했어요. 게시판에서 바로 내렸고, 관리자가 곧 지워요.', 'Removal requested. It is off the board now and the studio will delete it.')
          : L('이 브라우저에서 쓴 편지가 아니에요.', 'That letter was not written from this browser.'), ok ? 'ok' : 'error')
        await reload()
      } catch (e) {
        del.disabled = false
        say(friendly(e), 'error')
      }
    }
  }

  const onReport = async (ev: SubmitEvent): Promise<void> => {
    const f = (ev.target as HTMLElement).closest<HTMLFormElement>('[data-report-form]')
    if (!f) return
    ev.preventDefault()
    const id = Number(f.dataset['reportForm'])
    const reason = String(new FormData(f).get('reason') ?? '')
    const tools = f.parentElement!
    try {
      await rpc('guestbook_report', { p_id: id, p_reason: reason, p_client: me })
      tools.innerHTML = `<span class="gb-badge gb-badge--hidden" role="status">${L('신고했어요. 관리자가 살펴볼게요.', 'Reported. The studio will take a look.')}</span>`
    } catch (e) {
      tools.innerHTML = `<span class="gb-badge gb-badge--gone" role="status">${esc(friendly(e))}</span>`
    }
  }
  const submit = (ev: SubmitEvent): void => {
    if ((ev.target as HTMLElement).closest('[data-report-form]')) void onReport(ev)
    else if (ev.target === form) void onSubmit(ev)
  }
  const onKey = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape' && !form.hidden && form.contains(document.activeElement)) close()
  }

  form.addEventListener('input', onInput)
  host.addEventListener('submit', submit)
  host.addEventListener('click', onClick)
  host.addEventListener('keydown', onKey)
  void loadMine().then(load)
  return () => {
    for (const id of timers) clearTimeout(id)
    flying?.remove()
    momo.destroy()
    form.removeEventListener('input', onInput)
    host.removeEventListener('submit', submit)
    host.removeEventListener('click', onClick)
    host.removeEventListener('keydown', onKey)
  }
}
