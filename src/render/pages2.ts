/**
 * The EUNGARAGE 2.0 pages' renderers: CREW, DIARY, ARCADE, RADIO.
 *
 * Kept apart from src/render/pages.ts so their text and data are loaded only
 * on their own pages (src/app/boot.ts imports each page's script on demand),
 * not by every page of the site. The build prerenders them the same way
 * (vite.config.ts).
 */
import { esc } from '@/render/pages'
import { siteHref } from '@/systems/edition'
import { CHARACTERS } from '@/data/characters'
import { PROJECTS } from '@/data/projects'
import { CREW_PORTRAITS, CREW_PROFILES } from '@/data/crewProfiles'
import { DIARY, DIARY_KINDS } from '@/data/diary'
import { ARCADE, playHref } from '@/data/arcade'
import { PUBLIC_ARCHIVE } from '@/data/publicArchive'
import { L, isEn } from '@/systems/i18n'
import { isV2 } from '@/systems/edition'

/**
 * CREW (EUNGARAGE 2.0, PART 18): a badge per character that turns over — the
 * front is who they are, the back how they work — then each one's own section:
 * the big picture, the profile, the walk, the lines, and the character sheet.
 * The badge turns with a real button (aria-pressed), so keyboard and screen
 * readers get both sides; without scripts both sides simply show.
 */
/** The colour and the prop in English (characters.ts keeps the Korean). */
const CREW_EN: Readonly<Record<string, { colour: string; prop: string }>> = {
  momo: { colour: 'Pink', prop: 'Pink laptop' },
  nunu: { colour: 'Yellow', prop: 'Pink game controller' },
  ruki: { colour: 'Mint', prop: 'Purple star notebook' },
  poko: { colour: 'Black', prop: 'Purple story notebook' },
  yomi: { colour: 'Sky blue', prop: 'Pink cassette player' },
  reven: { colour: 'Cream · lavender', prop: 'Yarn ball' },
}

