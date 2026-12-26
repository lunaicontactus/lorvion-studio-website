/**
 * PHOTO page (EUNGARAGE 2.0, PART 15): the album, as polaroids on paper.
 * Tabs by album, a viewer with previous / next (buttons, arrow keys, swipe),
 * and deep links (`photo.html#<id>` opens that picture; `?album=crew` that
 * album). Pictures added on the admin page join when the server is on.
 */
import { ALBUMS, PHOTOS, type Photo, type PhotoAlbum } from '@/data/photos'
import { L, isEn } from '@/systems/i18n'
import { audio } from '@/systems/audio'

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const title = (p: Photo): string => (isEn ? p.titleEn : p.title)

export function mountPhoto(): (() => void) | undefined {
  const host = document.querySelector<HTMLElement>('[data-photo]')
  if (!host) return undefined
  let photos: Photo[] = [...PHOTOS]
  const q = new URLSearchParams(location.search).get('album')
  let album: PhotoAlbum | 'all' = ALBUMS.some((a) => a.id === q) ? (q as PhotoAlbum) : 'all'

  host.innerHTML = `
    <div class="v2-tabs album__tabs" role="tablist" aria-label="${L('앨범', 'Albums')}" data-album-tabs></div>
    <ul class="album__grid" data-album-grid></ul>
    <dialog class="viewer" data-viewer aria-label="${L('사진 크게 보기', 'Photo viewer')}">
      <figure class="viewer__fig">
        <img data-viewer-img alt="">
        <figcaption><b data-viewer-title></b><span data-viewer-note></span><a data-viewer-link hidden>${L('관련 페이지 →', 'Open page →')}</a></figcaption>
      </figure>
      <button type="button" class="viewer__btn viewer__btn--prev" data-viewer-go="-1" aria-label="${L('이전 사진', 'Previous photo')}">‹</button>
      <button type="button" class="viewer__btn viewer__btn--next" data-viewer-go="1" aria-label="${L('다음 사진', 'Next photo')}">›</button>
      <button type="button" class="viewer__close" data-viewer-close aria-label="${L('닫기', 'Close')}">✕</button>
      <p class="viewer__count" data-viewer-count aria-live="polite"></p>
    </dialog>`
  const tabs = host.querySelector<HTMLElement>('[data-album-tabs]')!
  const grid = host.querySelector<HTMLElement>('[data-album-grid]')!
  const viewer = host.querySelector<HTMLDialogElement>('[data-viewer]')!
  const vImg = host.querySelector<HTMLImageElement>('[data-viewer-img]')!
  let shown: Photo[] = []
  let at = 0

  const paintTabs = (): void => {
    const count = (a: PhotoAlbum | 'all'): number => (a === 'all' ? photos.length : photos.filter((p) => p.album === a).length)
    tabs.innerHTML = [
      `<button type="button" role="tab" data-album="all" aria-selected="${album === 'all'}">${L('전체', 'All')} <small>${count('all')}</small></button>`,
      ...ALBUMS.map((a) => `<button type="button" role="tab" data-album="${a.id}" aria-selected="${album === a.id}"><span aria-hidden="true">${a.glyph}</span> ${isEn ? a.en : a.ko} <small>${count(a.id)}</small></button>`),
    ].join('')
  }
  const paintGrid = (): void => {
    shown = album === 'all' ? photos : photos.filter((p) => p.album === album)
    grid.innerHTML = shown.map((p, i) => `
      <li class="album__item">
        <button type="button" class="v2-polaroid album__card" data-photo-open="${i}" id="${esc(p.id)}">
          <span class="v2-tape album__tape" aria-hidden="true"></span>
          <img src="${esc(p.thumb)}"${p.thumb2x ? ` srcset="${esc(p.thumb)} 1x, ${esc(p.thumb2x)} 2x"` : ''} alt="${esc(title(p))}" loading="lazy" decoding="async">
          <span class="album__cap">${esc(title(p))}</span>
          ${p.date ? `<time class="album__date">${esc(p.date)}</time>` : ''}
        </button>
      </li>`).join('')
  }
  const show = (i: number): void => {
    if (!shown.length) return
    if (!viewer.open) { audio.unlock(); audio.play('album_open', 0.3) }
    at = (i + shown.length) % shown.length
    const p = shown[at]!
    vImg.src = p.full
    vImg.alt = title(p)
    vImg.width = p.w
    vImg.height = p.h
    host.querySelector('[data-viewer-title]')!.textContent = title(p)
    host.querySelector('[data-viewer-note]')!.textContent = [isEn ? p.noteEn ?? '' : p.note ?? '', p.date ?? ''].filter(Boolean).join(' · ')
    const link = host.querySelector<HTMLAnchorElement>('[data-viewer-link]')!
    link.hidden = !p.href
    if (p.href) link.href = p.href
    host.querySelector('[data-viewer-count]')!.textContent = `${at + 1} / ${shown.length}`
    if (!viewer.open) {
      if (typeof viewer.showModal === 'function') viewer.showModal()
      else viewer.setAttribute('open', '')
    }
    history.replaceState(null, '', `#${p.id}`)
  }
  const close = (): void => {
    if (viewer.open) viewer.close()
  }
  const onClose = (): void => history.replaceState(null, '', location.pathname + location.search)

  const onClick = (e: MouseEvent): void => {
    const t = e.target as HTMLElement
    const tab = t.closest<HTMLElement>('[data-album]')
    if (tab) {
      album = tab.dataset['album'] as PhotoAlbum | 'all'
      const u = new URL(location.href)
      if (album === 'all') u.searchParams.delete('album')
      else u.searchParams.set('album', album)
      history.replaceState(null, '', u)
      paintTabs()
      paintGrid()
      return
    }
    const open = t.closest<HTMLElement>('[data-photo-open]')
    if (open) return show(Number(open.dataset['photoOpen']))
    const go = t.closest<HTMLElement>('[data-viewer-go]')
    if (go) return show(at + Number(go.dataset['viewerGo']))
    if (t.closest('[data-viewer-close]') || t === viewer) close()
  }
  const onKey = (e: KeyboardEvent): void => {
    if (!viewer.open) return
    if (e.key === 'ArrowRight') show(at + 1)
    else if (e.key === 'ArrowLeft') show(at - 1)
  }
  // Swipe in the viewer.
  let x0: number | null = null
  const onDown = (e: PointerEvent): void => { x0 = e.clientX }
  const onUp = (e: PointerEvent): void => {
    if (x0 === null) return
    const dx = e.clientX - x0
    x0 = null
    if (Math.abs(dx) > 50) show(at + (dx < 0 ? 1 : -1))
  }

  host.addEventListener('click', onClick)
  document.addEventListener('keydown', onKey)
  viewer.addEventListener('close', onClose)
  viewer.addEventListener('pointerdown', onDown)
  viewer.addEventListener('pointerup', onUp)
  paintTabs()
  paintGrid()
  const deep = decodeURIComponent(location.hash.slice(1))
  if (deep) {
    const all = photos.findIndex((p) => p.id === deep)
    if (all >= 0) {
      album = 'all'
      paintTabs()
      paintGrid()
      show(all)
    }
  }
  // Pictures the studio added on the admin page, when the server is on.
  let gone = false
  void import('@/systems/content').then(async (m) => {
    const posts = await m.fetchPhotos(100)
    const { photoUrl } = await import('@/systems/backend')
    const { plainText } = await import('@/render/richText')
    // 12-11: a photo post's uploaded pictures (cover first), each a polaroid of its own;
    // an older post that points at a picture by address keeps working.
    const extra: Photo[] = posts.flatMap((p) => {
      const base = {
        album: (ALBUMS.some((a) => a.id === p.tag) ? p.tag : 'garage') as PhotoAlbum,
        ...(p.body ? { note: plainText(p.body) } : {}),
        date: p.post_date.replace(/-/g, '.'),
        ...(p.link ? { href: p.link } : {}),
      }
      const pics = (p.media ?? []).filter((x) => x.role === 'gallery').sort((a, b) => a.position - b.position)
      if (pics.length) {
        return pics.map((x, i) => {
          const n = pics.length > 1 ? ` (${i + 1}/${pics.length})` : ''
          return { ...base, id: `post-${p.id}${i ? `-${i + 1}` : ''}`, title: (x.caption || p.title) + (x.caption ? '' : n), titleEn: (x.caption || p.title_en || p.title) + (x.caption ? '' : n),
            thumb: photoUrl(x.path), full: photoUrl(x.path), w: x.w, h: x.h }
        })
      }
      return p.image ? [{ ...base, id: `post-${p.id}`, title: p.title, titleEn: p.title_en ?? p.title, thumb: p.image, full: p.image, w: 1200, h: 900 }] : []
    })
    if (gone || !extra.length) return
    photos = [...photos, ...extra]
    paintTabs()
    paintGrid()
  }).catch(() => { /* the album as built */ })

  return () => {
    gone = true
    host.removeEventListener('click', onClick)
    document.removeEventListener('keydown', onKey)
  }
}
