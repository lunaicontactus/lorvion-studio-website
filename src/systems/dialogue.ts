/**
 * Who says what, and when (EUNGARAGE 2.0, crew lines).
 *
 * The crowd (src/systems/crowd.ts) already decides *whether* there is room
 * for a bubble: how many may be up at once (two on a desk, one on a phone)
 * and how soon after the last one. This decides *what*, and arranges the
 * one thing no single member of the crew can — a conversation between them.
 *
 *   No repeats. Each character's lines of each kind are drawn so that a line
 *   cannot come back until most of the others of its kind have been said
 *   (`LineDeck`); a conversation cannot come back until `TALK_WINDOW` others
 *   have been had. The memory outlives one visit to the garage: going out to
 *   the playground and back does not start the crew over.
 *
 *   Conversations are rare and need a coincidence. The first two speakers
 *   have to be standing near each other and free to look up; everybody in it
 *   has to be in the room. Nobody walks over for one: the others chime in
 *   from where they are. One at a time, never while one of the room's own
 *   scenes is going on (src/systems/interactions.ts), a long gap after each,
 *   and while one runs the rest of the room keeps quiet so it can be read.
 *
 *   The visitor outranks it. Touching anybody in a conversation ends it; a
 *   panel opening ends it. A bubble never takes a click (CSS pointer-events:
 *   none), and there is no clock in here: the room steps it, so a hidden tab
 *   is a conversation that waits, and reduced motion still reads the words.
 */
import { lang as siteLang, type Lang } from '@/systems/i18n'
import { chatterLines } from '@/data/chatter'
import type { CrewTalk } from '@/data/crewTalks'
import { loadedTalks } from '@/data/lineBook'
import type { Line } from '@/data/crewLines'
import type { ChatterMood } from '@/types/character'

/** What the director needs of one of the crew. src/scenes/npc.ts's handle is one. */
export interface DialogueMember {
  readonly id: string
  readonly at: { readonly x: number; readonly y: number }
  readonly away: boolean
  /** Free to look up for a moment. */
  readonly openTo: boolean
  glanceAt(point: { readonly x: number; readonly y: number }, ms?: number): boolean
  /** Put `text` up over its head for `ms`. False when there is no room for it. */
  speak(text: string, ms: number): boolean
  /**
   * Walk over to stand at `to` (a floor point) for a conversation. How long
   * that will take in ms, or -1 when it cannot go now.
   */
  stepNear?(to: { readonly x: number; readonly y: number }): number
}

/**
 * How long a bubble stays up, by how much there is to read: about a second
 * and a half to notice it, then a little per character. Korean packs more
 * into a character than English does, so it gets more per character.
 */
export function bubbleMs(text: string, lang: Lang = siteLang): number {
  const n = [...text].length
  const ms = lang === 'en' ? 1500 + 62 * n : 1500 + 140 * n
  return Math.round(Math.min(BUBBLE_MAX, Math.max(BUBBLE_MIN, ms)))
}
export const BUBBLE_MIN = 2400
export const BUBBLE_MAX = 5400

/**
 * How many draws a line is kept out for: all but a few of its kind, so the
 * next one is still a choice rather than a rota.
 */
export function lineWindow(n: number): number {
  return Math.max(0, n - Math.max(2, Math.ceil(n / 4)))
}

/**
 * Lines of one kind, drawn so none comes back within `window` draws. One
 * random number per draw, exactly like the plain pick it replaces, so a
 * pinned route (?npcseed) walks the way it always did.
 */
export class LineDeck {
  readonly size: number
  readonly window: number
  #recent: number[] = []

  constructor(size: number, window = lineWindow(size)) {
    this.size = size
    this.window = Math.min(window, Math.max(0, size - 1))
  }