export function crewHtml(): string {
  const frames = (id: string): string => Array.from({ length: 8 }, (_, i) =>
    `/assets/images/crew-mochi/${id}/walk/front/${id}_walk_front_${String(i + 1).padStart(2, '0')}.webp`).join(' ')
  const badges = CHARACTERS.map((c) => {
    const p = CREW_PROFILES.find((q) => q.id === c.id)
    const pic = CREW_PORTRAITS[c.id]
    if (!p || !pic) return ''
    return `
      <li class="badge" id="badge-${c.id}" style="--accent:${c.accent};--body:${p.colourHex}">
        <div class="badge__card" data-badge>
          <section class="badge__side badge__front" aria-label="${esc(L(`${c.nameKo} 사원증 앞면`, `${c.name} staff card, front`))}">
            <p class="badge__studio">EUNGARAGE · STAFF</p>
            <div class="badge__stage"><img class="badge__pic" src="/assets/images/crew-mochi/${c.id}/${c.id}_portrait.webp" alt="${esc(L(c.nameKo, c.name))}" width="${pic.w}" height="${pic.h}" loading="lazy" decoding="async"></div>
            <h2 class="badge__name">${esc(c.nameKo)} <span lang="en">${esc(c.name)}</span></h2>
            <p class="badge__staff">${esc(c.staff ?? '')}</p>
            <p class="badge__role">${esc((isEn ? c.role : c.roleKo) ?? '')}</p>
            <p class="badge__colour"><span class="badge__swatch" aria-hidden="true"></span>${esc(isEn ? CREW_EN[c.id]?.colour ?? '' : c.colour ?? '')}</p>
            <p class="badge__line">“${esc((isEn ? c.lineEn : c.line) ?? '')}”</p>
          </section>
          <section class="badge__side badge__back" aria-label="${esc(L(`${c.nameKo} 사원증 뒷면`, `${c.name} staff card, back`))}">
            <dl>
              <dt>${L('성격', 'Personality')}</dt><dd>${esc(L(p.personality, p.personalityEn))}</dd>
              <dt>${L('좋아하는 것', 'Likes')}</dt><dd>${(isEn ? p.likesEn : p.likes).map(esc).join(' · ')}</dd>
              <dt>${L('작업 습관', 'Habits')}</dt><dd>${(isEn ? p.habitsEn : p.habits).map(esc).join(' · ')}</dd>
              <dt>${L('대표 소품', 'Signature prop')}</dt><dd>${esc(isEn ? CREW_EN[c.id]?.prop ?? '' : c.prop ?? '')}</dd>
              <dt>${L('자주 있는 곳', 'Usually found')}</dt><dd>${esc(L(p.spot, p.spotEn))}</dd>
            </dl>
            <p class="badge__more"><a href="#${c.id}">${esc(L(`${c.nameKo} 자세히`, `More on ${c.name}`))} <span aria-hidden="true">↓</span></a></p>
          </section>
        </div>
        <button type="button" class="badge__flip" data-badge-flip aria-pressed="false" aria-controls="badge-${c.id}">${L('사원증 뒤집기', 'Turn the card over')}</button>
      </li>`
  }).join('')
  const details = CHARACTERS.map((c) => {
    const p = CREW_PROFILES.find((q) => q.id === c.id)
    const pic = CREW_PORTRAITS[c.id]
    if (!p || !pic) return ''
    return `
    <section class="crew-detail" id="${c.id}" aria-labelledby="crew-${c.id}-h" style="--accent:${c.accent}">
      <div class="crew-detail__head">
        <img class="crew-detail__pic" src="/assets/images/crew-mochi/${c.id}/${c.id}_portrait.webp" alt="${esc(L(`${c.nameKo}, ${c.prop ?? ''}을 든 모습`, `${c.name} with the ${CREW_EN[c.id]?.prop.toLowerCase() ?? ''}`))}" width="${pic.w}" height="${pic.h}" loading="lazy" decoding="async">
        <div>
          <p class="eyebrow">${esc(c.staff ?? '')} · ${esc((isEn ? c.role : c.roleKo) ?? '')}</p>
          <h2 id="crew-${c.id}-h">${esc(c.nameKo)} <span lang="en">${esc(c.name)}</span></h2>
          <p>${esc(L(p.personality, p.personalityEn))}</p>
          <p class="crew-detail__walk"><img src="/assets/images/crew-mochi/${c.id}/walk/front/${c.id}_walk_front_01.webp" data-crew-walk="${frames(c.id)}" alt="${esc(L(`${c.nameKo}가 걷는 모습`, `${c.name} walking`))}" width="117" height="105" loading="lazy" decoding="async"><span>${L('차고에서 걷는 모습', 'Walking in the garage')}</span></p>
        </div>
      </div>
      <h3>${L('자주 하는 말', 'Things they say')}</h3>
      <ul class="crew-detail__lines">${(isEn ? p.linesEn : p.lines).map((l) => `<li>“${esc(l)}”</li>`).join('')}</ul>
      <h3>${L('관련 콘텐츠', 'Related')}</h3>
      <p class="link-list">${p.related.map((r) => `<a href="${siteHref(r.href)}">${esc(L(r.label, r.labelEn))} <span aria-hidden="true">→</span></a>`).join(' ')}</p>
      <h3>${L('캐릭터 시트', 'Character sheet')}</h3>
      <p class="crew-detail__note">${c.id === 'reven'
        ? L('정면 · 옆 · 뒤와 앉기 · 걷기 · 식빵 · 기지개 · 두드리기 · 잠자기가 담긴 임레븐의 정본 시트입니다.', "Reven's own sheet: front, sides and back, and sitting, walking, the loaf, a stretch, the paw-tap and a nap.")
        : L('표정 · 동작 · 색상 팔레트가 담긴 원본 디자인 시트입니다.', 'The original design sheet: expressions, moves and colour palette.')}</p>
      <a class="crew-detail__sheet" href="${p.sheet.src}"><img src="${p.sheet.src}" alt="${esc(L(`${c.nameKo} 캐릭터 시트: 앞 · 옆 · 뒤, 표정, 동작, 색상`, `${c.name} character sheet: front, side, back, expressions, moves, colours`))}" width="${p.sheet.w}" height="${p.sheet.h}" loading="lazy" decoding="async"></a>
    </section>`
  }).join('')
  return `
    <ul class="badges">${badges}
    </ul>
    <div class="crew-details">${details}
    </div>`
}

