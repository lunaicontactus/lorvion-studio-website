/**
 * 별똥별 받기 on the pixel screen (EUNGARAGE 2.0, PART 14.2). The rules are
 * ./round.ts, the listing ./def.ts (this file is fetched when the game is
 * opened); this draws them and turns keys, pads and pointers into them.
 * The catcher is MOMO from the room's own frames (spritesFor), pixelised the
 * way the other games do it, so the arcade and the garage are one crew.
 */
import './starfall.css'
import { PixelStage, SCREEN } from '@/games/pixel/stage'
import { HEART, HEART_EMPTY, PAL, STAR, SPARK } from '@/games/pixel/art'
import { pixelize, mirrored, fromRows, type PixelSprite } from '@/games/pixel/sprites'
import { drawText, textWidth } from '@/games/pixel/font'
import { spritesFor } from '@/data/sprites'
import { seededRandom } from '@/scenes/npc'
import { L } from '@/systems/i18n'
import { FIELD, HEARTS, MAGNET, SECONDS, StarfallRound, starsFor } from '@/games/starfall/round'
import type { GameHost, GameInstance } from '@/games/types'
import type { GameInputEvent } from '@/games/input'


/** The pink wish-star, made on first draw (no canvas before there is a page). */
let wishSprite: PixelSprite | null = null
const WISH = (): PixelSprite => (wishSprite ??= fromRows([
  '....#....',
  '...#+#...',
  '#########',
  '.#++#++#.',
  '..#####..',
  '.##...##.',
  '#.......#',
], { '#': PAL.pink, '+': PAL.white }))

/** A rain cloud (10 px either side of its middle hits) and a little lightning bolt. */
let cloudSprite: PixelSprite | null = null
const RAIN = (): PixelSprite => (cloudSprite ??= fromRows([
  '.......####.........',
  '.....##++++##.......',
  '...##++++++++#####..',
  '..#++++++++++++++##.',
  '.#++++++++++++++++#.',
  '#+++++++++++++++++#.',
  '####################',
  '..b....b....b....b..',
  '....b....b....b.....',
  '..b....b....b....b..',
], { '#': '#6e7391', '+': '#b9bdd6', b: '#7fc8ff' }))
let boltSprite: PixelSprite | null = null
const BOLT = (): PixelSprite => (boltSprite ??= fromRows([
  '...###',
  '..###.',
  '.###..',
  '######',
  '..###.',
  '.###..',
  '.##...',
  '##....',
  '#.....',
], { '#': '#ffe14d' }))

export const create = (host: GameHost): GameInstance => new StarfallGame(host)

interface Burst { x: number; y: number; t: number; text: string; color: string; sparks: boolean }

class StarfallGame implements GameInstance {
  readonly #host: GameHost
  readonly #stage: PixelStage
  readonly #round: StarfallRound
  readonly #pad: HTMLElement
  #walkR: PixelSprite[] = []
  #walkL: PixelSprite[] = []
  #idle: PixelSprite | null = null
  #running = false
  #ended = false
  #t = 0
  #bursts: Burst[] = []
  /** Seconds of the red flash after a hit. */
  #hurt = 0

  constructor(host: GameHost) {
    this.#host = host
    const seed = Number(new URLSearchParams(location.search).get('starseed'))
    this.#round = new StarfallRound({ seconds: SECONDS, ...(Number.isFinite(seed) && seed > 0 ? { random: seededRandom(seed) } : {}) })
    host.root.classList.add('pixel-game', 'starfall')
    this.#stage = new PixelStage({ root: host.root, border: PAL.ink })
    this.#pad = document.createElement('div')
    this.#pad.className = 'pixel-game__pad pixel-game__pad--controls'
    this.#pad.innerHTML = host.touch
      ? `<span class="pixel-pad__dir">
           <button type="button" class="pixel-pad__btn" data-control="left" aria-label="${L('왼쪽', 'Left')}">◀</button>
           <button type="button" class="pixel-pad__btn" data-control="right" aria-label="${L('오른쪽', 'Right')}">▶</button>
         </span>`
      : `<span><kbd>←</kbd><kbd>→</kbd> ${L('움직이기 · 마우스로 끌어도 돼요', 'move · or drag with the mouse')}</span><span class="starfall__rule">${L('비구름·번개 피하기 · 분홍 별 = 자석', 'dodge clouds and bolts · pink star = magnet')}</span>`
    host.root.append(this.#pad)
    void this.#load()
    this.#draw()
  }

  async #load(): Promise<void> {
    const set = spritesFor('momo')
    const right = set?.walk.right.frames.slice(0, 4) ?? []
    const [walk, idle] = await Promise.all([
      Promise.all(right.map((f) => pixelize(f, 22))),
      set ? pixelize(set.idle.front.frames[0]!, 22) : Promise.resolve(null),
    ])
    this.#walkR = walk.filter((s): s is PixelSprite => !!s)
    this.#walkL = this.#walkR.map(mirrored)
    this.#idle = idle
    this.#draw()
  }

