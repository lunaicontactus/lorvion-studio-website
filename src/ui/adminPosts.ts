/**
 * The admin page's writing desk (12-11): notices, studio news, the diary and
 * the photo album, and the picture library behind them — one editor for all
 * four, one uploader (src/systems/media.ts).
 *
 *  - The list: search, status filter, the trash; each row's title, kind,
 *    date, status, last change, pin, and its actions.
 *  - The editor: title, date, Korean and English text with Bold / Link /
 *    Picture buttons (src/render/richText.ts — never HTML), category and work
 *    (diary), album (photo), link, pin, important (notice), pictures by
 *    file, drag and drop, several at once or the phone's camera, with
 *    progress, order, cover, caption and description; a live preview.
 *  - Safe saving: one save at a time; the server refuses to overwrite a
 *    newer version; what is typed is kept on this device until it is saved
 *    (3 days at most, wiped on sign-out) and a page close asks first.
 *  - After every change that can show or hide a picture, the public bucket
 *    is brought in line (syncMedia).
 */
import { esc } from '@/render/pages'
import { L } from '@/systems/i18n'
import { friendly, photoUrl, BackendError } from '@/systems/backend'
import { PROJECTS } from '@/data/projects'
import { ALBUMS } from '@/data/photos'
import { DIARY_KINDS } from '@/data/diary'
import { richHtml, plainText, pictureIds, type MediaRef } from '@/render/richText'
import * as media from '@/systems/media'

export type PostKind = 'notice' | 'update' | 'diary' | 'photo'
export const POST_KINDS: readonly (readonly [PostKind, string, string])[] = [
  ['notice', '공지', 'Notices'], ['update', '스튜디오 소식', 'Studio news'], ['diary', '개발일지 · 일기', 'Dev diary'], ['photo', '사진첩', 'Photo album'],
]

interface MediaItem { id: string; path: string; w: number; h: number; role: 'gallery' | 'body'; position: number; caption: string | null; alt: string | null; public?: boolean }
export interface PostRow {
  id: number; kind: PostKind; title: string; title_en: string | null; body: string; body_en: string | null; image: string | null; image_alt: string | null
  tag: string | null; link: string | null; pinned: boolean; status: string; post_date: string; created_at: string; updated_at: string
  published_at: string | null; important: boolean; category: string | null; deleted_at: string | null; media: MediaItem[]; revision: number
}
interface LibRow { id: string; path: string; mime: string; bytes: number; width: number; height: number; state: string; is_public: boolean; original_name: string | null; created_at: string; used_by: number[] }

export interface Desk {
  render(kind: PostKind): Promise<string>
  library(): Promise<string>
  click(el: HTMLElement): Promise<boolean>
  submit(form: HTMLFormElement, submitter: HTMLElement | null): Promise<boolean>
  input(e: Event): void
  /** A file input changed or files were dropped. */
  files(list: FileList | File[], where: HTMLElement): Promise<void>
  /** Typed and not saved: the page asks before it closes. */
  dirty(): boolean
  /** Forget every unsaved draft on this device (sign-out). */
  wipe(): void
  afterRender(): void
}

interface Ctx {
  call: <T>(fn: string, args?: Record<string, unknown>) => Promise<T>
  token: () => string
  say: (msg: string, bad?: boolean) => void
  sec: () => HTMLElement
  rerender: () => Promise<void>
}

const DRAFT = 'eungarage:admin-draft:'
const DRAFT_TTL = 3 * 24 * 3600_000
const t = (iso: string | null): string => String(iso ?? '').replace('T', ' ').slice(0, 16)
const v = (s: string | null | undefined): string => esc(s ?? '')
const STATUS: Readonly<Record<string, readonly [string, string]>> = { draft: ['초안', 'Draft'], published: ['공개', 'Public'], hidden: ['비공개', 'Private'] }
const pill = (s: string): string => `<span class="adm-pill adm-pill--${esc(s)}">${esc(L(...(STATUS[s] ?? [s, s])))}</span>`
const kindName = (k: string): string => { const x = POST_KINDS.find(([id]) => id === k); return x ? L(x[1], x[2]) : k }
const today = (): string => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)