/**
 * DIARY (EUNGARAGE 2.0, PART 11): a minihompy diary — date, title, tag, kind,
 * the note itself, a picture, where it stands. Each note is a <details>, so
 * it opens without a script and reads as plain text; the script only adds
 * the page-turn and the kind filter.
 */
export const DIARY_KIND_EN: Readonly<Record<string, string>> = {
  '개발 진행': 'Progress', '캐릭터 제작': 'Characters', '게임 세계관': 'World', '업데이트': 'Update',
  '버그 수정': 'Bug fix', '제작 비하인드': 'Behind the scenes', '공지사항': 'Notice',
}

export function diaryHtml(source: readonly (typeof DIARY)[number][] = DIARY): string {
  const tagLabel = (t: string): string => (t === 'EUNGARAGE' ? 'EUNGARAGE' : PROJECTS.find((p) => p.id === t)?.title ?? t)
  const who = (id: string): string => { const c = CHARACTERS.find((x) => x.id === id); return c ? L(c.nameKo, c.name) : '' }
  const kindLabel = (k: string): string => L(k, DIARY_KIND_EN[k] ?? k)
  const list = [...source].sort((x, y) => y.date.localeCompare(x.date))
  const filters = ['', ...DIARY_KINDS.filter((k) => source.some((e) => e.kind === k))]
    .map((k, i) => `<button type="button" class="diary-filter" data-diary-filter="${esc(k)}" aria-pressed="${i === 0}">${i === 0 ? L('전체', 'All') : esc(kindLabel(k))}</button>`).join('')
  const tags = ['EUNGARAGE', ...PROJECTS.map((p) => p.id)].filter((t) => source.some((e) => e.tag === t))
    .map((t) => `<button type="button" class="dy-folder" data-diary-tag="${esc(t)}" aria-pressed="false"><span aria-hidden="true">📁</span> ${esc(tagLabel(t))} <small>${source.filter((e) => e.tag === t).length}</small></button>`).join('')
  const entries = list.map((e, i) => {
    const newer = list[i - 1]
    const older = list[i + 1]
    const title = isEn && e.titleEn ? e.titleEn : e.title
    const body = isEn && e.bodyEn ? e.bodyEn : e.body
    return `
      <li class="diary-entry" id="${e.id}" data-kind="${esc(e.kind)}" data-tag="${esc(e.tag)}" data-date="${e.date}">
        <details class="diary-note"${i === 0 ? ' open' : ''}>
          <summary>
            <time datetime="${e.date}">${e.date.replace(/-/g, '.')}</time>
            <span class="diary-note__title">${esc(title)}</span>
            <span class="diary-note__tags"><span class="diary-tag">${esc(tagLabel(e.tag))}</span><span class="diary-kind">${esc(kindLabel(e.kind))}</span><span class="diary-status" data-status="${e.status === '완료' ? 'done' : 'doing'}">${e.status === '완료' ? L('완료', 'Done') : L('진행 중', 'In progress')}</span></span>
          </summary>
          <div class="diary-note__page">
            ${(isEn && e.richEn) || e.rich || body.map((b) => `<p>${esc(b)}</p>`).join('')}
            ${e.image ? `<img src="${esc(e.image.src)}" alt="${esc(isEn && e.image.altEn ? e.image.altEn : e.image.alt)}" width="${e.image.w}" height="${e.image.h}" loading="lazy" decoding="async">` : ''}
            ${e.link ? `<p class="link-list"><a href="${esc(siteHref(e.link.href))}">${esc(isEn && e.link.labelEn ? e.link.labelEn : e.link.label)} <span aria-hidden="true">→</span></a></p>` : ''}
            <p class="diary-note__by">— ${esc(who(e.by))}</p>
            <nav class="dy-pager" aria-label="${L('다른 글', 'Other entries')}">
              ${older ? `<a href="#${older.id}" data-dy-go="${older.id}">← ${L('이전 글', 'Older')}</a>` : '<span></span>'}
              ${newer ? `<a href="#${newer.id}" data-dy-go="${newer.id}">${L('다음 글', 'Newer')} →</a>` : '<span></span>'}
            </nav>
          </div>
        </details>
      </li>`
  }).join('')
  return `
    <div class="dy">
      <aside class="dy-side">
        <section class="dy-box" aria-label="${L('달력', 'Calendar')}"><div class="dy-cal" data-dy-cal></div></section>
        <section class="dy-box"><h2 class="dy-h">${L('게임별', 'By game')}</h2><div class="dy-folders">${tags}</div></section>
        <section class="dy-box"><h2 class="dy-h">${L('종류', 'Kind')}</h2><div class="diary-filters" role="group" aria-label="${L('일지 종류', 'Entry kind')}">${filters}</div></section>
      </aside>
      <div class="dy-main">
        <p class="dy-line" data-dy-line aria-live="polite"></p>
        <ol class="diary-list" reversed>${entries}
        </ol>
        <p class="dy-empty" data-dy-empty hidden>${L('이 조건에 맞는 글이 없어요.', 'No entries match.')}</p>
      </div>
    </div>`
}