  start(): void { this.#running = true }
  pause(): void {
    this.#running = false
    this.#round.control('left', false)
    this.#round.control('right', false)
    this.#round.aim(null)
  }
  resume(): void { this.#running = true }
  destroy(): void {
    this.#running = false
    this.#stage.destroy()
    this.#pad.remove()
  }

  /** A point in the game's box, as a point on the pixel screen. */
  #screenX(e: GameInputEvent): number | null {
    if (e.x === undefined) return null
    const root = this.#host.root.getBoundingClientRect()
    const c = this.#stage.canvas.getBoundingClientRect()
    if (!c.width) return null
    return ((root.left + e.x - c.left) / c.width) * SCREEN.w
  }

  onInput(e: GameInputEvent): void {
    if ((e.kind === 'PRESS' || e.kind === 'RELEASE') && e.control) this.#round.control(e.control, e.kind === 'PRESS')
    if (e.kind === 'POINT' || e.kind === 'DRAG_START' || e.kind === 'DRAG_MOVE') this.#round.aim(this.#screenX(e))
    if (e.kind === 'DRAG_END') this.#round.aim(null)
  }

  step(dt: number, secondsLeft: number): void {
    if (!this.#running || this.#ended) return
    const s = Math.min(dt, 50) / 1000
    this.#t += s
    this.#hurt = Math.max(0, this.#hurt - s)
    for (const ev of this.#round.step(s)) {
      if (ev.kind === 'catch') {
        this.#host.sfx(ev.wish ? 'star_get' : 'starfall_catch', ev.wish ? 0.3 : 0.26)
        this.#burst(ev.x, ev.y, ev.wish ? `MAGNET +${ev.points}` : `+${ev.points}`, ev.wish ? PAL.pink : ev.mult >= 3 ? PAL.white : PAL.gold, true)
      } else if (ev.kind === 'miss' && ev.chain >= 5) {
        this.#burst(ev.x, FIELD.floor - 4, 'X1', '#9aa0c8', false)
      } else if (ev.kind === 'hit') {
        this.#host.sfx('game_fail', 0.22)
        this.#hurt = 0.35
        this.#burst(this.#round.x, FIELD.floor - 30, ev.hearts > 0 ? '-1' : 'OUCH', PAL.red, false)
      }
    }
    for (const b of this.#bursts) b.t += s
    this.#bursts = this.#bursts.filter((b) => b.t < 0.9)
    const r = this.#round
    this.#host.hud(r.score, secondsLeft)
    this.#host.root.dataset['x'] = String(Math.round(r.x))
    this.#host.root.dataset['caught'] = String(r.caught)
    this.#host.root.dataset['hearts'] = String(r.hearts)
    this.#draw()
    if (r.over) this.#finish('caught')
    else if (secondsLeft <= 0) this.#finish('time')
  }

  #burst(x: number, y: number, text: string, color: string, sparks: boolean): void {
    this.#bursts.push({ x, y, t: 0, text, color, sparks })
  }

  #finish(reason: 'time' | 'caught'): void {
    if (this.#ended) return
    this.#ended = true
    this.#running = false
    const r = this.#round
    const what = L(`별 ${r.caught}개 · 최고 ${r.bestChain}연속 · 소원별 ${r.wishes}개`, `${r.caught} stars · best chain ${r.bestChain} · ${r.wishes} wish-stars`)
    this.#host.end({
      score: r.score,
      reason,
      detail: reason === 'caught' ? L(`구름과 번개에 세 번 맞았어요 · ${what}`, `Hit three times by clouds and bolts · ${what}`) : what,
      stars: starsFor(r.score),
      success: reason === 'time',
    })
  }

