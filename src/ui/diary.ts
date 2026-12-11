/**
 * DIARY page behaviour (EUNGARAGE 2.0, PART 15): a minihompy diary. A month
 * calendar with the days that have an entry, folders by game, the kind
 * filter, and an older / newer pager inside each entry. The three filters
 * combine; the line above the list says what is showing. Opening a note by
 * its address (diary.html#<id>) opens it; `?kind=notice` starts on notices.
 */
import { diaryHtml } from '@/render/pages2'
import { DIARY, DIARY_KINDS, type DiaryEntry } from '@/data/diary'
import { PROJECTS } from '@/data/projects'
import { L, isEn } from '@/systems/i18n'

const KIND_QUERY: Readonly<Record<string, string>> = { notice: '공지사항', update: '업데이트' }

export function mountDiary(): (() => void) | undefined {
  const host = document.querySelector<HTMLElement>('[data-diary]')
  if (!host) return undefined
  if (!host.hasAttribute('data-prerendered') || isEn) host.innerHTML = diaryHtml()

  const days = new Set(DIARY.map((e) => e.date))
  const latest = [...DIARY].sort((a, b) => b.date.localeCompare(a.date))[0]?.date ?? new Date().toISOString().slice(0, 10)
  let month = latest.slice(0, 7) // YYYY-MM
  let kind = KIND_QUERY[new URLSearchParams(location.search).get('kind') ?? ''] ?? ''
  let tag = ''
  let date = ''
  const cal = host.querySelector<HTMLElement>('[data-dy-cal]')
  const line = host.querySelector<HTMLElement>('[data-dy-line]')
  const empty = host.querySelector<HTMLElement>('[data-dy-empty]')

  const paintCal = (): void => {
    if (!cal) return
    const [y, m] = month.split('-').map(Number) as [number, number]
    const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
    const n = new Date(Date.UTC(y, m, 0)).getUTCDate()
    const head = (isEn ? ['S', 'M', 'T', 'W', 'T', 'F', 'S'] : ['일', '월', '화', '수', '목', '금', '토']).map((d) => `<span class="dy-cal__dow">${d}</span>`).join('')
    const cells: string[] = []
    for (let i = 0; i < first; i++) cells.push('<span></span>')
    for (let d = 1; d <= n; d++) {
      const iso = `${month}-${String(d).padStart(2, '0')}`
      cells.push(days.has(iso)
        ? `<button type="button" class="dy-cal__day has-entry" data-dy-date="${iso}" aria-pressed="${date === iso}" aria-label="${iso} ${L('글 보기', 'entries')}">${d}</button>`
        : `<span class="dy-cal__day">${d}</span>`)
    }
    const title = isEn ? new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : `${y}년 ${m}월`
    cal.innerHTML = `
      <div class="dy-cal__head">
        <button type="button" data-dy-month="-1" aria-label="${L('이전 달', 'Previous month')}">‹</button>
        <b>${title}</b>
        <button type="button" data-dy-month="1" aria-label="${L('다음 달', 'Next month')}">›</button>
      </div>
      <div class="dy-cal__grid">${head}${cells.join('')}</div>`
  }

  const apply = (): void => {
    let shown = 0
    for (const li of host.querySelectorAll<HTMLElement>('.diary-entry')) {
      const ok = (!kind || li.dataset['kind'] === kind) && (!tag || li.dataset['tag'] === tag) && (!date || li.dataset['date'] === date)
      li.hidden = !ok
      if (ok) shown++
    }
    for (const b of host.querySelectorAll<HTMLButtonElement>('[data-diary-filter]')) b.setAttribute('aria-pressed', String((b.dataset['diaryFilter'] ?? '') === kind))
    for (const b of host.querySelectorAll<HTMLButtonElement>('[data-diary-tag]')) b.setAttribute('aria-pressed', String(b.dataset['diaryTag'] === tag))
    if (empty) empty.hidden = shown > 0
    if (line) {
      const parts = [date && date.replace(/-/g, '.'), tag && (host.querySelector<HTMLElement>(`[data-diary-tag="${tag}"]`)?.textContent?.replace(/\d+\s*$/, '').replace('📁', '').trim() ?? tag), kind && (host.querySelector<HTMLElement>(`[data-diary-filter="${kind}"]`)?.textContent ?? kind)].filter(Boolean)
      line.innerHTML = parts.length
        ? `${L('보는 중', 'Showing')}: <b>${parts.join(' · ')}</b> (${shown}) <button type="button" data-dy-clear>${L('모두 보기', 'Show all')}</button>`
        : L(`글 ${shown}개`, `${shown} entries`)
    }
    paintCal()
  }

  const open = (id: string, scroll = true): void => {
    const li = document.getElementById(id)
    const d = li?.querySelector<HTMLDetailsElement>('.diary-note')
    if (!li || !d) return
    if (li.hidden) { kind = ''; tag = ''; date = ''; apply() }
    d.open = true
    if (scroll) li.scrollIntoView({ block: 'start' })
  }

  const onClick = (e: MouseEvent): void => {
    const t = e.target as HTMLElement
    const f = t.closest<HTMLButtonElement>('[data-diary-filter]')
    if (f) { kind = f.dataset['diaryFilter'] ?? ''; return apply() }
    const g = t.closest<HTMLButtonElement>('[data-diary-tag]')
    if (g) { tag = tag === g.dataset['diaryTag'] ? '' : (g.dataset['diaryTag'] ?? ''); return apply() }
    const d = t.closest<HTMLButtonElement>('[data-dy-date]')
    if (d) { date = date === d.dataset['dyDate'] ? '' : (d.dataset['dyDate'] ?? ''); return apply() }
    const mo = t.closest<HTMLButtonElement>('[data-dy-month]')
    if (mo) {
      const [y, m] = month.split('-').map(Number) as [number, number]
      const next = new Date(Date.UTC(y, m - 1 + Number(mo.dataset['dyMonth']), 1))
      month = next.toISOString().slice(0, 7)
      return paintCal()
    }
    if (t.closest('[data-dy-clear]')) { kind = ''; tag = ''; date = ''; return apply() }
    const go = t.closest<HTMLAnchorElement>('[data-dy-go]')
    if (go) {
      e.preventDefault()
      history.replaceState(null, '', `#${go.dataset['dyGo']}`)
      open(go.dataset['dyGo']!)
    }
  }
  const onToggle = (e: Event): void => {
    const d = e.target as HTMLDetailsElement
    if (!d.matches?.('.diary-note') || !d.open) return
    d.classList.remove('is-turning')
    void d.offsetWidth
    d.classList.add('is-turning')
  }
  const openHash = (): void => {
    const id = decodeURIComponent(location.hash.slice(1))
    if (id) open(id)
  }
  host.addEventListener('click', onClick)
  host.addEventListener('toggle', onToggle, true)
  window.addEventListener('hashchange', openHash)
  apply()
  openHash()
  // Entries written on the admin page join the log when the server is on.
  let gone = false
  void import('@/systems/backend').then(async ({ backend }) => {
    if (!backend.configured) return
    const c = await import('@/systems/content')
    const [d, n, u] = await Promise.all([c.fetchDiaryPosts(50), c.fetchNotices(20), c.fetchUpdates(20)])
    const posts = [...d, ...n, ...u]
    if (gone || !posts.length) return
    const tags = new Set<string>(PROJECTS.map((x) => x.id))
    const kinds = new Set<string>(DIARY_KINDS)
    const { richHtml, plainText } = await import('@/render/richText')
    const extra: DiaryEntry[] = posts.map((p) => {
      const media = c.mediaMap(p)
      // A diary post's gallery pictures (not placed in the text) follow its words.
      const gallery = (p.media ?? []).filter((m) => m.role === 'gallery').map((m) => `![${m.caption ?? ''}](media:${m.id})`).join('\n')
      return {
        id: `post-${p.id}`, date: p.post_date,
        title: p.title, ...(p.title_en ? { titleEn: p.title_en } : {}),
        tag: (p.tag && tags.has(p.tag) ? p.tag : 'EUNGARAGE') as DiaryEntry['tag'],
        kind: p.kind === 'notice' ? '공지사항' : p.kind === 'update' ? '업데이트' : (p.category && kinds.has(p.category) ? p.category : '개발 진행') as DiaryEntry['kind'],
        by: 'momo', status: '완료',
        body: [plainText(p.body)],
        rich: richHtml(`${p.body}\n${gallery}`, media),
        ...(p.body_en ? { bodyEn: [plainText(p.body_en)], richEn: richHtml(`${p.body_en}\n${gallery}`, media) } : {}),
        ...(p.image ? { image: { src: p.image, w: 1200, h: 800, alt: p.image_alt ?? p.title } } : {}),
        ...(p.link ? { link: { label: L('자세히', 'More'), href: p.link } } : {}),
      }
    })
    for (const e of extra) days.add(e.date)
    host.innerHTML = diaryHtml([...DIARY, ...extra])
    apply()
    openHash()
  }).catch(() => { /* the log as built */ })
  return () => {
    gone = true
    host.removeEventListener('click', onClick)
    host.removeEventListener('toggle', onToggle, true)
    window.removeEventListener('hashchange', openHash)
  }
}