/**
 * ARCADE (EUNGARAGE 2.0, PART 14): every mini-game, each a little game
 * cartridge — cream label, the crew member who stars in it, a sticker, how
 * long a round is, the hint, and a PLAY button that goes straight in. The
 * arcade's own games first, then the three that live in the playground's
 * buildings. The best score is this browser's own (filled in by the page
 * script from local storage; there is no online ranking). In the visitor's
 * language: the build writes Korean and the page script redraws in English.
 */
export function arcadeHtml(): string {
  const sticker = ['★', '♡', '✿', '♪', '☁', '✦', '★']
  const card = (g: (typeof ARCADE)[number], i: number): string => {
    const c = CHARACTERS.find((x) => x.id === g.who)
    const name = c ? L(c.nameKo, c.name.charAt(0) + c.name.slice(1).toLowerCase()) : ''
    return `
      <li class="cart" data-arcade-game="${g.id}" style="--accent:${c?.accent ?? '#ff91c8'}">
        <div class="cart__label">
          <span class="cart__sticker" aria-hidden="true">${sticker[i % sticker.length]}</span>
          <span class="cart__badge">${g.where === 'arcade' ? L('아케이드', 'Arcade') : L('놀이터', 'Playground')}</span>
          <img src="/assets/images/crew-mochi/${g.who}/${g.who}_portrait.webp" alt="" width="120" height="120" loading="lazy" decoding="async">
          <span class="cart__ribbon" aria-hidden="true"></span>
        </div>
        <h3 class="cart__title">${esc(g.title)}</h3>
        <p class="cart__tags"><span>#${esc(g.tag)}</span><span>${L(`${g.seconds}초`, `${g.seconds} s`)}</span><span>${esc(name)}</span>${g.secret ? `<span title="${L('별을 모으면 비밀문이 열려요', 'Stars here open the secret door')}">${L('★ 비밀문 별', '★ Secret door')}</span>` : ''}</p>
        <p class="cart__hint">${esc(g.hint)}</p>
        <p class="cart__best" data-arcade-best>${L('최고 점수', 'Best score')} <b>—</b></p>
        <a class="cart__play" href="${playHref(g.id)}" aria-label="${esc(L(`${g.title} 플레이`, `Play ${g.title}`))}">PLAY <span aria-hidden="true">▶</span></a>
      </li>`
  }
  const arcade = ARCADE.filter((g) => g.where === 'arcade')
  const yard = ARCADE.filter((g) => g.where === 'playground')
  return `
    <section class="arcade-shelf" aria-labelledby="arcade-h-arcade">
      <h2 class="arcade-shelf__h" id="arcade-h-arcade">${L('크루의 아케이드 게임', 'The crew’s arcade games')} <small>${arcade.length}</small></h2>
      <ul class="carts">${arcade.map(card).join('')}
      </ul>
    </section>
    ${isV2() ? '' /* 2.0 (11-28): the playground and its three games belong to the first edition */ : `<section class="arcade-shelf" aria-labelledby="arcade-h-yard">
      <h2 class="arcade-shelf__h" id="arcade-h-yard">${L('차고 뒤 놀이터', 'The playground out back')} <small>${yard.length}</small></h2>
      <ul class="carts">${yard.map((g, i) => card(g, i + 3)).join('')}
      </ul>
    </section>`}
    <p class="arcade-note">${L('점수는 이 브라우저에만 저장돼요. 온라인 랭킹은 아직 없어요.', 'Scores are kept in this browser only. There is no online ranking yet.')}</p>`
}

