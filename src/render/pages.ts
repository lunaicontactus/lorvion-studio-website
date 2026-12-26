/**
 * The pages' content as HTML, from the same records the room reads.
 *
 * PHASE J: these were built in the browser only, so a page read without its
 * script — a search crawler that does not run it, a link preview, a slow
 * phone before the module arrives — had a title and nothing under it. The
 * build now writes the same HTML into each page (vite.config.ts, prerender),
 * and the page's own script finds it there and only wires it up
 * (`data-prerendered`). One function per piece, used by both, so the two
 * can never differ.
 *
 * Pure: strings in, strings out, no DOM. Studio (src/ui/fallback.ts), press
 * (src/ui/press.ts), works (src/ui/works.ts), records (src/ui/records.ts).
 */
import { MAIN_PROJECTS, PROJECTS, STATE_LABEL, coverOf, localize, updatesOf, workHref, workPicture } from '@/data/projects'
import { artworkFor, cardSrc, fullSrc, wallSrc } from '@/data/artwork'
import { developmentOf, entryText, shelves, type ArchiveEntry } from '@/data/publicArchive'
import { SITE_CONFIG, contactRows } from '@/data/site'
import { CHARACTERS } from '@/data/characters'
import type { ProjectConfig } from '@/types/project'
import { DIARY } from '@/data/diary'
import { L, isEn } from '@/systems/i18n'
import { isV2, siteHref } from '@/systems/edition'

export const esc = (t: string): string =>
  t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

// ── Works ──────────────────────────────────────────────────────────────────

/** The small picture a work is recognised by: the wall print, or its hero's thumbnail. */
function thumbOf(p: ProjectConfig): string {
  if (p.hero) return workPicture(p.id, p.hero.name, 'thumb')
  const piece = artworkFor(p.id)
  return piece ? wallSrc(piece) : ''
}

/** The cover's own size, so its box is its shape before it arrives. */
function coverSize(p: ProjectConfig): { w: number; h: number } {
  if (p.hero) return { w: p.hero.w, h: p.hero.h }
  const piece = artworkFor(p.id)
  return piece ? { w: piece.width, h: piece.height } : { w: 4, h: 3 }
}

/**
 * What each work is as a thing on the table. The trims are drawn in CSS
 * (src/styles/works.css); here is only which pieces each object has.
 */
const TRIMS: Readonly<Record<string, { kind: string; kindEn: string; label: string; bits: string; bitsEn?: string }>> = {
  lunai: {
    kind: '감정 기록철', kindEn: 'Emotion journal', label: 'DIARY',
    bits: '<i class="record__spine"></i><i class="record__band"></i><i class="record__moon"></i>',
  },
  liminal: {
    kind: '사건 기록 파일', kindEn: 'Case record', label: 'CASE FILE',
    bits: '<i class="record__tab">경계관리국</i><i class="record__clip"></i><i class="record__stamp">기록</i>',
    bitsEn: '<i class="record__tab">BOUNDARY BUREAU</i><i class="record__clip"></i><i class="record__stamp">FILED</i>',
  },
  // The Steam game (PHASE C): a worm's life on paper, soil at its foot and a
  // sprout coming up — the runner's trail map and its 200 · 13 badges are gone.
  wormup: {
    kind: '흙 묻은 일기', kindEn: 'Soil-stained diary', label: "WORM'S LIFE",
    bits: '<i class="record__soil"></i><i class="record__sprout"></i>',
  },
  lumiora: {
    kind: '빛나는 악보책', kindEn: 'Glowing score book', label: 'SCORE',
    bits: '<i class="record__staff"></i><i class="record__glow"></i>',
  },
  rubato: {
    kind: '오래된 악보와 편지', kindEn: 'Old scores & letters', label: '1791 · WIEN',
    bits: '<i class="record__seal"></i><i class="record__ticket">OPERA · 1791</i>',
  },
}

/**
 * EUNGARAGE 2.0 (11-28): what each of the four is now. The first edition's trims
 * (a worm's life on paper, a rabbit's diary) describe works that have changed.
 */
