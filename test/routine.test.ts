import { describe, expect, it } from 'vitest'
import { navFor, type FloorObstacle, type NavGraph } from '@/data/navigation'
import { worldFor } from '@/data/world'
import { CHARACTERS } from '@/data/characters'
import { allRoutines, routinesFor, type Routine } from '@/data/routines'
import { asideDestination, canStandAt, chooseRoutine, detour, feasible, insideObstacle, resolveStep, tendencyFor, type PlanContext } from '@/systems/routine'
import { seededRandom } from '@/scenes/npc'
import { Crowd } from '@/systems/crowd'
import { Stage } from '@/systems/stage'
import { CrewInteractions, type InteractionMember } from '@/systems/interactions'
import { DAY_PHASES } from '@/systems/clock'
import type { NpcHandle } from '@/scenes/npc'

/**
 * SITE UPGRADE PHASE E: the crew at work. What goes wrong with a living room
 * is a job that cannot be done here, a chain that never ends where it began,
 * a walk through the radio, five of them on the move at once, and a room that
 * plays differently every time a test watches it.
 */
const wide = navFor(false)
const tall = navFor(true)
const CREW = CHARACTERS.map((c) => c.id)

const ctx = (over: Partial<PlanContext> = {}): PlanContext => ({
  free: () => true, avoid: null, origin: null, crewAt: () => ({ x: 2000, y: 1000 }), ...over,
})

describe('1 · the action scheduler', () => {
  it('every one of the crew has jobs, and every job names places that exist', () => {
    const places = new Set([...wide.points, ...wide.sits, ...tall.points, ...tall.sits].map((p) => p.id))
    for (const id of CREW) {
      const list = routinesFor(id)
      expect(list.length, `${id} has nothing to do`).toBeGreaterThanOrEqual(2)
      for (const r of list) {
        for (const s of r.steps) {
          const ids = 'go' in s ? s.go : 'sit' in s ? s.sit : []
          for (const p of ids) expect(places.has(p), `${id}/${r.id} names '${p}', which is nowhere`).toBe(true)
        }
        expect(feasible(wide, r), `${id}/${r.id} cannot be done in the room it was written for`).toBe(true)
      }
    }
  })

  it('a job is a chain with a reason: two places at least, and it never just shows an animation', () => {
    for (const [id, list] of Object.entries(allRoutines())) {
      for (const r of list) {
        const places = r.steps.filter((s) => 'go' in s || 'sit' in s || 'back' in s).length
        expect(places, `${id}/${r.id} goes nowhere`).toBeGreaterThanOrEqual(2)
        // No gesture for its own sake: a wave is for somebody, never a step.
        expect(JSON.stringify(r.steps), `${id}/${r.id}`).not.toMatch(/wave|sleep|carry|drink|eat|clean/)
        expect(r.reads.trim(), `${id}/${r.id} has no description`).not.toBe('')
      }
    }
  })

  it('each of them works where the canon puts them (EUNGARAGE 2.0 crew sheets)', () => {
    const where = (id: string): string => JSON.stringify(routinesFor(id).map((r) => r.steps))
    // MOMO plans in the middle of the room, NUNU codes at the PC, RUKI looks
    // things up at the shelf, POKO writes at the story bench, YOMI is by the
    // radio, REVEN naps on the cushions.
    expect(where('momo')).toMatch(/mid-floor/)
    expect(where('nunu')).toMatch(/pc-front/)
    expect(where('ruki')).toMatch(/shelf-front/)
    expect(where('poko')).toMatch(/workbench-a/)
    expect(where('yomi')).toMatch(/radio-side/)
    expect(where('reven')).toMatch(/big-cushion/)
    // And they do not share one table of jobs.
    const shapes = CREW.map((id) => routinesFor(id).map((r) => r.id).join(','))
    expect(new Set(shapes).size).toBe(CREW.length)
  })

  it('never picks the same job twice running when there is another, nor one the room cannot hold', () => {
    const rng = seededRandom(7)
    for (const id of CREW) {
      let last: string | null = null
      for (let i = 0; i < 40; i++) {
        const r: Routine = chooseRoutine(wide, routinesFor(id), last, rng)!
        expect(r.id, `${id} did ${r.id} twice in a row`).not.toBe(last)
        last = r.id
      }
    }
    // The phone room has no fridge or television: those jobs are not offered.
    for (const id of CREW) {
      for (let i = 0; i < 20; i++) {
        const r = chooseRoutine(tall, routinesFor(id), null, rng)
        if (r) expect(feasible(tall, r), `${id}/${r.id} offered on the phone`).toBe(true)
      }
    }
  })

  it('a step whose place is taken is passed over, and the last step goes back where the job began', () => {
    const taken = ctx({ free: (p) => p !== 'workbench-b' })
    const step = { go: ['workbench-b', 'workbench-a'] } as const
    expect(resolveStep(wide, step, taken, Math.random)).toMatchObject({ kind: 'go', point: { id: 'workbench-a' } })
    expect(resolveStep(wide, { go: ['workbench-b'] }, taken, Math.random)).toBeNull()
    // Nobody walks to the thing the visitor has open.
    expect(resolveStep(wide, { go: ['fridge-front'] }, ctx({ avoid: 'fridge' }), Math.random)).toBeNull()
    expect(resolveStep(wide, { back: true }, ctx({ origin: { kind: 'point', id: 'pc-front' } }), Math.random))
      .toMatchObject({ kind: 'go', point: { id: 'pc-front' } })
    expect(resolveStep(wide, { back: true }, ctx({ origin: { kind: 'sit', id: 'big-cushion' } }), Math.random))
      .toMatchObject({ kind: 'sit', seat: { id: 'big-cushion' } })
    expect(resolveStep(wide, { back: true }, ctx(), Math.random)).toBeNull()
    // Looking at a thing on the wall is looking up at it, from where it is.
    const face = resolveStep(wide, { face: 'workbench' }, ctx(), Math.random)
    expect(face?.kind).toBe('face')
    if (face?.kind === 'face') expect(face.at.y).toBeLessThan(wide.floor.top)
  })

  it('jobs end where they began, or at the character\'s own place', () => {
    const own: Record<string, RegExp> = {
      momo: /mid-floor/, nunu: /pc-front/, ruki: /shelf-front/, poko: /workbench/,
      yomi: /radio-side/, reven: /cushion|rug|floor/,
    }
    for (const id of CREW) {
      for (const r of routinesFor(id)) {
        const last = r.steps[r.steps.length - 1]!
        const ok = 'back' in last || ('go' in last && own[id]!.test(last.go.join())) || ('sit' in last && own[id]!.test(last.sit.join()))
        expect(ok, `${id}/${r.id} ends somewhere that is not home`).toBe(true)
      }
    }
  })
})