  draw(random: () => number): number {
    const shut = new Set(this.#recent)
    const open: number[] = []
    for (let i = 0; i < this.size; i++) if (!shut.has(i)) open.push(i)
    const pick = open[Math.min(open.length - 1, Math.floor(random() * open.length))] ?? 0
    this.#recent.push(pick)
    if (this.#recent.length > this.window) this.#recent.shift()
    return pick
  }
}

/** What the crew remember between visits to the garage, for this page. */
export interface DialogueMemory {
  readonly decks: Map<string, LineDeck>
  /** When each conversation was last had, counted in conversations. */
  readonly played: Map<string, number>
  turn: number
}

export function freshMemory(): DialogueMemory {
  return { decks: new Map(), played: new Map(), turn: 0 }
}

const SHARED = freshMemory()

/** A conversation is not had again until this many others have been. */
export const TALK_WINDOW = 24
/** Nothing in the first stretch: the visitor is still arriving, and MOMO is saying hello. */
const NOT_BEFORE = 24_000
/** Between one conversation ending and the next being looked for. */
const GAP: readonly [number, number] = [38_000, 66_000]
/** A look that found nobody tries again soon: the coincidence may be a second away. */
const RETRY = 2500
/** How near the first two must be, in world units: a couple of body widths. */
const NEAR = 760
/** The same two do not open a conversation again for a good while. */
const PAIR_GAP = 150_000
/** A line that finds the screen full waits this long for room, then the talk is dropped. */
const WAIT_FOR_ROOM = 6000
/** The next line comes in while the last is still being read (desktop). */
const OVERLAP = 0.72

export interface DialogueOptions {
  readonly random?: () => number
  readonly lang?: Lang
  /** Everything waits longer (a phone, where two of them share a third of the room). */
  readonly slow?: number
  /** Let the next line come in before the last one has gone. Off where only one bubble fits. */
  readonly overlap?: boolean
  /** Something else is going on between them (a scene); no conversation now. */
  readonly busy?: () => boolean
  readonly talks?: readonly CrewTalk[]
  readonly memory?: DialogueMemory
  /**
   * How far apart two of them stand to talk, centre to centre, in world
   * units (11-22: about one and a half body widths — near enough to be
   * talking to each other, clear enough that neither covers the other).
   */
  readonly talkGap?: number
  /** A free floor point near (x, y) for someone to stand at, ignoring `except`; null if none. */
  readonly spotFor?: (x: number, y: number, except: readonly string[]) => { readonly x: number; readonly y: number } | null
}

interface Running {
  readonly talk: CrewTalk
  readonly who: readonly string[]
  /** The next line to say. */
  i: number
  /** When it is due, on the director's clock. */
  due: number
  /** Since when the next line has been waiting for room, or null. */
  waiting: number | null
  /** The first two, to turn to each other once the one walking over has arrived. */
  face: readonly [DialogueMember, DialogueMember] | null
}

export class DialogueDirector {
  readonly #members = new Map<string, DialogueMember>()
  readonly #random: () => number
  readonly #lang: Lang
  readonly #slow: number
  readonly #overlap: boolean
  readonly #busy: () => boolean
  readonly #talkGap: number
  readonly #spotFor: DialogueOptions['spotFor']
  #talks: readonly CrewTalk[] = []
  readonly #memory: DialogueMemory
  /** A shuffle per visit, so the never-had conversations do not always come in the same order. */
  readonly #rank = new Map<string, number>()
  readonly #pairs = new Map<string, number>()
  readonly #log: string[] = []
  /** Until when each one's own last line is up, so a conversation does not talk over it. */
  readonly #saying = new Map<string, number>()
  #clock = 0
  #next = NOT_BEFORE
  #paused = false
  #running: Running | null = null

  constructor(opts: DialogueOptions = {}) {
    this.#random = opts.random ?? Math.random
    this.#lang = opts.lang ?? siteLang
    this.#slow = opts.slow ?? 1
    this.#overlap = opts.overlap ?? true
    this.#busy = opts.busy ?? (() => false)
    this.#talkGap = opts.talkGap ?? 0
    this.#spotFor = opts.spotFor
    this.#memory = opts.memory ?? SHARED
    this.setTalks(opts.talks ?? loadedTalks())
    this.#next = NOT_BEFORE * this.#slow
  }

  /** The conversations to choose from (they load after the room: src/data/lineBook.ts). */
  setTalks(talks: readonly CrewTalk[]): void {
    this.#talks = talks
    for (const t of talks) if (!this.#rank.has(t.id)) this.#rank.set(t.id, this.#random())
  }

  join(m: DialogueMember): void {
    this.#members.set(m.id, m)
  }

  leave(id: string): void {
    this.#members.delete(id)
    if (this.#running?.who.includes(id)) this.#end()
  }

  // ── One line ─────────────────────────────────────────────────────────────
  /**
   * A line for this character in this mood, in the visitor's language, not
   * one it has said lately. Null when it has nothing for the mood.
   */
  line(id: string, mood: ChatterMood, random: () => number = this.#random): string | null {
    const pool = chatterLines(id, mood)
    if (pool.length === 0) return null
    const key = `${id}:${mood}`
    let deck = this.#memory.decks.get(key)
    if (!deck || deck.size !== pool.length) {
      deck = new LineDeck(pool.length)
      this.#memory.decks.set(key, deck)
    }
    const line = pool[deck.draw(random)]
    if (!line) return null
    const text = this.#say(line)
    this.#saying.set(id, this.#clock + bubbleMs(text, this.#lang))
    return text
  }

  #say(line: Line): string {
    return this.#lang === 'en' ? line.en : line.ko
  }

  // ── Conversations ────────────────────────────────────────────────────────
  /** The conversation going on, if any. */
  get running(): { readonly id: string; readonly who: readonly string[] } | null {
    return this.#running ? { id: this.#running.talk.id, who: this.#running.who } : null
  }

  /** While one is going on, nobody else in the room starts talking over it. */
  get quiet(): boolean {
    return this.#running !== null
  }

  /** Whether this one is in the conversation going on. */
  holds(id: string): boolean {
    return this.#running?.who.includes(id) ?? false
  }

  /** The visitor wants this one: whatever it was saying to the others can wait. */
  interrupt(id: string): void {
    if (this.holds(id)) this.#end()
  }

  /** A panel or a game is up: no conversations, and the one going on is over. */
  setPaused(paused: boolean): void {
    this.#paused = paused
    if (paused && this.#running) this.#end()
  }

  /** Every conversation had in this room, in order. For the tests and the report. */
  get history(): readonly string[] {
    return this.#log
  }

  step(dt: number): void {
    this.#clock += dt
    if (this.#running) {
      this.#advance()
      return
    }
    if (this.#paused || this.#clock < this.#next) return
    if (this.#busy() || !this.#start()) this.#next = this.#clock + RETRY
  }

  /** Whether this conversation may be had again yet. */
  #fresh(talk: CrewTalk): boolean {
    const last = this.#memory.played.get(talk.id)
    if (last === undefined) return true
    const window = Math.min(TALK_WINDOW, this.#talks.length - 1)
    return this.#memory.turn - last > window
  }

  #start(): boolean {
    // The one had longest ago (or never) first; among the never-had, this
    // visit's own shuffle.
    const order = this.#talks.filter((t) => this.#fresh(t)).sort((a, b) =>
      (this.#memory.played.get(a.id) ?? -1) - (this.#memory.played.get(b.id) ?? -1)
      || (this.#rank.get(a.id) ?? 0) - (this.#rank.get(b.id) ?? 0))
    for (const talk of order) {
      const who = [...new Set(talk.lines.map((s) => s.who))]
      const them = who.map((id) => this.#members.get(id))
      if (them.some((m) => !m || m.away || !m.openTo)) continue
      // Not over the top of something one of them is still saying.
      if (who.some((id) => (this.#saying.get(id) ?? -Infinity) > this.#clock)) continue
      const a = them[0]!
      const b = them[1]
      if (b) {
        if (Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y) > NEAR) continue
        if (this.#clock - (this.#pairs.get(pairKey(a.id, b.id)) ?? -Infinity) < PAIR_GAP * this.#slow) continue
      }
      // Standing to talk (11-22): about one and a half body widths apart,
      // side by side along the boards. Further than that and the second one
      // walks over first; nearer, it steps back. Across the room is not a
      // conversation, and shoulder to shoulder is one creature with two
      // voices — so if it cannot come over, they do not talk now.
      let wait = 0
      if (b && this.#talkGap > 0 && b.stepNear && this.#spotFor) {
        const gap = this.#talkGap
        const dx = Math.abs(a.at.x - b.at.x)
        const dy = Math.abs(a.at.y - b.at.y)
        const comfy = dx >= gap * 0.8 && dx <= gap * 1.6 && dy <= gap * 0.5
        if (!comfy) {
          const side = b.at.x >= a.at.x ? 1 : -1
          const spot = this.#spotFor(a.at.x + side * gap, a.at.y, [a.id, b.id])
            ?? this.#spotFor(a.at.x - side * gap, a.at.y, [a.id, b.id])
          const fits = spot && Math.abs(Math.abs(spot.x - a.at.x) - gap) < gap * 0.45 && Math.abs(spot.y - a.at.y) <= gap * 0.5
          const eta = fits ? b.stepNear(spot) : -1
          if (eta < 0) continue
          wait = eta
        }
      }
      // Turn to each other for the length of it; whoever else is in it
      // looks over at the one who started it.
      const ms = this.#length(talk) + wait
      if (b) {
        if (wait === 0) {
          if (!a.glanceAt(b.at, ms)) continue
          b.glanceAt(a.at, ms)
        }
        this.#pairs.set(pairKey(a.id, b.id), this.#clock)
      }
      for (const m of them.slice(2)) m!.glanceAt(a.at, ms)
      this.#running = { talk, who, i: 0, due: this.#clock + wait, waiting: null, face: b && wait > 0 ? [a, b] : null }
      this.#memory.played.set(talk.id, this.#memory.turn++)
      this.#log.push(talk.id)
      this.#advance()
      return true
    }
    return false
  }

  #advance(): void {
    const r = this.#running
    while (r && this.#running === r && this.#clock >= r.due) {
      if (r.i >= r.talk.lines.length) {
        this.#end()
        return
      }
      // The one who walked over has arrived: now they turn to each other.
      if (r.i === 0 && r.face) {
        const [a, b] = r.face
        const ms = this.#length(r.talk)
        a.glanceAt(b.at, ms)
        b.glanceAt(a.at, ms)
        r.face = null
      }
      const line = r.talk.lines[r.i]!
      const m = this.#members.get(line.who)
      if (!m || m.away) {
        // Somebody left mid-conversation. Without the one who started it
        // there is no conversation; without anybody else, skip their line.
        if (r.i === 0) {
          this.#end()
          return
        }
        r.i++
        continue
      }
      const text = this.#say(line)
      const ms = bubbleMs(text, this.#lang)
      if (!m.speak(text, ms)) {
        // The screen is full (the visitor's answer from somebody else, or a
        // line that had just gone up). Wait for room, a moment at a time.
        r.waiting ??= this.#clock
        if (this.#clock - r.waiting > WAIT_FOR_ROOM) {
          this.#end()
          return
        }
        r.due = this.#clock + 250
        return
      }
      r.waiting = null
      r.i++
      r.due = this.#clock + this.#after(ms, r.i >= r.talk.lines.length)
    }
  }

  /** How long after a line goes up the next one comes. */
  #after(ms: number, last: boolean): number {
    if (last) return ms
    return this.#overlap ? Math.max(1100, ms * OVERLAP) : ms + 220
  }

  /** About how long a conversation lasts, for how long its speakers look at each other. */
  #length(talk: CrewTalk): number {
    let total = 0
    talk.lines.forEach((s, i) => {
      total += this.#after(bubbleMs(this.#say(s), this.#lang), i === talk.lines.length - 1)
    })
    return total + 400
  }

  #end(): void {
    this.#running = null
    const [min, max] = GAP
    this.#next = this.#clock + (min + this.#random() * (max - min)) * this.#slow
  }
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}