const TRIMS_V2: typeof TRIMS = {
  lunai: { kind: '감정일기 앱', kindEn: 'Emotion diary app', label: 'DIARY', bits: '' },
  wormup: { kind: '시골 생활 게임', kindEn: 'Country life game', label: 'COUNTRY LIFE', bits: '' },
  codetta: { kind: '편지와 섬 생활', kindEn: 'Letters & island life', label: 'LETTERS', bits: '' },
  liminal: { kind: '1인칭 3D 미스터리', kindEn: 'First-person 3D mystery', label: 'CASE FILE', bits: '' },
}

/** works.html: each work as its own object on the table. */
export function worksIndexHtml(): string {
  const v2 = isV2()
  const others = v2 ? PROJECTS.filter((p) => p.minor).map((x) => localize(x)) : []
  return MAIN_PROJECTS.map((raw, i) => {
    const p = localize(raw)
    const t0 = (v2 ? TRIMS_V2[p.id] : undefined) ?? TRIMS[p.id] ?? { kind: '', kindEn: '', label: '', bits: '' }
    const t = { ...t0, kind: L(t0.kind, t0.kindEn), bits: isEn ? t0.bitsEn ?? t0.bits : t0.bits }
    return `
    <li class="records__item" style="--i:${i}">
      <a class="record record--${p.id}" href="${workHref(p.id)}" data-record="${p.id}" style="--accent:${p.accent}">
        <span class="record__trim" aria-hidden="true">${t.bits}</span>
        <span class="record__photo"><img src="${thumbOf(p)}" alt="" loading="${i < 2 ? 'eager' : 'lazy'}" decoding="async"></span>
        <span class="record__body">
          <span class="record__kind">${esc(t.kind)} <span aria-hidden="true">·</span> <span class="record__kindlabel">${esc(t.label)}</span></span>
          <span class="record__title">${esc(p.title)}</span>
          <span class="record__line">${esc(p.taglineKo)}</span>
          <span class="record__meta">${esc(p.genre)} · ${p.platforms.map((x) => `<span>${esc(x)}</span>`).join(' · ')}</span>
          <span class="record__status" data-state="${p.releaseState}">${STATE_LABEL[p.releaseState]}</span>
          <span class="record__go">${L('자세히 보기', 'Take a look')} <span aria-hidden="true">→</span></span>
        </span>
      </a>
      <p class="record__links">${p.links.filter((l) => l.href).map((l) => `<a class="record__link" href="${l.href}">${esc(l.label)} <span aria-hidden="true">↗</span></a>`).join('')
        || `<span class="record__link record__link--none">${p.links.length ? esc(p.links[0]!.label) : L('공개된 플레이 링크 없음 · 개발 중', 'No public play link · in development')}</span>`}</p>
    </li>`
  }).join('') + (others.length ? `
    <li class="records__more">
      <h2 class="records__more-h">${L('준비 중인 다른 프로젝트', 'Other projects in preparation')}</h2>
      <ul class="records__more-list">${others.map((p) => `
        <li><a href="${workHref(p.id)}" data-record-minor="${p.id}"><b>${esc(p.title)}</b><span>${esc(p.genre)}</span><em class="record__status" data-state="${p.releaseState}">${STATE_LABEL[p.releaseState]}</em></a></li>`).join('')}
      </ul>
    </li>` : '')
}