export function createDesk(ctx: Ctx): Desk {
  let kind: PostKind = 'notice'
  let rows: PostRow[] = []
  let filter = ''
  let query = ''
  let trash = false
  let editing: PostRow | null = null
  let open = false
  let items: MediaItem[] = []
  let dirty = false
  let busy = false
  /** The version the writing in the editor started from: the server's, or a restored draft's. */
  let base: number | null = null
  let previewTimer = 0
  const previews = new Map<string, string>()

  const draftKey = (): string => `${DRAFT}${kind}:${editing?.id ?? 'new'}`
  const form = (): HTMLFormElement | null => ctx.sec().querySelector<HTMLFormElement>('[data-form="post"]')

  const sync = async (): Promise<void> => {
    try {
      const r = await media.syncMedia(ctx.call, ctx.token())
      if (r.failed) ctx.say(L(`사진 ${r.failed}장을 공개 저장소에 반영하지 못했어요. 「사진 공개 다시 맞추기」를 눌러 주세요.`, `${r.failed} picture(s) could not be synced. Press "Sync pictures".`), true)
    } catch (e) {
      ctx.say(friendly(e), true)
    }
  }

  // ── what is typed, kept until saved ──
  const snapshot = (): Record<string, unknown> | null => {
    const f = form()
    if (!f) return null
    const d: Record<string, unknown> = Object.fromEntries(new FormData(f).entries())
    d['pinned'] = f.querySelector<HTMLInputElement>('[name=pinned]')?.checked ?? false
    d['important'] = f.querySelector<HTMLInputElement>('[name=important]')?.checked ?? false
    d['__items'] = items
    d['__updated'] = base
    return d
  }
  const keep = (): void => {
    const d = snapshot()
    if (!d) return
    try { localStorage.setItem(draftKey(), JSON.stringify({ at: Date.now(), d })) } catch { /* full or private mode */ }
  }
  const kept = (): { at: number; d: Record<string, unknown> } | null => {
    try {
      const raw = localStorage.getItem(draftKey())
      if (!raw) return null
      const x = JSON.parse(raw) as { at: number; d: Record<string, unknown> }
      if (Date.now() - x.at > DRAFT_TTL) { localStorage.removeItem(draftKey()); return null }
      return x
    } catch { return null }
  }
  const drop = (): void => { try { localStorage.removeItem(draftKey()) } catch { /* ignore */ } }
  const wipe = (): void => {
    try { for (const k of Object.keys(localStorage)) if (k.startsWith(DRAFT)) localStorage.removeItem(k) } catch { /* ignore */ }
    dirty = false
  }

  // ── the list ──
  const listHtml = (): string => {
    const tr = (p: PostRow): string => {
      const pics = p.media.length
      return `<tr data-post="${p.id}">
        <td><b>${esc(p.title)}</b>${p.important ? ` <span class="adm-pill adm-pill--hot">${L('중요', 'Important')}</span>` : ''}${p.pinned ? ` <span class="adm-pill">${L('고정', 'Pinned')}</span>` : ''}
          <small class="adm-sub">${esc(plainText(p.body).slice(0, 70))}${pics ? ` · ${L('사진', 'pictures')} ${pics}` : ''}</small></td>
        <td>${esc(kindName(p.kind))}</td><td>${esc(p.post_date)}</td><td>${p.deleted_at ? `<span class="adm-pill adm-pill--gone">${L('휴지통', 'Trash')}</span>` : pill(p.status)}</td><td><small>${esc(t(p.updated_at))}</small></td>
        <td class="adm-actions">${p.deleted_at
          ? `<button type="button" data-desk="restore">${L('복구', 'Restore')}</button><button type="button" class="adm-danger" data-desk="purge" data-armable>${L('완전 삭제', 'Delete for good')}</button>`
          : `<button type="button" data-desk="edit">${L('수정', 'Edit')}</button>
             ${p.status === 'published' ? `<button type="button" data-desk="status" data-status="hidden">${L('비공개로', 'Unpublish')}</button>` : `<button type="button" data-desk="status" data-status="published">${L('공개', 'Publish')}</button>`}
             ${p.status !== 'draft' ? `<button type="button" data-desk="status" data-status="draft">${L('초안으로', 'To draft')}</button>` : ''}
             ${p.status === 'published' ? `<a href="${p.kind === 'photo' ? `/photo.html#post-${p.id}` : `/diary.html#post-${p.id}`}" target="_blank" rel="noopener">${L('사이트에서 보기', 'View')}</a>` : ''}
             <button type="button" class="adm-danger" data-desk="delete" data-armable data-arm-text="${L('한 번 더 누르면 휴지통으로 (복구 가능)', 'Press again: to the trash (restorable)')}">${L('삭제', 'Delete')}</button>`}</td>
      </tr>`
    }
    return `<form class="adm-filter" data-form="desk-filter" role="search">
        <label>${L('검색', 'Search')} <input type="search" name="q" value="${v(query)}" placeholder="${L('제목 · 내용', 'Title · text')}"></label>
        <label>${L('상태', 'Status')} <select name="status">${[['', '전체', 'All'], ['draft', '초안', 'Drafts'], ['published', '공개', 'Public'], ['hidden', '비공개', 'Private']].map(([id, ko, en]) => `<option value="${id}"${id === filter ? ' selected' : ''}>${L(ko!, en!)}</option>`).join('')}</select></label>
        <label class="adm-check"><input type="checkbox" name="trash"${trash ? ' checked' : ''}> ${L('휴지통 보기', 'Show trash')}</label>
        <button type="submit">${L('찾기', 'Find')}</button>
      </form>
      <div class="adm-table-wrap"><table class="adm-table adm-posts">
        <thead><tr><th>${L('제목', 'Title')}</th><th>${L('종류', 'Kind')}</th><th>${L('날짜', 'Date')}</th><th>${L('상태', 'Status')}</th><th>${L('수정', 'Updated')}</th><th>${L('할 일', 'Actions')}</th></tr></thead>
        <tbody>${rows.map(tr).join('') || `<tr><td colspan="6" class="adm-empty">${trash ? L('휴지통이 비었어요.', 'The trash is empty.') : L('아직 없어요.', 'None yet.')}</td></tr>`}</tbody>
      </table></div>`
  }

  // ── the editor ──
  const projectOptions = (sel: string | null): string => [['', 'EUNGARAGE'], ...PROJECTS.map((p) => [p.id, p.title] as const)]
    .map(([id, name]) => `<option value="${esc(id)}"${(sel ?? '') === id ? ' selected' : ''}>${esc(name)}</option>`).join('')
  const editorHtml = (): string => {
    const p = editing
    const photo = kind === 'photo'
    const kd = kept()
    const d = (k: string, fallback: string | null | undefined): string => v(kd ? String(kd.d[k] ?? '') : fallback)
    return `<form class="adm-card adm-editor" data-form="post" novalidate>
      <h3>${p ? `${L('수정', 'Edit')} · ${esc(p.title)}` : L(`새 ${kindName(kind)} (초안으로 저장돼요)`, `New ${kindName(kind)} (saved as a draft)`)}</h3>
      ${kd ? `<p class="adm-note" data-kept>${L(`저장하지 않은 내용을 이 기기에서 되살렸어요 (${new Date(kd.at).toLocaleString()}).`, `Unsaved writing restored from this device (${new Date(kd.at).toLocaleString()}).`)} <button type="button" data-desk="discard">${L('버리기', 'Discard')}</button></p>` : ''}
      <div class="adm-editor__grid">
        <label class="adm-span">${L('제목', 'Title')} * <input name="title" maxlength="80" required value="${d('title', p?.title)}"></label>
        <label>${L('날짜', 'Date')} <input type="date" name="post_date" value="${d('post_date', p?.post_date ?? today())}"></label>
        ${photo ? `<label>${L('앨범', 'Album')} <select name="tag">${ALBUMS.map((a) => `<option value="${a.id}"${(d('tag', p?.tag ?? 'garage')) === a.id ? ' selected' : ''}>${esc(L(a.ko, a.en))}</option>`).join('')}</select></label>`
          : kind === 'notice' ? '' : `<label>${L('프로젝트', 'Work')} <select name="tag">${projectOptions(kd ? String(kd.d['tag'] ?? '') : p?.tag ?? null)}</select></label>`}
        ${kind === 'diary' ? `<label>${L('분류', 'Category')} <select name="category">${DIARY_KINDS.map((c) => `<option${(d('category', p?.category ?? '개발 진행')) === esc(c) ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label>` : ''}
        <label>${L('링크 (선택)', 'Link (optional)')} <input name="link" maxlength="300" placeholder="/works/lunai.html ${L('또는', 'or')} https://…" value="${d('link', p?.link)}"></label>
        <label class="adm-check"><input type="checkbox" name="pinned"${(kd ? kd.d['pinned'] : p?.pinned) ? ' checked' : ''}> ${L('맨 위에 고정', 'Pin to top')}</label>
        ${kind === 'notice' ? `<label class="adm-check"><input type="checkbox" name="important"${(kd ? kd.d['important'] : p?.important) ? ' checked' : ''}> ${L('중요 공지 (홈에 먼저 표시)', 'Important (first on the home page)')}</label>` : ''}
      </div>
      <div class="adm-pics" data-drop>
        <p><b>${photo ? L('사진 (첫 사진이 대표 사진)', 'Pictures (the first is the cover)') : L('사진 넣기', 'Pictures')}</b> — ${L('여기로 끌어다 놓거나', 'drop them here, or')}
          <label class="adm-btn">${L('파일 고르기', 'Choose files')}<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" multiple data-files hidden></label>
          <label class="adm-btn">${L('카메라로 찍기', 'Take a photo')}<input type="file" accept="image/*" capture="environment" data-files hidden></label>
          <label class="adm-check"><input type="checkbox" name="full"> ${L('원본 크기 유지 (포스터 · 그림)', 'Keep full size (posters, art)')}</label></p>
        <p class="adm-hint">${L('JPG · PNG · WebP · HEIC(iPhone Safari). 올리기 전에 이 기기에서 위치 · 카메라 정보를 지우고 크기를 맞춰요.', 'JPG · PNG · WebP · HEIC (iPhone Safari). Location and camera data are removed on this device before upload.')}</p>
        <ol class="adm-upq" data-upq></ol>
        <ol class="adm-gallery" data-gallery>${galleryHtml()}</ol>
      </div>
      <div class="adm-editor__text">
        <div class="adm-toolbar" role="toolbar" aria-label="${L('글 꾸미기', 'Formatting')}">
          <button type="button" data-desk="bold"><b>B</b> ${L('굵게', 'Bold')}</button>
          <button type="button" data-desk="link">🔗 ${L('링크', 'Link')}</button>
          <button type="button" data-desk="pic">🖼 ${L('사진 넣기', 'Picture')}</button>
        </div>
        <label>${photo ? L('설명', 'Description') : L('본문', 'Text')} <textarea name="body" rows="${photo ? 3 : 10}" maxlength="20000" data-body>${d('body', p?.body)}</textarea></label>
        <details${p?.title_en || p?.body_en ? ' open' : ''}><summary>${L('영어 (선택)', 'English (optional)')}</summary>
          <label>${L('영어 제목', 'English title')} <input name="title_en" maxlength="120" value="${d('title_en', p?.title_en)}"></label>
          <label>${L('영어 본문', 'English text')} <textarea name="body_en" rows="${photo ? 2 : 6}" maxlength="24000" data-body>${d('body_en', p?.body_en)}</textarea></label>
        </details>
        <details${p?.image ? ' open' : ''}><summary>${L('예전 방식: 그림 주소', 'Old way: a picture address')}</summary>
          <label>${L('그림 주소', 'Picture address')} <input name="image" maxlength="300" placeholder="/assets/images/… ${L('또는', 'or')} https://…" value="${d('image', p?.image)}"></label>
          <label>${L('그림 설명', 'Picture description')} <input name="image_alt" maxlength="120" value="${d('image_alt', p?.image_alt)}"></label>
        </details>
      </div>
      <section class="adm-preview" aria-label="${L('미리보기', 'Preview')}"><h4>${L('미리보기', 'Preview')}</h4><div class="diary-note__page" data-preview></div></section>
      <p class="adm-savestate" data-savestate role="status" aria-live="polite">${p ? L(`마지막 저장 ${t(p.updated_at)}`, `Last saved ${t(p.updated_at)}`) : ''}</p>
      <div class="adm-actions">
        <button type="submit" class="adm-primary" data-save="draft">${p ? L('저장', 'Save') : L('초안 저장', 'Save draft')}</button>
        <button type="submit" data-save="publish">${L('저장하고 공개', 'Save and publish')}</button>
        <button type="button" data-desk="close">${L('닫기', 'Close')}</button>
      </div>
    </form>`
  }
  function galleryHtml(): string {
    const list = kind === 'photo' ? items.filter((i) => i.role === 'gallery') : items
    return list.map((m, i) => `<li data-item="${esc(m.id)}">
      <img src="${esc(previews.get(m.id) ?? '')}" alt="" width="96" height="72" data-thumb="${esc(m.path)}">
      <div>
        ${kind === 'photo' && i === 0 ? `<span class="adm-pill adm-pill--published">${L('대표', 'Cover')}</span>` : ''}
        <label>${L('사진 설명', 'Caption')} <input data-cap maxlength="200" value="${v(m.caption)}"></label>
        <label>${L('대체 텍스트', 'Alt text')} <input data-alt maxlength="200" value="${v(m.alt)}"></label>
        <span class="adm-actions">
          ${kind === 'photo' ? `<button type="button" data-desk="up" aria-label="${L('앞으로', 'Earlier')}">↑</button><button type="button" data-desk="down" aria-label="${L('뒤로', 'Later')}">↓</button>${i ? `<button type="button" data-desk="cover">${L('대표로', 'Make cover')}</button>` : ''}`
            : `<button type="button" data-desk="insert">${L('본문에 넣기', 'Put in text')}</button>`}
          <button type="button" data-desk="unpick">${L('빼기', 'Remove')}</button>
        </span>
      </div></li>`).join('')
  }

  const loadThumbs = (): void => {
    for (const img of ctx.sec().querySelectorAll<HTMLImageElement>('img[data-thumb]')) {
      if (img.getAttribute('src')) continue
      const li = img.closest<HTMLElement>('[data-item],[data-lib]')
      const id = li?.dataset['item'] ?? li?.dataset['lib'] ?? ''
      void media.preview(img.dataset['thumb']!, ctx.token()).then((u) => { previews.set(id, u); img.src = u; schedulePreview() }).catch(() => { img.alt = '?' })
    }
  }

  const paintPreview = (): void => {
    const f = form()
    const out = f?.querySelector<HTMLElement>('[data-preview]')
    if (!f || !out) return
    const map = new Map<string, MediaRef>(items.map((m) => [m.id, { url: previews.get(m.id) ?? '', w: m.w, h: m.h, alt: m.alt }]))
    const body = f.querySelector<HTMLTextAreaElement>('[name=body]')!.value
    const title = f.querySelector<HTMLInputElement>('[name=title]')!.value
    const gallery = kind === 'photo' ? items.filter((m) => m.role === 'gallery').map((m) => `![${m.caption ?? ''}](media:${m.id})`).join('\n') : ''
    out.innerHTML = `<h5>${esc(title || L('(제목 없음)', '(no title)'))}</h5>${richHtml(`${gallery}\n${body}`, map)}`
  }
  function schedulePreview(): void {
    clearTimeout(previewTimer)
    previewTimer = window.setTimeout(paintPreview, 150)
  }

  const readItems = (): void => {
    for (const li of ctx.sec().querySelectorAll<HTMLElement>('[data-item]')) {
      const it = items.find((m) => m.id === li.dataset['item'])
      if (!it) continue
      it.caption = li.querySelector<HTMLInputElement>('[data-cap]')?.value.trim() || null
      it.alt = li.querySelector<HTMLInputElement>('[data-alt]')?.value.trim() || null
    }
  }
  const repaintGallery = (): void => {
    const g = ctx.sec().querySelector<HTMLElement>('[data-gallery]')
    if (g) g.innerHTML = galleryHtml()
    loadThumbs()
    schedulePreview()
  }

  const insertAtCursor = (text: string): void => {
    const ta = ctx.sec().querySelector<HTMLTextAreaElement>('[name=body]')
    if (!ta) return
    const s = ta.selectionStart ?? ta.value.length
    const e = ta.selectionEnd ?? s
    ta.setRangeText(text, s, e, 'end')
    ta.focus()
    dirty = true
    keep()
    schedulePreview()
  }
  const wrapSelection = (before: string, after: string, placeholder: string): void => {
    const ta = ctx.sec().querySelector<HTMLTextAreaElement>('[name=body]')
    if (!ta) return
    const s = ta.selectionStart
    const e = ta.selectionEnd
    const sel = ta.value.slice(s, e) || placeholder
    ta.setRangeText(`${before}${sel}${after}`, s, e, 'select')
    ta.focus()
    dirty = true
    keep()
    schedulePreview()
  }

  const openEditor = async (p: PostRow | null): Promise<void> => {
    editing = p
    open = true
    const kd = kept()
    items = kd && Array.isArray(kd.d['__items']) ? (kd.d['__items'] as MediaItem[]) : (p?.media ?? []).map((m) => ({ ...m }))
    base = kd ? ((kd.d['__updated'] as number | null) ?? p?.revision ?? null) : p?.revision ?? null
    dirty = !!kd
    await ctx.rerender()
    form()?.scrollIntoView({ block: 'start' })
  }

  const load = async (): Promise<void> => {
    rows = await ctx.call<PostRow[]>('admin_posts', { p_kind: kind, p_status: filter || null, p_query: query || null, p_trash: trash })
  }

  const save = async (publish: boolean): Promise<void> => {
    const f = form()
    if (!f || busy) return
    readItems()
    const fd = new FormData(f)
    const s = (k: string): string => String(fd.get(k) ?? '').trim()
    const orNull = (k: string): string | null => s(k) || null
    if (!s('title')) { ctx.say(L('제목을 적어 주세요.', 'Please give it a title.'), true); f.querySelector<HTMLInputElement>('[name=title]')?.focus(); return }
    const link = s('link')
    if (link && !/^\/(?!\/)|^https:\/\//.test(link)) { ctx.say(L('링크는 /로 시작하는 사이트 주소나 https 주소만 돼요.', 'A link must be a site path (/…) or an https address.'), true); return }
    const body = String(fd.get('body') ?? '')
    const bodyEn = String(fd.get('body_en') ?? '')
    if (kind === 'photo' && !items.some((m) => m.role === 'gallery') && !s('image')) { ctx.say(L('사진을 한 장 이상 올려 주세요.', 'Please add at least one picture.'), true); return }
    // Pictures: the gallery in its order, then any placed in the text.
    const inText = new Set(pictureIds(`${body}\n${bodyEn}`))
    const list = (kind === 'photo' ? items.filter((m) => m.role === 'gallery') : items.filter((m) => inText.has(m.id) || m.role === 'gallery'))
      .map((m, i) => ({ id: m.id, role: kind === 'photo' ? 'gallery' : (inText.has(m.id) ? 'body' : 'gallery'), position: i, caption: m.caption, alt: m.alt }))
    for (const id of inText) if (!list.some((m) => m.id === id)) { ctx.say(L('본문에 있는 사진 하나가 이 글의 사진 목록에 없어요. 그 줄을 지우거나 사진을 다시 넣어 주세요.', 'A picture in the text is not among this post\'s pictures.'), true); return }
    busy = true
    const buttons = [...f.querySelectorAll<HTMLButtonElement>('[data-save]')]
    for (const b of buttons) b.disabled = true
    const state = f.querySelector<HTMLElement>('[data-savestate]')
    if (state) state.textContent = L('저장하는 중…', 'Saving…')
    keep()
    try {
      const id = await ctx.call<number>('admin_post_save', {
        p_id: editing?.id ?? null, p_kind: kind, p_title: s('title'), p_body: body, p_title_en: orNull('title_en'), p_body_en: bodyEn.trim() || null,
        p_image: orNull('image'), p_image_alt: orNull('image_alt'), p_tag: orNull('tag'), p_link: orNull('link'),
        p_pinned: fd.get('pinned') === 'on', p_post_date: orNull('post_date'), p_important: fd.get('important') === 'on',
        p_category: kind === 'diary' ? orNull('category') : null, p_media: list, p_expect_revision: editing ? base : null,
      })
      if (publish) await ctx.call('admin_post_status', { p_id: id, p_status: 'published' })
      drop()
      dirty = false
      open = false
      editing = null
      items = []
      await sync()
      await ctx.rerender()
      ctx.say(publish ? L('저장하고 공개했어요. 사이트에 바로 보여요.', 'Saved and published — it is on the site now.') : L('저장했어요. 「공개」를 눌러야 사이트에 보여요.', 'Saved. Press Publish to show it on the site.'))
    } catch (e) {
      // The writing stays in the form and on this device.
      const msg = e instanceof BackendError && e.code === '40001'
        ? L('다른 창에서 이 글이 먼저 바뀌었어요. 지금 쓴 내용은 이 기기에 남아 있어요 — 목록을 새로 열어 확인해 주세요.', 'This post was changed elsewhere first. Your writing is kept on this device — reopen the list to check.')
        : `${friendly(e)} ${L('쓴 내용은 그대로 남아 있어요.', 'Your writing is kept.')}`
      if (state) state.textContent = msg
      ctx.say(msg, true)
    } finally {
      busy = false
      for (const b of buttons) b.disabled = false
    }
  }

  const files = async (list: FileList | File[], where: HTMLElement): Promise<void> => {
    const f = form()
    if (!f) return
    const full = f.querySelector<HTMLInputElement>('[name=full]')?.checked ?? false
    const q = f.querySelector<HTMLElement>('[data-upq]')!
    const arr = [...list]
    void where
    for (const file of arr) {
      const li = document.createElement('li')
      li.innerHTML = `<span>${esc(file.name)}</span> <progress max="1" value="0"></progress> <small data-msg>${L('준비 중', 'Preparing')}</small>`
      q.append(li)
      const bar = li.querySelector('progress')!
      const msg = li.querySelector<HTMLElement>('[data-msg]')!
      try {
        const p = await media.prepare(file, { full })
        msg.textContent = L('올리는 중', 'Uploading')
        const stored = await media.upload(p, ctx.call, ctx.token(), (x) => { bar.value = x })
        if (!items.some((m) => m.id === stored.id)) {
          items.push({ id: stored.id, path: stored.path, w: p.width, h: p.height, role: kind === 'photo' ? 'gallery' : 'body', position: items.length, caption: null, alt: null })
          previews.set(stored.id, URL.createObjectURL(p.blob))
          if (kind !== 'photo') insertAtCursor(`\n![](media:${stored.id})\n`)
        }
        bar.value = 1
        msg.textContent = stored.existing ? L('이미 있던 사진을 썼어요', 'Already stored — reused') : L('완료', 'Done')
        dirty = true
        keep()
        repaintGallery()
      } catch (e) {
        li.dataset['bad'] = '1'
        msg.textContent = e instanceof media.PictureError ? e.message : friendly(e)
        if (e instanceof BackendError && e.code === 'PGRST301') throw e
      }
    }
  }

  const library = async (): Promise<string> => {
    const [lib, out] = await Promise.all([ctx.call<LibRow[]>('admin_media_list', { p_limit: 500 }), ctx.call<{ id: string; stale: boolean }[]>('admin_media_sync')])
    const stale = new Set(out.filter((r) => r.stale).map((r) => r.id))
    const kb = (n: number): string => (n > 1048576 ? `${(n / 1048576).toFixed(1)}MB` : `${Math.round(n / 1024)}KB`)
    return `<h2>${L('사진 보관함', 'Picture library')}</h2>
      <p class="adm-hint">${L('올린 사진 전부예요. 글에서 쓰는 사진은 지울 수 없어요 (그 글에서 먼저 빼 주세요). 공개 글에 쓰인 사진만 방문자에게 보여요.', 'Every uploaded picture. One in use cannot be deleted (remove it from the post first). Only pictures in published posts are visible to visitors.')}</p>
      <p class="adm-actions"><button type="button" data-desk="sync">${L('사진 공개 다시 맞추기', 'Sync pictures')}</button>
        ${stale.size ? `<span class="adm-pill adm-pill--hot">${L(`정리할 사진 ${stale.size}장 (아래 「정리 필요」)`, `${stale.size} to clean up`)}</span>` : ''}</p>
      <ol class="adm-lib">${lib.map((m) => `<li data-lib="${esc(m.id)}">
        <img alt="" width="160" height="120" ${m.state === 'ready' ? `data-thumb="${esc(m.path)}"` : ''}>
        <p><small>${esc(m.original_name ?? m.path)}<br>${m.width}×${m.height} · ${kb(m.bytes)} · ${esc(m.mime.replace('image/', ''))}</small></p>
        <p>${m.is_public ? `<a class="adm-pill adm-pill--published" href="${esc(photoUrl(m.path))}" target="_blank" rel="noopener">${L('공개 중', 'Public')}</a>` : `<span class="adm-pill">${L('비공개', 'Private')}</span>`}
          ${m.state === 'pending' ? `<span class="adm-pill adm-pill--hidden">${L('올리기 미완료', 'Upload unfinished')}</span>` : ''}
          ${stale.has(m.id) ? `<span class="adm-pill adm-pill--hot">${L('정리 필요', 'Clean up')}</span>` : ''}
          ${m.used_by.length ? `<small>${L('사용 글', 'Used by')} ${m.used_by.map((id) => `#${id}`).join(' ')}</small>` : ''}</p>
        ${m.used_by.length ? '' : `<button type="button" class="adm-danger" data-desk="forget" data-armable>${L('사진 삭제', 'Delete picture')}</button>`}
      </li>`).join('') || `<li class="adm-empty">${L('아직 올린 사진이 없어요.', 'No pictures yet.')}</li>`}</ol>`
  }

  return {
    async render(k: PostKind): Promise<string> {
      if (k !== kind) { kind = k; open = false; editing = null; items = []; filter = ''; query = ''; trash = false }
      await load()
      return `<h2>${esc(kindName(kind))}</h2>
        <p class="adm-hint">${kind === 'photo' ? L('사진은 photo.html 사진첩에, 공개하면 바로 보여요. 사진이 여러 장이면 한 장씩 폴라로이드로 나가요.', 'Photos go to photo.html at once when published; each picture is its own polaroid.')
          : kind === 'diary' ? L('공개한 글은 diary.html 일기장에 바로 보여요 (다시 배포할 필요 없음).', 'Published entries show on diary.html at once — no redeploy.')
            : L('공개한 글은 홈 소식과 diary.html 에 바로 보여요.', 'Published posts show on the home page news and diary.html at once.')}</p>
        ${open ? editorHtml() : `<p><button type="button" class="adm-primary" data-desk="new">＋ ${L(`새 ${kindName(kind)} 쓰기`, `New ${kindName(kind)}`)}</button></p>`}
        ${listHtml()}`
    },
    library,
    afterRender(): void {
      loadThumbs()
      if (open) paintPreview()
    },
    async click(el: HTMLElement): Promise<boolean> {
      const b = el.closest<HTMLElement>('[data-desk]')
      if (!b) return false
      const act = b.dataset['desk']
      const row = (): PostRow | undefined => rows.find((r) => r.id === Number(b.closest<HTMLElement>('[data-post]')?.dataset['post']))
      const item = (): MediaItem | undefined => items.find((m) => m.id === b.closest<HTMLElement>('[data-item]')?.dataset['item'])
      try {
        switch (act) {
          case 'new': await openEditor(null); return true
          case 'edit': { const r = row(); if (r) await openEditor(r); return true }
          case 'close':
            if (dirty && !confirm(L('저장하지 않은 내용이 있어요. 닫을까요? (이 기기에는 3일 동안 남아 있어요)', 'Unsaved writing. Close anyway? (Kept on this device for 3 days.)'))) return true
            open = false; editing = null; items = []; dirty = false
            await ctx.rerender()
            return true
          case 'discard': drop(); dirty = false; items = (editing?.media ?? []).map((m) => ({ ...m })); base = editing?.revision ?? null; await ctx.rerender(); return true
          case 'status': {
            const r = row()
            if (!r) return true
            await ctx.call('admin_post_status', { p_id: r.id, p_status: b.dataset['status'] })
            await sync()
            await ctx.rerender()
            ctx.say(b.dataset['status'] === 'published' ? L('공개했어요. 사이트에 바로 보여요.', 'Published — on the site now.') : L('바꿨어요.', 'Changed.'))
            return true
          }
          case 'delete': {
            const r = row()
            if (!r) return true
            await ctx.call('admin_post_delete', { p_id: r.id })
            await sync()
            await ctx.rerender()
            ctx.say(L('휴지통으로 옮겼어요. 「휴지통 보기」에서 되살릴 수 있어요.', 'Moved to the trash. "Show trash" can restore it.'))
            return true
          }
          case 'restore': { const r = row(); if (r) { await ctx.call('admin_post_restore', { p_id: r.id }); await ctx.rerender(); ctx.say(L('초안으로 되살렸어요.', 'Restored as a draft.')) } return true }
          case 'purge': { const r = row(); if (r) { await ctx.call('admin_post_delete', { p_id: r.id, p_purge: true }); await ctx.rerender(); ctx.say(L('완전히 지웠어요. 사진은 사진 보관함에 남아 있어요.', 'Deleted for good. Its pictures stay in the library.')) } return true }
          case 'bold': wrapSelection('**', '**', L('굵은 글씨', 'bold text')); return true
          case 'link': {
            const url = prompt(L('링크 주소 (/로 시작하는 사이트 주소 또는 https://…)', 'Link (/… on this site, or https://…)'), 'https://')
            if (!url) return true
            if (!/^\/(?!\/)|^https:\/\/\S+$/.test(url.trim())) { ctx.say(L('링크는 /… 또는 https://… 만 돼요.', 'Only /… or https://… links.'), true); return true }
            wrapSelection('[', `](${url.trim()})`, L('링크 글씨', 'link text'))
            return true
          }
          case 'pic': form()?.querySelector<HTMLInputElement>('input[data-files][multiple]')?.click(); return true
          case 'insert': { const m = item(); if (m) insertAtCursor(`\n![${m.caption ?? ''}](media:${m.id})\n`); return true }
          case 'unpick': { readItems(); const m = item(); if (m) { items = items.filter((x) => x !== m); dirty = true; keep(); repaintGallery() } return true }
          case 'up': case 'down': case 'cover': {
            readItems()
            const m = item()
            if (!m) return true
            const g = items.filter((x) => x.role === 'gallery')
            const i = g.indexOf(m)
            const j = act === 'cover' ? 0 : act === 'up' ? i - 1 : i + 1
            if (j < 0 || j >= g.length) return true
            g.splice(i, 1)
            g.splice(j, 0, m)
            items = [...g, ...items.filter((x) => x.role !== 'gallery')]
            dirty = true; keep(); repaintGallery()
            return true
          }
          case 'sync': {
            const r = await media.syncMedia(ctx.call, ctx.token())
            await ctx.rerender()
            ctx.say(L(`맞췄어요: 공개 ${r.published} · 내림 ${r.withdrawn}${r.failed ? ` · 실패 ${r.failed}` : ''}`, `Synced: ${r.published} published · ${r.withdrawn} withdrawn${r.failed ? ` · ${r.failed} failed` : ''}`), r.failed > 0)
            return true
          }
          case 'forget': {
            const id = b.closest<HTMLElement>('[data-lib]')?.dataset['lib']
            if (!id) return true
            await media.forget(id, ctx.call, ctx.token())
            await ctx.rerender()
            ctx.say(L('사진을 지웠어요.', 'Picture deleted.'))
            return true
          }
        }
      } catch (e) {
        if (e instanceof BackendError && e.code === 'PGRST301') throw e
        ctx.say(friendly(e), true)
      }
      return true
    },
    async submit(f: HTMLFormElement, submitter: HTMLElement | null): Promise<boolean> {
      if (f.dataset['form'] === 'desk-filter') {
        const fd = new FormData(f)
        query = String(fd.get('q') ?? '').trim()
        filter = String(fd.get('status') ?? '')
        trash = fd.get('trash') === 'on'
        await ctx.rerender()
        return true
      }
      if (f.dataset['form'] !== 'post') return false
      await save(submitter?.dataset['save'] === 'publish')
      return true
    },
    input(e: Event): void {
      const el = e.target as HTMLElement
      if (!el.closest('[data-form="post"]')) return
      if (el.matches('input[type=file]')) return
      if (el.closest('[data-item]')) readItems()
      dirty = true
      keep()
      schedulePreview()
    },
    files,
    dirty: () => dirty && open,
    wipe,
  }
}