  #draw(): void {
    const ctx = this.#stage.ctx
    const r = this.#round
    // A small jolt when MOMO is hit (none for less motion: the red flash says it).
    const shake = this.#hurt > 0 && !this.#host.reduced ? Math.round(Math.sin(this.#t * 90) * 2) : 0
    ctx.save()
    ctx.translate(shake, 0)
    // Sky in three bands, a few still stars that twinkle, the moon.
    ctx.fillStyle = PAL.night
    ctx.fillRect(-4, 0, SCREEN.w + 8, 56)
    ctx.fillStyle = PAL.night2
    ctx.fillRect(-4, 56, SCREEN.w + 8, 50)
    ctx.fillStyle = PAL.night3
    ctx.fillRect(-4, 106, SCREEN.w + 8, FIELD.floor - 106)
    const tw = Math.floor(this.#t * 2)
    for (const [x, y, k] of [[14, 10, 0], [52, 22, 1], [90, 8, 2], [130, 30, 0], [168, 12, 1], [204, 26, 2], [228, 6, 0], [30, 44, 1], [150, 52, 2]] as const) {
      ctx.fillStyle = (tw + k) % 3 === 0 ? PAL.white : PAL.star
      ctx.fillRect(x, y, 1, 1)
    }
    ctx.fillStyle = PAL.moon
    ctx.fillRect(196, 14, 10, 10)
    ctx.fillRect(194, 16, 14, 6)
    ctx.fillRect(198, 12, 6, 14)
    // The garage roof the catcher stands on.
    ctx.fillStyle = PAL.wood2
    ctx.fillRect(-4, FIELD.floor, SCREEN.w + 8, SCREEN.h - FIELD.floor)
    ctx.fillStyle = PAL.wood
    ctx.fillRect(-4, FIELD.floor, SCREEN.w + 8, 2)
    // The magnet: a pink glow round MOMO while it lasts.
    if (r.magnet > 0) {
      const pulse = this.#host.reduced ? 0 : Math.floor(this.#t * 8) % 2
      ctx.fillStyle = 'rgba(255,143,177,.18)'
      ctx.fillRect(Math.round(r.x - 22 - pulse), FIELD.floor - 34, 44 + pulse * 2, 34)
      ctx.fillStyle = 'rgba(255,143,177,.3)'
      ctx.fillRect(Math.round(r.x - 16), FIELD.floor - 28, 32, 28)
    }
    // Falling stars, each with a short tail (pink while the magnet pulls).
    for (const st of r.stars) {
      const sp = st.wish ? WISH() : STAR()
      ctx.fillStyle = st.wish || r.magnet > 0 ? 'rgba(255,143,177,.5)' : 'rgba(255,210,87,.4)'
      ctx.fillRect(Math.round(st.x), Math.round(st.y - 10), 1, 8)
      ctx.drawImage(sp.canvas, Math.round(st.x - sp.w / 2), Math.round(st.y - sp.h / 2))
    }
    // Clouds and bolts.
    for (const hz of r.hazards) {
      const sp = hz.kind === 'cloud' ? RAIN() : BOLT()
      if (hz.kind === 'bolt') {
        ctx.fillStyle = 'rgba(255,225,77,.35)'
        ctx.fillRect(Math.round(hz.x), Math.round(hz.y - 14), 1, 8)
      }
      ctx.drawImage(sp.canvas, Math.round(hz.x - sp.w / 2), Math.round(hz.y - sp.h / 2))
    }
    // The catcher (blinking while she is safe after a hit).
    const frames = r.facing > 0 ? this.#walkR : this.#walkL
    const sp = r.vx !== 0 ? frames[Math.floor(this.#t * 10) % Math.max(1, frames.length)] ?? this.#idle : this.#idle ?? frames[0] ?? null
    const blink = r.safe > 0 && Math.floor(this.#t * 12) % 2 === 0
    if (!blink) {
      if (sp) ctx.drawImage(sp.canvas, Math.round(r.x - sp.w / 2), Math.round(FIELD.floor - sp.h + 1))
      else {
        ctx.fillStyle = PAL.pink
        ctx.fillRect(Math.round(r.x - 10), FIELD.floor - 18, 20, 18)
      }
    }
    // Sparkles and points.
    for (const b of this.#bursts) {
      if (b.sparks) {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2
          const d = 3 + b.t * 26
          const frame = SPARK[Math.min(SPARK.length - 1, Math.floor(b.t * 5))]!()
          ctx.drawImage(frame.canvas, Math.round(b.x + Math.cos(a) * d - frame.w / 2), Math.round(b.y + Math.sin(a) * d - frame.h / 2))
        }
      }
      drawText(ctx, b.text, Math.round(Math.max(2, Math.min(SCREEN.w - 2 - textWidth(b.text), b.x - textWidth(b.text) / 2))), Math.round(b.y - 12 - b.t * 14), b.color)
    }
    ctx.restore()
    // A hit: the screen flashes red.
    if (this.#hurt > 0) {
      ctx.fillStyle = `rgba(224,88,74,${(0.35 * this.#hurt / 0.35).toFixed(2)})`
      ctx.fillRect(0, 0, SCREEN.w, SCREEN.h)
    }
    // HUD: hearts, the multiplier and chain, the magnet's time, the stars caught.
    for (let i = 0; i < HEARTS; i++) ctx.drawImage((i < r.hearts ? HEART() : HEART_EMPTY()).canvas, 4 + i * 9, 4)
    const m = r.mult
    const chain = `X${m} ${r.chain}`
    drawText(ctx, chain, 4, 13, m >= 4 ? PAL.pink : m >= 2 ? PAL.gold : PAL.white, m >= 2 ? 2 : 1)
    if (r.magnet > 0) {
      drawText(ctx, 'MAGNET', 4, m >= 2 ? 26 : 21, PAL.pink)
      ctx.fillStyle = PAL.pink
      ctx.fillRect(4, (m >= 2 ? 26 : 21) + 7, Math.round(30 * r.magnet / MAGNET), 2)
    }
    const n = `STAR ${r.caught}`
    drawText(ctx, n, SCREEN.w - 4 - textWidth(n), 5, PAL.white)
  }
}