/** The pieces a work's page adds to the title and lines in its own markup. */
export function workHeroHtml(raw: ProjectConfig): { figure: string; kicker: string; line: string; tail: string } {
  const p = localize(raw)
  const cover = coverOf(p)
  const size = coverSize(p)
  const coverCaption = p.hero?.caption ?? L(`${p.title} 키 아트`, `${p.title} key art`)
  return {
    figure: cover ? `
      <figure class="work-hero__frame">
        <img src="${cover}" width="${size.w}" height="${size.h}" alt="${esc(`${p.title} — ${coverCaption}`)}" decoding="async" fetchpriority="high">
        <figcaption class="work-hero__plate">${esc(p.title)}</figcaption>
      </figure>` : '',
    kicker: `<p class="work-hero__kicker">${esc(p.kind)}</p>`,
    // The work's one strongest sentence, once, under its name.
    line: p.line ? `<p class="work-hero__line">${esc(p.line)}</p>` : '',
    tail: `
    <dl class="work-tags">
      <div><dt>TYPE</dt><dd>${esc(p.kind)}</dd></div>
      <div><dt>GENRE</dt><dd>${esc(p.genre)}</dd></div>
      <div><dt>PLATFORM</dt><dd>${esc(p.platforms.join(' · '))}</dd></div>
      ${p.perspective ? `<div><dt>PERSPECTIVE</dt><dd>${esc(p.perspective)}</dd></div>` : ''}
    </dl>
    <p class="work-hero__state"><span class="record__status" data-state="${p.releaseState}">${STATE_LABEL[p.releaseState]}</span></p>
    ${p.statusNote ? `<p class="work-hero__note">${esc(p.statusNote)}</p>` : ''}`,
  }
}

/** The diary's entries about one work, newest first. */
function diaryOf(id: string): readonly (typeof DIARY)[number][] {
  return DIARY.filter((d) => d.tag === id).sort((a, b) => b.date.localeCompare(a.date))
}

