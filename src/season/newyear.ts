import '@/styles/season.css'
import { L } from '@/systems/i18n'
import { motion } from '@/systems/motion'
import { headTopFor } from '@/season/anchor'
import { garlandSvg, HAT_SVG, SHEEP_SVG } from '@/season/art'

/**
 * The 2027 new-year dressing itself (see src/season/season.ts for when).
 *
 * Every piece is laid over what is already there and takes no room in the
 * layout — nothing moves, nothing that could be pressed is covered (the
 * layers do not take the pointer) — except the two places that say what it is
 * for in words: a card on the home page and a line over the guestbook.
 *
 *   outside the garage   snow falling, snow in the corners, the red sheep doll
 *   every page           a string of lights under the bar
 *   in the garage        each of the crew in a small red woolly hat
 *   home, guestbook      "leave a wish for 2027"
 */

// ── A string of lights under the bar ─────────────────────────────────────
function lights(): void {
  const nav = document.querySelector<HTMLElement>('.site-nav')
  if (!nav || nav.querySelector('.ny-lights')) return
  const holder = document.createElement('div')
  holder.className = 'ny-lights'
  holder.setAttribute('aria-hidden', 'true')
  nav.append(holder)
  let drawn = 0
  const draw = (): void => {
    const w = Math.round(nav.getBoundingClientRect().width)
    if (!w || Math.abs(w - drawn) < 24) return
    drawn = w
    holder.innerHTML = garlandSvg(w)
  }
  draw()
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(draw).observe(nav)
}

// ── Outside the garage: snow, and the sheep ──────────────────────────────
interface Flake { x: number; y: number; r: number; v: number; sway: number; phase: number }

function snow(stage: HTMLElement, scene: HTMLElement): void {
  const canvas = document.createElement('canvas')
  canvas.className = 'ny-snow'
  stage.append(canvas)
  const g = canvas.getContext('2d')
  if (!g) return
  let w = 0
  let h = 0
  let flakes: Flake[] = []
  const size = (): void => {
    const r = stage.getBoundingClientRect()
    if (!r.width || !r.height) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    w = r.width
    h = r.height
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    const want = Math.max(18, Math.min(70, Math.round((w * h) / 15000)))
    flakes = Array.from({ length: want }, (_, i) => flakes[i] ?? {
      x: Math.random() * w, y: Math.random() * h, r: 1 + Math.random() * 2.4,
      v: 16 + Math.random() * 30, sway: 6 + Math.random() * 14, phase: Math.random() * 6.28,
    })
    paint(0)
  }
  const paint = (dt: number): void => {
    g.clearRect(0, 0, w, h)
    g.fillStyle = '#fff'
    for (const f of flakes) {
      f.y += f.v * dt
      f.phase += dt * 0.9
      if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w }
      g.globalAlpha = 0.55 + (f.r / 3.4) * 0.4
      g.beginPath()
      g.arc(f.x + Math.sin(f.phase) * f.sway, f.y, f.r, 0, 6.2832)
      g.fill()
    }
    g.globalAlpha = 1
  }
  size()
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(size).observe(stage)
  let last = 0
  const tick = (now: number): void => {
    requestAnimationFrame(tick)
    // Nothing to draw while the entrance is not on screen, the tab is hidden, or motion is asked to be still.
    if (document.hidden || motion.reduced || scene.hidden || !scene.getClientRects().length) { last = 0; return }
    if (scene.getBoundingClientRect().bottom < 0) { last = 0; return }
    if (now - last < 33) return                       // about thirty frames a second is plenty for snow
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
    last = now
    paint(dt)
  }
  requestAnimationFrame(tick)
}

function outside(): void {
  const scene = document.querySelector<HTMLElement>('[data-alley]')
  const stage = scene?.querySelector<HTMLElement>('.alley__stage')
  if (!scene || !stage || stage.querySelector('.ny-out')) return
  const layer = document.createElement('div')
  layer.className = 'ny-out'
  layer.setAttribute('aria-hidden', 'true')
  layer.innerHTML = `
    <span class="ny-drift ny-drift--l"></span><span class="ny-drift ny-drift--r"></span>
    <span class="ny-sign"><b>2027</b><i>HAPPY NEW YEAR</i></span>
    <span class="ny-sheep">${SHEEP_SVG}</span>`
  stage.append(layer)
  snow(layer, scene)
}

// ── In the garage: a hat on each of the crew ─────────────────────────────
const MOVES = ['is-turn', 'is-tilt', 'is-sway', 'is-hop', 'is-pet', 'is-lifted', 'is-landing', 'is-carried'] as const