describe('2 · the same seed plays the same room', () => {
  it('choosing jobs from one seed gives one sequence', () => {
    const play = (seed: number): string[] => {
      const rng = seededRandom(seed)
      const out: string[] = []
      for (const id of CREW) {
        let last: string | null = null
        for (let i = 0; i < 8; i++) {
          const r: Routine = chooseRoutine(wide, routinesFor(id), last, rng)!
          out.push(`${id}:${r.id}`)
          last = r.id
        }
      }
      return out
    }
    expect(play(7)).toEqual(play(7))
    expect(play(7)).not.toEqual(play(8))
  })
})

describe('3 · zones and paths', () => {
  it('yielding behind the radio never steps into it, even when there is no usable passing lane', () => {
    const graph = navFor(false)
    const at = { x: 1374, y: 1026 }
    expect(canStandAt(graph, at.x, at.y)).toBe(true)
    // A walker behind NUNU makes it want to step forward; that lane is inside
    // the radio (CI run 51679077502). The rear lane is too close to the walker.
    expect(asideDestination(graph, at, 960, 96, () => true)).toBeUndefined()
    const rear = asideDestination(graph, at, 1060, 96, () => true)!
    expect(rear).toEqual({ x: 1374, y: 966 })
    expect(canStandAt(graph, rear.x, rear.y)).toBe(true)
    expect(canStandAt(graph, 1374, 1036)).toBe(false)
  })

  it('courtesy steps respect the portrait radio, furniture fronts, and nearby crew', () => {
    const portrait = navFor(true)
    expect(asideDestination(portrait, { x: 440, y: 1614 }, 1586, 90, () => true)).toBeUndefined()
    const landscape = navFor(false)
    expect(asideDestination(landscape, { x: 862, y: 1002 }, 1069, 96, () => true)).toBeUndefined()
    const at = { x: 1860, y: 1020 }
    expect(asideDestination(landscape, at, 1008, 60, () => false)).toBeUndefined()
    const free = asideDestination(landscape, at, 1008, 60, () => true)!
    expect(free).toEqual({ x: 1860, y: 1069 })
  })

  /** Walk feet from a to b the way the room does: toward the next corner, a little at a time. */
  function walk(graph: NavGraph, a: { x: number; y: number }, b: { x: number; y: number }): { x: number; y: number }[] {
    const path = [{ ...a }]
    let p = { ...a }
    for (let i = 0; i < 4000; i++) {
      if (Math.hypot(b.x - p.x, b.y - p.y) <= 4) break
      const aim = detour(graph.obstacles, p, b)
      const d = Math.hypot(aim.x - p.x, aim.y - p.y) || 1
      const step = Math.min(1, 2.5 / d)
      p = { x: p.x + (aim.x - p.x) * step, y: p.y + (aim.y - p.y) * step }
      path.push(p)
    }
    return path
  }

  for (const portrait of [false, true]) {
    const graph = navFor(portrait)
    const layout = worldFor(portrait)
    const where = portrait ? 'phone' : 'desk'

    it(`${where}: the boxes on the walkway are the radio and the parcel where they are drawn`, () => {
      for (const o of graph.obstacles) {
        const r = layout.objects.find((q) => q.id === o.id)!.rect
        expect(o.x0, o.id).toBeLessThanOrEqual(r.x)
        expect(o.x1, o.id).toBeGreaterThanOrEqual(r.x + r.w)
        // Behind it means the box hides less than half a standing figure.
        expect((o.behind - r.y) / graph.height, o.id).toBeLessThan(0.45)
        expect(o.behind, o.id).toBeGreaterThan(graph.floor.top)
      }
      // Every art thing standing on this walkway is one of them.
      for (const thing of layout.objects.filter((q) => q.art)) {
        const onWalkway = thing.rect.y + thing.rect.h > graph.floor.top && thing.rect.y < graph.floor.bottom
        if (onWalkway) expect(graph.obstacles.map((o) => o.id), `${thing.id} stands on the walkway`).toContain(thing.id)
      }
    })

    it(`${where}: nobody stands in a box, and every walk between two places goes behind it`, () => {
      const places = [...graph.points, ...graph.sits]
      for (const p of places) expect(insideObstacle(graph.obstacles, p.x, p.y), `${p.id} is inside a box`).toBeNull()
      for (const a of places) {
        for (const b of places) {
          if (a === b) continue
          for (const f of walk(graph, a, b)) {
            const box: FloorObstacle | null = insideObstacle(graph.obstacles, f.x, f.y)
            expect(box, `${a.id} → ${b.id} goes through the ${box?.id} at (${Math.round(f.x)}, ${Math.round(f.y)})`).toBeNull()
            expect(f.y, `${a.id} → ${b.id} leaves the boards`).toBeGreaterThanOrEqual(graph.floor.top - 0.5)
          }
        }
      }
    })
  }
})