/** A work's page under its hero: about, core, lists, features, characters, gallery, notes, links. */
export function workBodyHtml(raw: ProjectConfig): string {
  const p = localize(raw)
  // Its development pictures from the public archive (PHASE G); the gallery
  // above is the game, these are the making.
  const traces = developmentOf(p.id)
  const updates = updatesOf(p)
  const index = PROJECTS.findIndex((x) => x.id === p.id)
  const prev = PROJECTS[(index + PROJECTS.length - 1) % PROJECTS.length]!
  const next = PROJECTS[(index + 1) % PROJECTS.length]!

  return `
    <section class="work-sec work-note" aria-labelledby="about-h">
      <h2 class="work-sec__h" id="about-h">ABOUT</h2>
      <div class="work-note__paper">${p.about.map((l) => `<p>${esc(l)}</p>`).join('')}</div>
    </section>

    <section class="work-sec" aria-labelledby="core-h">
      <h2 class="work-sec__h" id="core-h">CORE EXPERIENCE</h2>
      <ol class="work-cards">${p.core.map((c) => `
        <li class="work-card"><b class="work-card__t">${esc(c.title)}</b><span class="work-card__x">${esc(c.text)}</span></li>`).join('')}
      </ol>
    </section>

    ${(p.lists ?? []).map((list, n) => `
    <section class="work-sec" aria-labelledby="list-h-${n}">
      <h2 class="work-sec__h" id="list-h-${n}">${esc(list.title)}</h2>
      <ol class="work-list">${list.rows.map((r, k) => `
        <li class="work-list__row"><span class="work-list__n" aria-hidden="true">${k + 1}</span><b>${esc(r.name)}</b><span>${esc(r.text)}</span></li>`).join('')}
      </ol>
    </section>`).join('')}

    <section class="work-sec" aria-labelledby="features-h">
      <h2 class="work-sec__h" id="features-h">FEATURES</h2>
      <ul class="work-features">${p.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
    </section>

    ${p.characters?.length ? `
    <section class="work-sec" aria-labelledby="chars-h">
      <h2 class="work-sec__h" id="chars-h">CHARACTERS</h2>
      <ul class="work-chars">${p.characters.map((c) => `
        <li class="work-char">
          <img src="${workPicture(p.id, c.picture, 'thumb')}" width="${c.w}" height="${c.h}" alt="" loading="lazy" decoding="async">
          <b class="work-char__n">${esc(c.name)}</b>${c.role ? `<span class="work-char__r">${esc(c.role)}</span>` : ''}
        </li>`).join('')}
      </ul>
    </section>` : ''}

    <section class="work-sec" aria-labelledby="gallery-h">
      <h2 class="work-sec__h" id="gallery-h">GALLERY</h2>
      ${p.galleryNote ? `<p class="work-gallery__note">${esc(p.galleryNote)}</p>` : ''}
      <ul class="work-gallery">${p.gallery.map((g, k) => `
        <li${g.h > g.w ? ' class="is-tall"' : ''}><button class="work-shot" type="button" data-shot="${k}" aria-label="${esc(L(`${g.caption} 크게 보기`, `View larger: ${g.caption}`))}">
          <img src="${workPicture(p.id, g.name, 'thumb')}" alt="" loading="lazy" decoding="async">
          <span class="work-shot__cap">${esc(g.caption)}</span>
        </button></li>`).join('')}
      </ul>
    </section>

    ${updates.length ? `
    <section class="work-sec" aria-labelledby="updates-h">
      <h2 class="work-sec__h" id="updates-h">UPDATE NOTES</h2>
      <ol class="work-updates">${updates.map((u) => `
        <li class="work-update">
          <p class="work-update__head"><b>v${esc(u.version)}</b> <span>${esc(u.title)}</span>
            <time datetime="${u.date.replace(/\./g, '-')}">${esc(u.date)}</time></p>
          <ul>${u.changes.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
        </li>`).join('')}
      </ol>
    </section>` : ''}

    <section class="work-sec work-trailer" aria-labelledby="trailer-h">
      <h2 class="work-sec__h" id="trailer-h">TRAILER</h2>
      <p class="work-plan">${L('공개된 트레일러가 아직 없어요. 나오면 여기에 걸어 둘게요.', 'There is no public trailer yet. When there is one, it will go up here.')}</p>
    </section>

    ${diaryOf(p.id).length ? `
    <section class="work-sec work-diary" aria-labelledby="diary-h">
      <h2 class="work-sec__h" id="diary-h">${L('DIARY · 개발일지', 'DIARY · DEV LOG')}</h2>
      <ul class="work-diary__list">${diaryOf(p.id).map((d) => `
        <li><a href="/diary.html#${esc(d.id)}"><time datetime="${d.date}">${d.date.replace(/-/g, '.')}</time><b>${esc(isEn && d.titleEn ? d.titleEn : d.title)}</b></a></li>`).join('')}
      </ul>
    </section>` : ''}

    <section class="work-sec work-release" aria-labelledby="release-h">
      <h2 class="work-sec__h" id="release-h">${L('RELEASE · 출시 정보', 'RELEASE · INFO')}</h2>
      <dl class="work-release__box">
        <div><dt>${L('상태', 'Status')}</dt><dd><span class="record__status" data-state="${p.releaseState}">${STATE_LABEL[p.releaseState]}</span></dd></div>
        <div><dt>${L('플랫폼', 'Platform')}</dt><dd>${esc(p.platforms.join(' · '))}</dd></div>
        <div><dt>${L('장르', 'Genre')}</dt><dd>${esc(p.genre)}</dd></div>
        ${p.statusNote ? `<div><dt>${L('메모', 'Note')}</dt><dd>${esc(p.statusNote)}</dd></div>` : ''}
      </dl>
    </section>

    <section class="work-sec" aria-labelledby="links-h">
      <h2 class="work-sec__h" id="links-h">LINKS</h2>
      ${p.links.some((l) => l.href) ? `<p class="work-links work-links--foot">${p.links.filter((l) => l.href).map((l) =>
        `<a class="work-link" href="${l.href}">${esc(l.label)} <span aria-hidden="true">↗</span></a>`).join('')}</p>` : ''}
      ${p.links.filter((l) => !l.href).map((l) => `<p class="work-plan">${esc(l.label)}</p>`).join('')}
      <p class="work-traces">${traces.length ? `<button class="work-traces__go" type="button" data-traces>
        ${L('작업 흔적 보기', 'Traces of the work')} <span class="work-traces__n">${L(`${traces.length}장`, String(traces.length))}</span></button>` : ''}
        <a class="work-traces__archive" href="${isV2() ? '/photo.html' : `/archive.html#${traces.length ? 'development' : 'concept'}`}">${isV2() ? L('사진첩 · 기록실에서 보기', 'See it in the album & archive') : L('기록실에서 보기', 'See it in the archive')} <span aria-hidden="true">→</span></a></p>
    </section>

    <nav class="work-next" aria-label="${L('다른 작품', 'Other works')}">
      <a href="${workHref(prev.id)}"><span aria-hidden="true">←</span> ${esc(prev.title)}</a>
      <a href="/works.html">WORKS</a>
      <a class="work-next__home" href="/#garage">🏠 ${L('차고로 돌아가기', 'Back to the garage')}</a>
      <a href="${workHref(next.id)}">${esc(next.title)} <span aria-hidden="true">→</span></a>
    </nav>`
}

// ── Studio ─────────────────────────────────────────────────────────────────

/** The approved crew's own face (the same frame src/ui/panels.ts ownerPortrait uses). */
const face = (id: string): string => `/assets/images/crew-mochi/${id}/${id}_portrait.webp`

/**
 * STUDIO (SITE UPGRADE PHASE H, docs/SITE_IA.md §8): who, how the work gets
 * made, the crew, what is being made now, and how to reach the people. Short,
 * and nothing that is not true — no team size, no founding year, no dates.
 */
export function studioHtml(): string {
  const making = MAIN_PROJECTS.map((x) => localize(x)).map((p) => `
      <li class="studio-work"><a href="${workHref(p.id)}">
        <b class="studio-work__t">${esc(p.title)}</b>
        <span class="studio-work__g">${esc(p.genre)}</span>
        <span class="studio-work__s"><span class="record__status" data-state="${p.releaseState}">${STATE_LABEL[p.releaseState]}</span> ${esc(p.platforms.join(' · '))}</span>
      </a></li>`).join('')
  const crew = CHARACTERS.map((c) => `
      <li class="studio-crew__one">
        <img src="${face(c.id)}" alt="" width="64" height="64" loading="lazy" decoding="async">
        <span><b>${isEn ? esc(c.name) : `${esc(c.nameKo)} ${esc(c.name)}`}</b> <i class="studio-crew__role">${esc(c.staff ?? '')} · ${esc(L(c.roleKo ?? '', c.role ?? ''))}</i> ${esc(L(c.traitKo, c.trait))}</span>
      </li>`).join('')
  const mail = contactRows().find((r) => r.key === 'email')
  return `
    <section aria-labelledby="studio-how">
      <h2 id="studio-how">${L('차고에서 하는 일', 'What we do in the garage')}</h2>
      <p>${L('작은 곳에서 직접 만들고, 고치고, 실험합니다. 감정과 캐릭터, 그리고 그들이 사는 세계를 중심으로 만듭니다.', 'In a small place, we make, fix and try things out ourselves. What we make centres on emotions, characters and the worlds they live in.')}</p>
      <p>${L(`만들면서 남은 그림과 시험 화면은 날짜와 함께 <a href="${siteHref('/archive.html')}">기록실</a>에 남겨 둡니다.`, `The pictures and test screens left over from the making are kept, with their dates, in the <a href="${siteHref('/archive.html')}">archive</a>.`)}</p>
    </section>
    <section aria-labelledby="studio-crew">
      <h2 id="studio-crew">${L('차고 크루', 'The garage crew')}</h2>
      <p>${L('밤마다 차고에서 일하는 다섯, 그리고 스튜디오 고양이 하나.', 'Five who work in the garage every night, and one studio cat.')}</p>
      <ul class="studio-crew">${crew}
      </ul>
    </section>
    <section aria-labelledby="studio-making">
      <h2 id="studio-making">${L('지금 만드는 것', 'What we are making now')}</h2>
      <ul class="studio-works">${making}
      </ul>
      <p class="link-list"><a href="/works.html">${L('WORKS 전체 보기', 'See all WORKS')} <span aria-hidden="true">→</span></a></p>
    </section>
    <section aria-labelledby="studio-contact" id="contact">
      <h2 id="studio-contact">${L('연락', 'Contact')}</h2>
      <p>${esc(SITE_CONFIG.companyName)} · ${esc(SITE_CONFIG.location)}</p>
      ${mail ? `<p class="link-list"><a href="${mail.href}">${esc(mail.value)}</a></p>` : ''}
      <p><a class="info-button" href="/contact.html">${L('문의하기', 'Get in touch')} <span aria-hidden="true">→</span></a>
         <a class="info-button info-button--quiet" href="/press.html">PRESS KIT</a></p>
    </section>`
}

// ── Press ──────────────────────────────────────────────────────────────────

/** The press subject line, the same as the contact page's PRESS card. */
export const PRESS_MAILTO = `mailto:${SITE_CONFIG.email}?subject=%5B%EC%96%B8%EB%A1%A0%5D%20`

const B = '/assets/images/brand'
const B3 = '/assets/images/brand/v3'
/** 11-27: the v3 logo (the user's REVEN-on-the-garage icon + board 06 wordmark) for the press page. */
const BRAND_FILES_V3: typeof BRAND_FILES_V1 = [
  { label: '공식 로고 · 가로형', labelEn: 'Official logo · horizontal', note: 'PNG · 1600×548 · 투명 배경', noteEn: 'PNG · 1600×548 · transparent background', href: `${B3}/eungarage_logo_horizontal.png`, preview: `${B3}/eungarage_logo_horizontal_sm.webp`, dark: false },
  { label: '공식 로고 · 세로형', labelEn: 'Official logo · vertical', note: 'PNG · 1000×1085 · 투명 배경', noteEn: 'PNG · 1000×1085 · transparent background', href: `${B3}/eungarage_logo_vertical.png`, preview: `${B3}/eungarage_logo_vertical_sm.webp`, dark: false },
  { label: '워드마크', labelEn: 'Wordmark', note: 'SVG · 벡터', noteEn: 'SVG · vector', href: `${B3}/wordmark.svg`, preview: `${B3}/wordmark.svg`, dark: false },
  { label: '작은 로고 · 픽셀 고양이', labelEn: 'Small logo · pixel cat', note: 'SVG · 벡터', noteEn: 'SVG · vector', href: `${B3}/logo_small_pixel.svg`, preview: `${B3}/logo_small_pixel.svg`, dark: false },
  { label: '아이콘', labelEn: 'Icon', note: 'PNG · 1024×1024 · 투명 모서리', noteEn: 'PNG · 1024×1024 · transparent corners', href: `${B3}/icon-1024.png`, preview: `${B3}/icon-192.png`, dark: false },
]
const BRAND_FILES_V1: readonly { label: string; labelEn: string; note: string; noteEn: string; href: string; preview: string; dark: boolean }[] = [
  { label: '로고 · 밝은 바탕용', labelEn: 'Logo · for light backgrounds', note: 'PNG · 1871×360 · 투명 배경', noteEn: 'PNG · 1871×360 · transparent background', href: `${B}/eungarage_logo_lockup.png`, preview: `${B}/eungarage_logo_lockup_sm.webp`, dark: false },
  { label: '로고 · 어두운 바탕용', labelEn: 'Logo · for dark backgrounds', note: 'WEBP · 1871×360 · 투명 배경', noteEn: 'WEBP · 1871×360 · transparent background', href: `${B}/eungarage_logo_lockup_light.webp`, preview: `${B}/eungarage_logo_lockup_light_sm.webp`, dark: true },
  { label: '짧은 로고 · 밝은 바탕용', labelEn: 'Short logo · for light backgrounds', note: 'WEBP · 671×128 · 투명 배경', noteEn: 'WEBP · 671×128 · transparent background', href: `${B}/eungarage_logo_nav.webp`, preview: `${B}/eungarage_logo_nav.webp`, dark: false },
  { label: '짧은 로고 · 어두운 바탕용', labelEn: 'Short logo · for dark backgrounds', note: 'WEBP · 671×128 · 투명 배경', noteEn: 'WEBP · 671×128 · transparent background', href: `${B}/eungarage_logo_nav_light.webp`, preview: `${B}/eungarage_logo_nav_light.webp`, dark: true },
  // The preview is the 192 px icon (the 512 px one is 265 KB for a 44 px picture).
  { label: '아이콘', labelEn: 'Icon', note: 'PNG · 512×512', noteEn: 'PNG · 512×512', href: '/assets/images/icon-512.png', preview: '/assets/images/icon-192.png', dark: false },
]
export const BRAND_FILES = BRAND_FILES_V1
/** The press page's logo files for the build in use (v3 on 2.0). */
export const brandFiles = (): typeof BRAND_FILES_V1 => (isV2() ? BRAND_FILES_V3 : BRAND_FILES_V1)

function pressWorks(): string {
  return MAIN_PROJECTS.map((x) => localize(x)).map((p) => {
    const art = artworkFor(p.id)
    const cover = art ? wallSrc(art) : p.hero ? workPicture(p.id, p.hero.name, 'thumb') : null
    const dense = art ? ` srcset="${wallSrc(art)} 1x, ${cardSrc(art)} 2x"` : ''
    return `
    <li class="press-work" data-press-work="${p.id}">
      ${cover ? `<img class="press-work__art" src="${cover}"${dense} alt="" loading="lazy" decoding="async">` : ''}
      <div class="press-work__body">
        <h3>${esc(p.title)}</h3>
        <p class="press-work__line">${esc(p.taglineKo)}</p>
        <dl class="press-facts">
          <div><dt>TYPE</dt><dd>${esc(p.kind)}</dd></div>
          <div><dt>GENRE</dt><dd>${esc(p.genre)}</dd></div>
          <div><dt>PLATFORM</dt><dd>${esc(p.platforms.join(' · '))}</dd></div>
          <div><dt>STATUS</dt><dd><span class="record__status" data-state="${p.releaseState}">${STATE_LABEL[p.releaseState]}</span>${p.statusNote ? ` ${esc(p.statusNote)}` : ''}</dd></div>
        </dl>
        <p class="link-list press-work__links">
          ${art ? `<a href="${fullSrc(art)}" download>${L('키아트 받기', 'Download key art')} <span aria-hidden="true">↓</span></a>` : ''}
          <a href="${workHref(p.id)}#gallery-h">${isV2() ? L(`화면 ${p.gallery.length - 1}장`, `${p.gallery.length - 1} screens`) : L(`게임 화면 ${p.gallery.length}장`, `${p.gallery.length} game screens`)} <span aria-hidden="true">→</span></a>
          <a href="${workHref(p.id)}">${L('작품 페이지', 'Work page')} <span aria-hidden="true">→</span></a>
        </p>
      </div>
    </li>`
  }).join('')
}

/** /press.html: facts only (src/ui/press.ts says what is and is not here). */
export function pressHtml(): string {
  return `
    <section aria-labelledby="press-about">
      <h2 id="press-about">EUNGARAGE</h2>
      <p>${L('낮에는 평범한 차고, 밤에는 세계를 만드는 곳. 감정과 캐릭터, 그리고 그들이 사는 세계를 중심으로 게임을 만듭니다.', 'A plain garage by day, a place where worlds are made by night. We make games centred on emotions, characters and the worlds they live in.')}</p>
      <dl class="press-facts">
        <div><dt>NAME</dt><dd>${esc(SITE_CONFIG.companyName)}</dd></div>
        <div><dt>BASED IN</dt><dd>${esc(SITE_CONFIG.location)}</dd></div>
        <div><dt>WEB</dt><dd><a href="https://eungarage.com/">eungarage.com</a></dd></div>
        <div><dt>CONTACT</dt><dd><a href="mailto:${SITE_CONFIG.email}">${esc(SITE_CONFIG.email ?? '')}</a></dd></div>
      </dl>
    </section>
    <section aria-labelledby="press-works">
      <h2 id="press-works">${L('작품', 'Works')}</h2>
      <p>${isV2() ? L('지금 만들고 있는 네 작품입니다. 아직 출시된 작품은 없어요.', 'The four works we are making now. None of them is out yet.') : L('지금 공개된 다섯 작품입니다. 모두 개발 중입니다.', 'The five works shown so far. All of them are in development.')}</p>
      <ul class="press-works">${pressWorks()}
      </ul>
    </section>
    <section aria-labelledby="press-brand">
      <h2 id="press-brand">${L('로고와 브랜드', 'Logo and brand')}</h2>
      <ul class="press-brand">${brandFiles().map((f) => `
        <li class="press-brand__one">
          <span class="press-brand__pic${f.dark ? ' is-dark' : ''}"><img src="${f.preview}" alt="" loading="lazy" decoding="async"></span>
          <span><b>${esc(L(f.label, f.labelEn))}</b> <span class="press-brand__note">${esc(L(f.note, f.noteEn))}</span></span>
          <a href="${f.href}" download>${L('받기', 'Download')} <span aria-hidden="true">↓</span></a>
        </li>`).join('')}
      </ul>
    </section>
    <section aria-labelledby="press-contact">
      <h2 id="press-contact">${L('언론 문의', 'Press contact')}</h2>
      <p>${L('인터뷰, 기사, 영상, 자료 사용 범위에 대한 문의는 메일로 보내 주세요. 제목에 [언론]이 미리 적힙니다.', 'For interviews, articles, videos, or how far you may use this material, write to us by email. The subject is filled in with [언론], Korean for press.')}</p>
      <p><a class="info-button" href="${PRESS_MAILTO}" data-press-mail>${L('언론 문의 메일 보내기', 'Email the press contact')} <span aria-hidden="true">↗</span></a></p>
    </section>`
}

// ── Records ────────────────────────────────────────────────────────────────

const minutes = (secs: number): string => `${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, '0')}`

function card(e: ArchiveEntry, k: number): string {
  const { title, note } = entryText(e)
  const big = (t: string): string => L(`${t} 크게 보기`, `View larger: ${t}`)
  switch (e.kind) {
    case 'picture':
      return `
        <li><button class="work-shot records-card" type="button" data-record-shot="${k}" aria-label="${esc(big(title))}">
          <span class="records-card__pic"><img src="${e.thumb}" alt="" loading="lazy" decoding="async" width="${e.w}" height="${e.h}">${
            e.badge ? `<span class="records-card__badge" data-badge>${esc(e.badge)}</span>` : ''}</span>
          <span class="work-shot__cap records-card__t">${esc(title)}</span>
          ${note ? `<span class="records-card__note">${esc(note)}</span>` : ''}
          ${e.date || e.source ? `<span class="records-card__when">${[e.date, e.source].filter(Boolean).map((x) => esc(x!)).join(' · ')}</span>` : ''}
        </button></li>`
    case 'gallery':
      return `
        <li><a class="work-shot records-card records-card--link" href="${e.href}" data-record-gallery="${e.projectId}">
          <span class="records-card__pic"><img src="${e.thumb}" alt="" loading="lazy" decoding="async"></span>
          <span class="work-shot__cap records-card__t">${esc(title)}</span>
          <span class="records-card__note">${esc(note)} <span aria-hidden="true">→</span></span>
        </a></li>`
    case 'track':
      return `
        <li class="records-track" data-record-track="${e.id}">
          <p class="records-track__head"><b>${esc(title)}</b> <span class="records-track__len">${minutes(e.length)}</span></p>
          <p class="records-track__note">${esc(note)}</p>
          <audio controls preload="none" src="${e.src}" aria-label="${esc(title)}"></audio>
        </li>`
  }
}

/** archive.html: the index of shelves. */
export function recordsIndexHtml(): string {
  const list = shelves()
  return list.map((s) =>
      `<a class="records-index__a" href="#${s.category.id}">${esc(s.category.label)}</a>`).join('')
}

/** archive.html: the shelves. */
export function recordsShelvesHtml(): string {
  const list = shelves()
  return list.map((s) => `
    <section class="work-sec records-shelf" id="${s.category.id}" aria-labelledby="shelf-${s.category.id}">
      <h2 class="work-sec__h" id="shelf-${s.category.id}">${esc(s.category.label)}${isEn ? '' : ` <span class="records-shelf__ko">${esc(s.category.ko)}</span>`}</h2>
      <p class="records-shelf__line">${esc(L(s.category.line, s.category.lineEn))}</p>
      <ul class="${s.category.id === 'sound' ? 'records-tracks' : 'work-gallery records-grid'}" data-shelf="${s.category.id}">
        ${s.entries.map((e, k) => card(e, k)).join('')}
      </ul>
    </section>`).join('')
}

