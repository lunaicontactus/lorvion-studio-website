/**
 * The crew's lines and the dialogue director (EUNGARAGE 2.0, crew lines).
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { loadLines } from '@/data/lineBook'
import { CHARACTERS, CHARACTER_IDS } from '@/data/characters'
import { CREW_LINES, LINE_KINDS, type Line, type LineKind } from '@/data/crewLines'
import { CREW_TALKS } from '@/data/crewTalks'
import { CREW_PROFILES } from '@/data/crewProfiles'
import { MOOD_KIND, chatterLines } from '@/data/chatter'
import { BUBBLE_MAX, BUBBLE_MIN, DialogueDirector, LineDeck, TALK_WINDOW, bubbleMs, freshMemory, lineWindow, type DialogueMember } from '@/systems/dialogue'
import { Crowd } from '@/systems/crowd'
import { seededRandom } from '@/scenes/npc'
import type { ChatterMood } from '@/types/character'

// The room loads its lines after it opens (src/data/lineBook.ts); so does the test.
beforeAll(async () => { await loadLines() })

const MIN: Readonly<Record<LineKind, number>> = {
  general: 30, work: 15, rest: 10, greet: 5, talk: 5, pet: 5, lift: 5, putDown: 5, heart: 5,
}

/** What two lines are once spacing, punctuation, case and decoration are gone. */
const norm = (s: string): string => s.toLowerCase().replace(/[\s.,!?~…♪♡'"“”‘’()\-—:;*]/g, '')

function distance(a: string, b: string): number {
  const x = [...a]
  const y = [...b]
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j)
  for (let i = 1; i <= x.length; i++) {
    const cur = [i]
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (x[i - 1] === y[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[y.length]!
}

const everyLine = (): { where: string; line: Line }[] => [
  ...Object.entries(CREW_LINES).flatMap(([id, book]) =>
    LINE_KINDS.flatMap((k) => book[k].map((line, i) => ({ where: `${id}.${k}[${i}]`, line })))),
  ...CREW_TALKS.flatMap((t) => t.lines.map((line, i) => ({ where: `talk ${t.id}[${i}]`, line }))),
]

describe('the crew line book', () => {
  it('has every one of the crew, and nobody else', () => {
    expect(Object.keys(CREW_LINES).sort()).toEqual([...CHARACTER_IDS].sort())
  })

  it.each(CHARACTER_IDS)('%s has enough of every kind', (id) => {
    for (const k of LINE_KINDS) {
      expect(CREW_LINES[id]![k].length, `${id}.${k}`).toBeGreaterThanOrEqual(MIN[k])
    }
  })

  it('has every line in Korean and in English, short enough for a bubble', () => {
    for (const { where, line } of everyLine()) {
      expect(line.ko.trim(), where).toBe(line.ko)
      expect(line.en.trim(), where).toBe(line.en)
      expect(line.ko.length, where).toBeGreaterThan(0)
      expect(line.en.length, where).toBeGreaterThan(0)
      // The room's own e2e check holds bubbles under 20 characters.
      expect(line.ko.length, `${where} ${line.ko}`).toBeLessThan(20)
      expect(line.en.length, `${where} ${line.en}`).toBeLessThanOrEqual(36)
      // English is English: no Hangul left in it.
      expect(/[가-힣]/.test(line.en), `${where} ${line.en}`).toBe(false)
    }
  })

  it('never says the same thing twice, in either language', () => {
    for (const side of ['ko', 'en'] as const) {
      const seen = new Map<string, string>()
      for (const { where, line } of everyLine()) {
        const n = norm(line[side])
        expect(seen.get(n), `${where} "${line[side]}" repeats ${seen.get(n)}`).toBeUndefined()
        seen.set(n, where)
      }
    }
  })

  it('has no near-copies made by swapping a letter', () => {
    // Within one character, where padding would be: two lines that differ by
    // a single character are one line. Very short ones (a meow, a hum) are
    // exempt; they are checked for exact repeats above.
    for (const id of CHARACTER_IDS) {
      const own = [
        ...LINE_KINDS.flatMap((k) => CREW_LINES[id]![k].map((l) => l.ko)),
        ...CREW_TALKS.flatMap((t) => t.lines.filter((s) => s.who === id).map((s) => s.ko)),
      ].map(norm)
      for (let i = 0; i < own.length; i++) {
        for (let j = i + 1; j < own.length; j++) {
          const a = own[i]!
          const b = own[j]!
          if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) continue
          expect(distance(a, b), `${id}: "${a}" ~ "${b}"`).toBeGreaterThan(1)
        }
      }
    }
  })

  it('keeps REVEN a cat: sounds and things a cat does, never words', () => {
    const lines = [
      ...LINE_KINDS.flatMap((k) => CREW_LINES['reven']![k]),
      ...CREW_TALKS.flatMap((t) => t.lines.filter((s) => s.who === 'reven')),
    ]
    expect(lines.length).toBeGreaterThan(90)
    for (const l of lines) {
      // Outside the brackets (what it does), only cat sounds.
      const ko = l.ko.replace(/\([^)]*\)/g, '')
      expect(ko, l.ko).toMatch(/^[냐냥먀골옹앙아암~♡…!?.,\s]*$/)
      const en = l.en.replace(/\([^)]*\)/g, '').toLowerCase()
      for (const word of en.split(/[\s~♡…!?.,;:]+/).filter(Boolean)) {
        expect(word, l.en).toMatch(/^(m[eyr][a-z-]*|nyan|purr+|ek(-ek)*)$/)
      }
    }
  })

  it('maps every mood the room has onto a kind of line', () => {
    const moods: ChatterMood[] = ['idle', 'work', 'sit', 'greet', 'touched', 'petted', 'lifted', 'putDown', 'heart']
    for (const m of moods) expect(LINE_KINDS).toContain(MOOD_KIND[m])
    for (const id of CHARACTER_IDS) for (const m of moods) expect(chatterLines(id, m).length, `${id} ${m}`).toBeGreaterThan(0)
  })
})

describe('the crew conversations', () => {
  it('has at least thirty, each two to four lines between two or more of them', () => {
    expect(CREW_TALKS.length).toBeGreaterThanOrEqual(30)
    expect(new Set(CREW_TALKS.map((t) => t.id)).size).toBe(CREW_TALKS.length)
    for (const t of CREW_TALKS) {
      expect(t.lines.length, t.id).toBeGreaterThanOrEqual(2)
      expect(t.lines.length, t.id).toBeLessThanOrEqual(4)
      expect(new Set(t.lines.map((s) => s.who)).size, t.id).toBeGreaterThanOrEqual(2)
      // The first two are who has to be standing together for it.
      expect(t.lines[1]!.who, t.id).not.toBe(t.lines[0]!.who)
    }
  })

  it('only has speakers who exist', () => {
    const ids = new Set(CHARACTERS.map((c) => c.id))
    for (const t of CREW_TALKS) for (const s of t.lines) expect(ids.has(s.who), `${t.id}: ${s.who}`).toBe(true)
  })

  it('gives every one of the crew a part in several', () => {
    for (const id of CHARACTER_IDS) {
      expect(CREW_TALKS.filter((t) => t.lines.some((s) => s.who === id)).length, id).toBeGreaterThanOrEqual(6)
    }
  })
})

describe('crew profiles in English', () => {
  it('has an English pair for every Korean field', () => {
    for (const p of CREW_PROFILES) {
      expect(p.personalityEn.length, p.id).toBeGreaterThan(10)
      expect(p.spotEn.length, p.id).toBeGreaterThan(0)
      expect(p.likesEn.length, p.id).toBe(p.likes.length)
      expect(p.habitsEn.length, p.id).toBe(p.habits.length)
      expect(p.linesEn.length, p.id).toBe(p.lines.length)
      for (const r of p.related) expect(r.labelEn.length, p.id).toBeGreaterThan(0)
      for (const s of [p.personalityEn, p.spotEn, ...p.likesEn, ...p.habitsEn, ...p.linesEn]) {
        expect(/[가-힣]/.test(s), `${p.id}: ${s}`).toBe(false)
      }
    }
  })
})

describe('LineDeck', () => {
  it('never brings a line back within its window', () => {
    const random = seededRandom(11)
    for (const n of [2, 5, 6, 11, 16, 32]) {
      const deck = new LineDeck(n)
      expect(deck.window).toBe(Math.min(lineWindow(n), n - 1))
      const last = new Map<number, number>()
      for (let t = 0; t < n * 40; t++) {
        const i = deck.draw(random)
        expect(i).toBeGreaterThanOrEqual(0)
        expect(i).toBeLessThan(n)
        const before = last.get(i)
        if (before !== undefined) expect(t - before, `n=${n}`).toBeGreaterThan(deck.window)
        last.set(i, t)
      }
    }
  })

  it('keeps a long window for the big pools', () => {
    expect(lineWindow(32)).toBeGreaterThanOrEqual(20)
    expect(lineWindow(16)).toBeGreaterThanOrEqual(10)
    expect(lineWindow(6)).toBeGreaterThanOrEqual(3)
  })

  it('takes exactly one random number per draw, like the plain pick it replaced', () => {
    let calls = 0
    const deck = new LineDeck(10)
    for (let t = 0; t < 50; t++) deck.draw(() => (calls++, 0.5))
    expect(calls).toBe(50)
  })
})

describe('bubbleMs', () => {
  it('gives longer lines longer, within bounds, in both languages', () => {
    const long = { ko: '일단 자료부터 찾아보자!', en: "Let's dig up the data first, okay?" }
    for (const lang of ['ko', 'en'] as const) {
      expect(bubbleMs('냐', lang)).toBe(BUBBLE_MIN)
      expect(bubbleMs('x'.repeat(200), lang)).toBe(BUBBLE_MAX)
      expect(bubbleMs(long[lang], lang)).toBeGreaterThan(bubbleMs('Mew.', lang))
    }
    // Long enough to read a full Korean bubble.
    expect(bubbleMs('이거 게임으로 만들면 재밌겠다!', 'ko')).toBeGreaterThanOrEqual(3500)
  })
})

// ── The director, with stand-ins for the crew ────────────────────────────────

interface Shown { who: string; text: string; from: number; to: number }

function room(opts: {
  ids?: readonly string[]
  spread?: number
  cap?: number
  overlap?: boolean
  busy?: () => boolean
  seed?: number
} = {}) {
  const ids = opts.ids ?? CHARACTER_IDS
  const shown: Shown[] = []
  const glances: string[] = []
  let now = 0
  const crowd = new Crowd({ narrow: (opts.cap ?? 2) === 1 })
  const timers: { at: number; fn: () => void }[] = []
  const members = ids.map((id, i): DialogueMember & { away: boolean; openTo: boolean } => ({
    id,
    at: { x: 200 + i * (opts.spread ?? 120), y: 1000 },
    away: false,
    openTo: true,
    glanceAt: () => {
      glances.push(id)
      return true
    },
    speak(text: string, ms: number): boolean {
      if (!crowd.mayShow(id)) return false
      // Same speaker again: the old bubble is replaced.
      const mine = shown.find((s) => s.who === id && s.to > now)
      if (mine) mine.to = now
      crowd.startSpeaking(id)
      shown.push({ who: id, text, from: now, to: now + ms })
      timers.push({ at: now + ms, fn: () => { if (!shown.some((s) => s.who === id && s.to > now)) crowd.stopSpeaking(id) } })
      return true
    },
  }))
  const director = new DialogueDirector({
    random: seededRandom(opts.seed ?? 3),
    lang: 'ko',
    overlap: opts.overlap ?? true,
    busy: opts.busy ?? (() => false),
    memory: freshMemory(),
  })
  for (const m of members) director.join(m)
  const run = (ms: number, dt = 50): void => {
    for (let t = 0; t < ms; t += dt) {
      now += dt
      for (const tm of timers.filter((x) => x.at <= now)) {
        timers.splice(timers.indexOf(tm), 1)
        tm.fn()
      }
      crowd.step(dt)
      director.step(dt)
    }
  }
  const mostAtOnce = (): number => {
    let most = 0
    for (const s of shown) most = Math.max(most, shown.filter((o) => o.from <= s.from && o.to > s.from).length)
    return most
  }
  return { director, members, shown, glances, run, mostAtOnce, get now() { return now } }
}

describe('DialogueDirector', () => {
  it('starts conversations among the crew, in order, with each line in its speaker\'s bubble', () => {
    const r = room()
    r.run(30 * 60_000)
    expect(r.director.history.length).toBeGreaterThanOrEqual(15)
    // Every line shown belongs to a conversation, said by the one it is written for.
    const byText = new Map(CREW_TALKS.flatMap((t) => t.lines.map((s) => [s.ko, s.who] as const)))
    for (const s of r.shown) expect(byText.get(s.text), s.text).toBe(s.who)
  })

  it('never has a conversation again within its window', () => {
    const r = room()
    r.run(3 * 60 * 60_000)
    const h = r.director.history
    expect(h.length).toBeGreaterThan(CREW_TALKS.length)
    const window = Math.min(TALK_WINDOW, CREW_TALKS.length - 1)
    for (let i = 0; i < h.length; i++) {
      for (let j = i + 1; j <= Math.min(h.length - 1, i + window); j++) {
        expect(h[j], `${h[i]} at ${i} again at ${j}`).not.toBe(h[i])
      }
    }
  })

  it('keeps to two bubbles on a desk and one on a phone', () => {
    const desk = room({ cap: 2, overlap: true })
    desk.run(40 * 60_000)
    expect(desk.shown.length).toBeGreaterThan(40)
    expect(desk.mostAtOnce()).toBeLessThanOrEqual(2)
    const phone = room({ cap: 1, overlap: false })
    phone.run(40 * 60_000)
    expect(phone.shown.length).toBeGreaterThan(40)
    expect(phone.mostAtOnce()).toBe(1)
  })

  it('shows every line of a conversation it starts, when nothing interrupts', () => {
    const r = room()
    r.run(10 * 60_000)
    const first = CREW_TALKS.find((t) => t.id === r.director.history[0])!
    const said = r.shown.slice(0, first.lines.length).map((s) => s.text)
    expect(said).toEqual(first.lines.map((s) => s.ko))
  })

  it('waits for the visitor to settle in before the first one', () => {
    const r = room()
    r.run(20_000)
    expect(r.director.history).toEqual([])
  })

  it('needs the first two near each other', () => {
    const r = room({ spread: 2000 })
    r.run(20 * 60_000)
    expect(r.director.history).toEqual([])
  })

  it('needs everybody in it to be in the room and free', () => {
    const r = room({ ids: ['momo', 'nunu'] })
    r.run(60 * 60_000)
    for (const id of r.director.history) {
      const who = new Set(CREW_TALKS.find((t) => t.id === id)!.lines.map((s) => s.who))
      expect([...who].every((w) => w === 'momo' || w === 'nunu'), id).toBe(true)
    }
    const busyRoom = room()
    for (const m of busyRoom.members) m.openTo = false
    busyRoom.run(20 * 60_000)
    expect(busyRoom.director.history).toEqual([])
  })

  it('stands aside while a scene is going on, and while the room is paused', () => {
    const busy = room({ busy: () => true })
    busy.run(20 * 60_000)
    expect(busy.director.history).toEqual([])
    const paused = room()
    paused.director.setPaused(true)
    paused.run(20 * 60_000)
    expect(paused.director.history).toEqual([])
  })

  it('keeps the room quiet during one, and lets the visitor end it', () => {
    const r = room()
    for (let t = 0; t < 10 * 60_000 && !r.director.running; t += 50) r.run(50)
    const running = r.director.running
    expect(running).not.toBeNull()
    expect(r.director.quiet).toBe(true)
    expect(r.director.holds(running!.who[0]!)).toBe(true)
    const shownBefore = r.shown.length
    r.director.interrupt(running!.who[0]!)
    expect(r.director.running).toBeNull()
    expect(r.director.quiet).toBe(false)
    r.run(5000)
    expect(r.shown.length).toBe(shownBefore)
  })

  it('does not start one over the top of a line somebody in it is still saying', () => {
    const r = room({ ids: ['momo', 'nunu'] })
    r.run(23_000)
    // NUNU has just said something of its own, as the room is due a conversation.
    const said = r.director.line('nunu', 'idle')!
    const until = r.now + bubbleMs(said, 'ko')
    for (let t = 0; t < 20_000 && !r.director.running; t += 50) r.run(50)
    expect(r.director.running).not.toBeNull()
    expect(r.now).toBeGreaterThanOrEqual(until)
  })

  it('ends one when somebody in it leaves the room', () => {
    const r = room()
    for (let t = 0; t < 10 * 60_000 && !r.director.running; t += 50) r.run(50)
    r.director.leave(r.director.running!.who[1]!)
    expect(r.director.running).toBeNull()
  })

  it('remembers what has been said across visits to the garage', () => {
    const memory = freshMemory()
    const one = new DialogueDirector({ random: seededRandom(5), lang: 'ko', memory })
    const two = new DialogueDirector({ random: seededRandom(5), lang: 'ko', memory })
    const pool = chatterLines('momo', 'idle').length
    const said = new Set<string>()
    const random = seededRandom(9)
    for (let i = 0; i < Math.floor(lineWindow(pool) / 2); i++) said.add(one.line('momo', 'idle', random)!)
    for (let i = 0; i < Math.ceil(lineWindow(pool) / 2); i++) said.add(two.line('momo', 'idle', random)!)
    expect(said.size).toBe(lineWindow(pool))
  })

  it('never repeats a line of one kind within the window, for anyone', () => {
    const d = new DialogueDirector({ random: seededRandom(1), lang: 'ko', memory: freshMemory() })
    const moods: ChatterMood[] = ['idle', 'work', 'sit', 'greet', 'touched', 'petted', 'lifted', 'putDown', 'heart']
    for (const id of CHARACTER_IDS) {
      for (const mood of moods) {
        const n = chatterLines(id, mood).length
        const w = lineWindow(n)
        const said: string[] = []
        for (let t = 0; t < n * 6; t++) said.push(d.line(id, mood)!)
        for (let i = 0; i < said.length; i++) {
          for (let j = i + 1; j <= Math.min(said.length - 1, i + w); j++) {
            expect(said[j], `${id} ${mood}`).not.toBe(said[i])
          }
        }
      }
    }
  })

  it('speaks the visitor\'s language', () => {
    const en = new DialogueDirector({ random: seededRandom(2), lang: 'en', memory: freshMemory() })
    const enLines = new Set(chatterLines('nunu', 'work').map((l) => l.en))
    for (let i = 0; i < 20; i++) expect(enLines.has(en.line('nunu', 'work')!)).toBe(true)
  })
})

describe('Crowd.mayShow', () => {
  it('holds the cap but not the pacing', () => {
    const crowd = new Crowd({ narrow: false })
    crowd.startSpeaking('momo')
    // Pacing says no to anybody for a few seconds after a bubble…
    expect(crowd.maySpeak('nunu')).toBe(false)
    // …but there is room on screen for a second one.
    expect(crowd.mayShow('nunu')).toBe(true)
    crowd.startSpeaking('nunu')
    expect(crowd.mayShow('ruki')).toBe(false)
    // Somebody already speaking can always change what they are saying.
    expect(crowd.mayShow('momo')).toBe(true)
  })
})

describe('11-22: a conversation is had at talking distance, face to face', () => {
  // Two of them only, and only the conversations between those two, so the
  // distance being tested is the distance between the speakers.
  const pair = (() => {
    const two = CREW_TALKS.map((t) => [...new Set(t.lines.map((l) => l.who))]).filter((w) => w.length === 2)
    return two[0]!
  })()
  const setup = (gap: number, apart: number) => {
    const log: string[] = []
    const ids = pair
    const members = ids.map((id, i) => {
      const m = {
        id,
        at: { x: 400 + i * apart, y: 1000 },
        away: false,
        openTo: true,
        glanceAt: (p: { x: number; y: number }) => { log.push(`${id} looks at ${Math.round(p.x)}`); return true },
        speak: (text: string) => { log.push(`${id} says ${text.slice(0, 6)}`); return true },
        stepNear: (to: { x: number; y: number }) => { log.push(`${id} walks to ${Math.round(to.x)}`); m.at = { x: to.x, y: to.y }; return 1200 },
      }
      return m
    })
    const d = new DialogueDirector({
      random: seededRandom(4), lang: 'ko', memory: freshMemory(), talkGap: gap,
      spotFor: (x, y) => ({ x, y }),
    })
    d.setTalks(CREW_TALKS.filter((t) => t.lines.every((l) => ids.includes(l.who))))
    for (const m of members) d.join(m)
    return { d, log, members }
  }
  const runFor = (d: DialogueDirector, ms: number) => { for (let t = 0; t < ms; t += 50) d.step(50) }

  it('too far apart: the second walks over to one gap beside the first, then both turn to each other, then they talk', () => {
    const { d, log } = setup(190, 600)
    runFor(d, 200_000)
    const walk = log.findIndex((l) => l.includes(' walks to '))
    expect(walk).toBeGreaterThanOrEqual(0)
    const firstSay = log.findIndex((l, i) => i > walk && l.includes(' says '))
    const looks = log.slice(walk, firstSay).filter((l) => l.includes(' looks at '))
    expect(looks.length).toBeGreaterThanOrEqual(2)
  })

  it('already at a good distance: nobody walks, they just turn and talk', () => {
    const { d, log } = setup(190, 200)
    runFor(d, 200_000)
    expect(log.some((l) => l.includes(' says '))).toBe(true)
    expect(log.some((l) => l.includes(' walks to '))).toBe(false)
  })

  it('shoulder to shoulder: the second steps back out to talking distance', () => {
    const { d, log, members } = setup(190, 60)
    runFor(d, 200_000)
    const w = log.find((l) => l.includes(' walks to '))
    expect(w).toBeTruthy()
    const [who] = w!.split(' ')
    const other = members.find((m) => m.id !== who && log.some((l) => l.startsWith(`${m.id} says`)))
    expect(other).toBeTruthy()
  })
})