describe('4 · no more than two on the move', () => {
  it('a second walker usually waits a beat; a third never goes', () => {
    const crowd = new Crowd({ random: seededRandom(3) })
    expect(crowd.maySetOff('a')).toBe(true)
    crowd.startWalk('a')
    let went = 0
    for (let i = 0; i < 1000; i++) if (crowd.maySetOff('b')) went++
    expect(went / 1000).toBeGreaterThan(0.15)
    expect(went / 1000).toBeLessThan(0.45)
    crowd.startWalk('b')
    for (let i = 0; i < 200; i++) expect(crowd.maySetOff('c')).toBe(false)
    expect(crowd.maySetOff('a'), 'already walking is always allowed').toBe(true)
  })

  it('12-09: whoever has waited longest goes next, and nobody waits more than a few seconds for a gap', () => {
    // Six in the room, one walking: the lottery alone left the same one waiting 15–25 s.
    const crowd = new Crowd({ random: () => 0.99 }) // every lottery lost
    crowd.startWalk('a')
    expect(crowd.maySetOff('b')).toBe(false)
    crowd.step(1000)
    expect(crowd.maySetOff('c')).toBe(false)
    // b and c keep asking, as a waiting crew member does every 1–2 s.
    let went: string | null = null
    for (let t = 0; t < 8000 && !went; t += 1000) {
      crowd.step(1000)
      if (crowd.maySetOff('c')) went = 'c'
      else if (crowd.maySetOff('b')) went = 'b'
    }
    expect(went, 'b waited first').toBe('b')
    crowd.startWalk('b')
    // Two on the move: still never a third, however long c has waited.
    for (let t = 0; t < 20; t++) {
      crowd.step(1000)
      expect(crowd.maySetOff('c')).toBe(false)
    }
    crowd.endWalk('a')
    expect(crowd.maySetOff('c'), 'the long waiter takes the gap').toBe(true)
  })

  it('a wait nobody asks about any more does not hold up the room', () => {
    const crowd = new Crowd({ random: () => 0.99 })
    crowd.startWalk('a')
    expect(crowd.maySetOff('gone')).toBe(false) // then carried off, never asks again
    crowd.step(500)
    expect(crowd.maySetOff('b')).toBe(false)
    crowd.step(9000)
    crowd.endWalk('a')
    expect(crowd.maySetOff('b')).toBe(true)
  })

  it('a first trip of the visit takes the second place at once; a third still never goes', () => {
    const crowd = new Crowd({ random: () => 0.99 }) // every lottery lost
    crowd.startWalk('a')
    expect(crowd.maySetOff('b'), 'a later trip waits a beat').toBe(false)
    crowd.step(500)
    // 12-11: ahead of b's later trip, too, though b asked first.
    expect(crowd.maySetOff('c', true)).toBe(true)
    crowd.startWalk('c')
    for (let t = 0; t < 10; t++) {
      crowd.step(1000)
      expect(crowd.maySetOff('b')).toBe(false)
      expect(crowd.maySetOff('d', true), 'never a third').toBe(false)
    }
  })

  it('12-11: a first trip of the visit goes ahead of anybody’s next one, however long that has waited', () => {
    // CI, iPhone WebKit: six in the room, two on the floor, and NUNU's first trip waited in line
    // behind the others' second trips until the 40 s were up.
    const crowd = new Crowd({ random: () => 0.99 })
    crowd.startWalk('a')
    crowd.startWalk('b')
    expect(crowd.maySetOff('c')).toBe(false) // a second trip, asking first
    crowd.step(3000)
    expect(crowd.maySetOff('nunu', true)).toBe(false) // a first trip, asking later
    crowd.step(1000)
    crowd.endWalk('a')
    expect(crowd.maySetOff('c'), 'the second trip waits').toBe(false)
    expect(crowd.maySetOff('nunu', true), 'the first trip takes the gap').toBe(true)
    crowd.startWalk('nunu')
    crowd.step(1000)
    crowd.endWalk('b')
    expect(crowd.maySetOff('c'), 'and then the second trip').toBe(true)
  })

  it('12-11: carrying on a walk, or a summons, does not take the gap a first trip is waiting for', () => {
    const crowd = new Crowd({ random: () => 0.99 })
    crowd.startWalk('a')
    crowd.startWalk('b')
    expect(crowd.maySetOff('nunu', true)).toBe(false)
    crowd.endWalk('b') // b stops for a glance, and would carry on
    expect(crowd.mayWalk('b'), 'b waits for the first trip').toBe(false)
    expect(crowd.mayWalk('nunu'), 'the one in line for its first trip may').toBe(true)
    expect(crowd.maySetOff('nunu', true)).toBe(true)
    crowd.startWalk('nunu')
    crowd.endWalk('a')
    expect(crowd.mayWalk('b')).toBe(true)
  })

  it('12-11: a first trip nobody asks about any more holds up nobody', () => {
    const crowd = new Crowd({ random: () => 0.99 })
    crowd.startWalk('a')
    crowd.startWalk('b')
    expect(crowd.maySetOff('gone', true)).toBe(false) // carried off, never asks again
    crowd.endWalk('b')
    expect(crowd.mayWalk('b')).toBe(false)
    crowd.step(9000)
    expect(crowd.mayWalk('b')).toBe(true)
  })

  it('one small movement at a time while anybody walks', () => {
    const crowd = new Crowd()
    expect(crowd.mayFidget('a')).toBe(true)
    crowd.startFidget('a')
    expect(crowd.mayFidget('b')).toBe(true)
    crowd.startWalk('w')
    expect(crowd.mayFidget('b')).toBe(false)
    expect(crowd.mayFidget('a')).toBe(true)
  })

  it('nobody comes on or goes off while two are already crossing the floor', () => {
    const one = (id: string, walking: boolean, away = false): NpcHandle & { left: number; came: number } => {
      const h = {
        id, walking, away, state: walking ? 'WALK' : 'IDLE', left: 0, came: 0,
        leave() { h.left++; return true }, comeBack() { h.came++; return true },
      }
      return h as unknown as NpcHandle & { left: number; came: number }
    }
    const crew = [one('a', true), one('b', true), one('c', false), one('d', false, true)]
    const stage = new Stage(crew, { present: 3, random: seededRandom(1) })
    for (let t = 0; t < 120_000; t += 100) stage.step(100)
    expect(crew.reduce((n, c) => n + c.left + c.came, 0)).toBe(0)
  })
})