/**
 * RADIO (EUNGARAGE 2.0, PART 17): a pink cassette player with the studio's
 * own songs — the SOUND shelf of the public archive, the files the garage
 * and the playground really play. Nothing plays until the visitor presses
 * play. The list is prerendered, so it reads without a script.
 */
export function radioHtml(): string {
  const tracks = PUBLIC_ARCHIVE.filter((e): e is Extract<typeof e, { kind: 'track' }> => e.kind === 'track')
  const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
  return `
    <div class="cassette" data-cassette>
      <img class="cassette__dj" src="/assets/images/crew-mochi/yomi/yomi_portrait.webp" alt="${L('요미, 카세트 플레이어를 든 모습', 'YOMI, holding a cassette player')}" width="140" height="140" loading="lazy" decoding="async">
      <div class="cassette__body">
        <p class="cassette__label">EUNGARAGE RADIO <span>· DJ ${L('요미', 'YOMI')}</span></p>
        <p class="cassette__now" data-radio-now aria-live="polite">${L('재생 버튼을 눌러 주세요', 'Press play')}</p>
        <div class="cassette__reels" aria-hidden="true"><i></i><i></i></div>
        <div class="cassette__bar"><input type="range" min="0" max="1000" value="0" step="1" data-radio-seek aria-label="${L('재생 위치', 'Position')}"><span data-radio-time>0:00 / 0:00</span></div>
        <div class="cassette__keys">
          <button type="button" data-radio="prev" aria-label="${L('이전 곡', 'Previous song')}">⏮</button>
          <button type="button" data-radio="play" aria-label="${L('재생', 'Play')}" aria-pressed="false">▶</button>
          <button type="button" data-radio="next" aria-label="${L('다음 곡', 'Next song')}">⏭</button>
          <button type="button" data-radio="mute" aria-label="${L('음소거', 'Mute')}" aria-pressed="false">🔈</button>
          <button type="button" data-radio="repeat" data-repeat="all" aria-label="${L('반복: 전체', 'Repeat: all')}">🔁</button>
          <label class="cassette__vol"><span class="visually-hidden">${L('볼륨', 'Volume')}</span><input type="range" min="0" max="100" value="60" data-radio-vol aria-label="${L('볼륨', 'Volume')}"></label>
        </div>
      </div>
    </div>
    <ol class="playlist" data-playlist>${tracks.map((t, i) => `
      <li><button type="button" data-track="${i}" data-src="${t.src}"><b>${esc(isEn ? t.titleEn : t.title)}</b><span>${esc(isEn ? t.noteEn : t.note)}</span><time>${mmss(t.length)}</time></button></li>`).join('')}
    </ol>
    <p class="radio-note">${L('임레븐의 목소리 코너는 아직 녹음이 없어 비어 있어요. 녹음이 생기면 여기에 열어 둘게요.', 'REVEN’s voice corner is empty: there are no recordings yet. When there are, it will open here.')}</p>`
}