function dress(npc: HTMLElement): void {
  const art = npc.querySelector<HTMLImageElement>(':scope > .npc__art')
  if (!art || npc.querySelector(':scope > .ny-wear')) return
  // A box exactly over the picture — same size, same anchoring, same small
  // movements — so the hat is on the head through a hop, a turn or a lift.
  const wear = document.createElement('span')
  wear.className = 'ny-wear'
  wear.setAttribute('aria-hidden', 'true')
  wear.innerHTML = `<span class="ny-hat">${HAT_SVG}</span>`
  const hat = wear.firstElementChild as HTMLElement
  art.after(wear)
  let shown = ''
  const sync = (): void => {
    const src = art.getAttribute('src') ?? ''
    const at = headTopFor(src)
    if (!at) { wear.hidden = true; return }
    wear.hidden = false
    if (src !== shown) {
      shown = src
      hat.style.left = `${at[0] / 10}%`
      hat.style.top = `${at[1] / 10}%`
    }
    if (art.naturalWidth && art.naturalHeight) wear.style.aspectRatio = `${art.naturalWidth} / ${art.naturalHeight}`
    if (wear.style.height !== art.style.height) wear.style.height = art.style.height
    if (wear.style.transform !== art.style.transform) wear.style.transform = art.style.transform
    for (const c of MOVES) wear.classList.toggle(c, art.classList.contains(c))
    align()
  }
  // The same animation on both, started at the same moment: a hat put on
  // somebody already at work would otherwise sway a beat behind the head.
  const align = (): void => {
    if (typeof art.getAnimations !== 'function') return
    const mine = wear.getAnimations()
    if (!mine.length) return
    const theirs = art.getAnimations()
    for (const m of mine) {
      const name = (m as CSSAnimation).animationName
      const t = theirs.find((a) => (a as CSSAnimation).animationName === name)
      if (!name || !t) continue
      if (t.startTime !== null && m.startTime !== null) {
        if (m.startTime !== t.startTime) m.startTime = t.startTime
      } else {
        void Promise.all([t.ready, m.ready]).then(() => { if (t.startTime !== null) m.startTime = t.startTime }).catch(() => undefined)
      }
    }
  }
  sync()
  new MutationObserver((records) => {
    // A movement played again is the class taken off and put back in one go
    // (the turn's class is never taken off otherwise): the picture's animation
    // starts over, so the hat's must too, or the head turns under a still hat.
    const again = new Set<string>()
    for (const r of records) {
      if (r.attributeName !== 'class') continue
      const before = (r.oldValue ?? '').split(/\s+/)
      for (const c of MOVES) if (!before.includes(c) && art.classList.contains(c)) again.add(c)
    }
    if (again.size) {
      for (const c of again) wear.classList.remove(c)
      void wear.offsetWidth
    }
    sync()
  }).observe(art, { attributes: true, attributeFilter: ['src', 'class', 'style'], attributeOldValue: true })
  // Working and sitting are the body's state, set on the one wearing it.
  new MutationObserver(() => requestAnimationFrame(align)).observe(npc, { attributes: true, attributeFilter: ['data-state'] })
  art.addEventListener('load', sync)
}

// ── Words: a wish for the year ───────────────────────────────────────────
function wishCard(profile: HTMLElement): void {
  if (profile.querySelector('.ny-wish')) return
  const card = document.createElement('section')
  card.className = 'ny-wish'
  card.setAttribute('aria-labelledby', 'ny-wish-h')
  card.innerHTML = `
    <span class="ny-wish__doll" aria-hidden="true">${SHEEP_SVG}</span>
    <div class="ny-wish__text">
      <h3 id="ny-wish-h">${L('2027 새해 소원 모으기', 'Wishes for 2027')}</h3>
      <p>${L('붉은 양의 해가 밝았어요. 차고에 새해 소원을 하나 남겨 주세요.', 'The year of the red sheep is here. Leave the garage a wish for the new year.')}</p>
      <a href="/guestbook.html">${L('소원 남기러 가기', 'Leave a wish')} <span aria-hidden="true">→</span></a>
    </div>`
  profile.append(card)
}

function guestbookLine(): void {
  const book = document.querySelector<HTMLElement>('[data-guestbook]')
  if (!book || document.querySelector('.ny-book')) return
  const line = document.createElement('p')
  line.className = 'ny-book'
  line.innerHTML = `<span class="ny-book__doll" aria-hidden="true">${SHEEP_SVG}</span><span><b>${L('2027 새해 소원 모으기', 'Wishes for 2027')}</b> ${L('새해에 이루고 싶은 것, 차고에 바라는 것을 방명록에 적어 주세요. 크루가 하나씩 읽어요.', 'What you hope for this year, or from the garage — write it in the guestbook. The crew read every one.')}</span>`
  book.before(line)
}

export function mountNewYear(): void {
  const root = document.documentElement
  if (root.dataset['season'] === 'newyear') return
  root.dataset['season'] = 'newyear'
  lights()
  outside()
  guestbookLine()
  const look = (within: ParentNode): void => {
    for (const npc of within.querySelectorAll<HTMLElement>('.npc')) dress(npc)
    const profile = within.querySelector<HTMLElement>('.mh-profile')
    if (profile) wishCard(profile)
  }
  look(document)
  // The room, its crew and the home page arrive after the door opens.
  new MutationObserver((records) => {
    for (const r of records) {
      for (const n of r.addedNodes) {
        if (!(n instanceof HTMLElement)) continue
        if (n.classList.contains('npc')) dress(n)
        else if (n.firstElementChild) look(n)
      }
    }
    if (!document.querySelector('.ny-lights')) lights()
  }).observe(document.body, { childList: true, subtree: true })
}