describe('5 · the visitor opens something', () => {
  const PLACES = {
    pc: { at: { x: 1578, y: 660 }, objectId: 'pc' },
    tv: { at: { x: 2832, y: 686 }, objectId: 'tv' },
    fridge: { at: { x: 2462, y: 770 }, objectId: 'fridge' },
    cabinet: { at: { x: 921, y: 830 }, objectId: 'cabinet' },
  }
  const fake = (id: string, x: number, state = 'IDLE'): InteractionMember & { looked: number } => {
    const f = {
      id, state, away: false, openTo: true, looked: 0, at: { x, y: 1012 },
      glanceAt() { f.looked++; return true }, linger() { return false }, summon() { return false },
    }
    return f
  }

  it('one of the crew nearby looks over — not the one standing at it, not somebody at a job, not anybody far', () => {
    const m = new CrewInteractions({ random: () => 0.5, places: PLACES })
    const at = fake('momo', 1578)
    const working = fake('ruki', 1400, 'WORK')
    const near = fake('nunu', 1860)
    const nearer = fake('yomi', 1760)
    const far = fake('poko', 2900)
    for (const f of [at, working, near, nearer, far]) m.join(f)
    expect(m.visitorOpened('pc')).toBe('yomi')
    expect([at, working, near, far].map((f) => f.looked)).toEqual([0, 0, 0, 0])
    expect(nearer.looked).toBe(1)
  })

  it('only for the things with a light or a sound, and nobody when nobody is near', () => {
    const m = new CrewInteractions({ random: () => 0.5, places: PLACES })
    const f = fake('yomi', 1100)
    m.join(f)
    expect(m.visitorOpened('cabinet')).toBeNull()
    expect(m.visitorOpened('tv')).toBeNull()
    expect(f.looked).toBe(0)
  })
})

describe('6 · the time of night leans, never transforms', () => {
  it('every lean is small', () => {
    for (const p of DAY_PHASES) {
      for (const v of Object.values(tendencyFor(p))) {
        expect(v, p).toBeGreaterThanOrEqual(0.8)
        expect(v, p).toBeLessThanOrEqual(1.3)
      }
    }
    expect(tendencyFor('evening').work).toBeGreaterThan(tendencyFor('day').work)
    expect(tendencyFor('lateNight').sit).toBeGreaterThan(tendencyFor('day').sit)
    expect(tendencyFor('morning').wander).toBeLessThan(tendencyFor('day').wander)
  })
})
