/**
 * The five of them, considered together.
 *
 * One dokkaebi needs no coordinator. Five do, and not for the reasons that
 * sound most technical. The problems that actually spoil a room are:
 *
 *   - two of them standing in the same square foot, reading as one animal
 *     with too many legs;
 *   - two of them at the fridge door at once, which no room does;
 *   - all five walking at the same time, which is not a workshop, it is a
 *     parade — and the single loudest way to make the room look fake;
 *   - nobody ever noticing anybody else, which is five separate screensavers
 *     sharing a background.
 *
 * So this owns four small things: who is standing where (spacing), who has
 * booked what (occupancy), how many may walk at once (budget), and how often
 * two of them are allowed to acknowledge each other (social). Everything else
 * — what to do next, how to feel about it — stays in the individual, where
 * personality lives.
 *
 * Nothing here searches or plans. Five members is small enough that the
 * honest implementation is a loop over all of them, and pretending otherwise
 * would be a spatial index nobody can debug guarding a list of five.
 */

/** What the crowd needs from one of its members. */
export interface CrowdMember {
  readonly id: string
  /** World position of the feet. */
  readonly at: { x: number; y: number }
  /** True when it is mid-errand and should not be pulled into a conversation. */
  readonly busy: boolean
  /**
   * How much room it takes up, as a fraction of the usual personal space.
   *
   * A dokkaebi sitting on the rug takes a little less than one standing:
   * standing beside somebody who is sitting is what people do. It is
   * emphatically not zero, which is what this was first — and then YOMI
   * walked straight through POKO on the rug, because something that takes up
   * no room is something you can occupy. And not much less, either: at
   * about half, whoever stopped beside the cushions stood inside the sitter.
   */
  readonly radius: number
  /** How readily it engages, 0 to 1. */
  readonly social: number
  /** On the rug, or the cushion: something a passer-by glances at. */
  readonly seated: boolean
  /**
   * On its way somewhere, and able to stop for a second without losing the
   * errand. Somebody passing is the commonest way two people in one room
   * end up saying hello, and a rule that only let them do it while both
   * stood still meant they almost never did.
   */
  readonly passing: boolean
  /** Turn to `other`, say hello, then carry on. */
  greet(other: CrowdMember): void
  /** Which way it is walking along the boards: -1, 1, or 0 when not walking. */
  readonly heading?: number
  /**
   * Somebody walking needs to get by and cannot go round: step aside, briefly, and come back
   * (12-11). False when it cannot just now — sitting, in the visitor's hands, already stepping.
   * Stepping aside keeps whatever it was doing, booked, or waiting for.
   */
  makeWay?(walker: CrowdMember): boolean
  /** Stepping aside for somebody right now. */
  readonly stepping?: boolean
}

/**
 * How close two of them may stand before one gives way, in world units,
 * measured mostly along the boards. A dokkaebi is about 110 units across the
 * shoulders at the room's scale, so this is a body width: the silhouettes
 * stay separate, which is the whole point — two of them overlapping read as
 * one creature with too many limbs, whatever their depth.
 */
const PERSONAL = 108
/** Below this they are properly overlapping and the push is at full strength. */
const PRESSING = 54
/**
 * Two walkers heading for the same stretch of floor: the one that yields
 * stands for a moment and lets the other by. Checked this far ahead.
 */
const CROSSING = 150
/**
 * How many may be walking at once.
 *
 * Two. Not a performance limit — five sprites cost nothing — but a looking
 * limit. With three or more in transit the room reads as a corridor, and the
 * eye has nowhere to rest. The rest of the crew are still doing things; they
 * are just doing them where they stand.
 */
const WALKERS = 2
/**
 * 12-11: how far apart in depth two of them must be for one to pass the other, as a share of
 * personal space. At this the one in front is plainly in front (its feet are half a body lower on
 * screen) and the push apart no longer applies: they pass, they do not walk through each other.
 */
const PASS_CLEAR = 0.6
/** How deep a lane to go round somebody standing in the way: a little more than PASS_CLEAR. */
const PASS_LANE = 0.75
/** How many may be stepping aside at once. */
const ASIDE = 2
/** How often a would-be second walker goes rather than waiting a beat. */
const SECOND_WALKER = 0.3
/**
 * 12-09: waited this long for a gap, it goes as soon as there is one. The beat above is a lottery
 * every 1–2 s, and with six in the room (eungarage.com on an iPhone, measured) the same one lost it
 * for 15–25 s while others won theirs, and stood 30–40 s without a step. Still never a third walker.
 */
const PATIENT_MS = 5000
/**
 * A wait not asked about again in this long is over (carried off, gone): forget it. Longer than a
 * hello, a look up and the next ask put together (2.6 + 2.3 s), or a hello cost the place in line.
 */
const WAIT_STALE_MS = 8000
/** Near enough to say hello: a couple of body widths, close enough to pass. */
const GREET_RADIUS = 320
/** How often the crowd looks for a meeting worth having. */
const SOCIAL_EVERY = 1500
/** Nothing between the same two for a good while after they have spoken. */
const PAIR_COOLDOWN = 90_000

/**
 * How long after standing aside before the same one does it again. Long
 * enough to clear whoever it stood aside for, short enough that a corridor
 * with two of them in it still works.
 */
const YIELD_COOLDOWN = 4200
/** And nothing at all for a while after any greeting: this is seasoning. */
const SOCIAL_GAP = 30_000
/** Long enough after arrival that the room is not a welcome party. */
const SOCIAL_NOT_BEFORE = 20_000

/** How many bubbles may be on screen. One on a phone: two is a comic strip. */
const BUBBLES = { desktop: 2, mobile: 1 }
const BUBBLE_GAP = 5000
const BUBBLE_COOLDOWN = 24_000

interface Booking {
  readonly by: string
  until: number
}

export class Crowd {
  private readonly members = new Map<string, CrowdMember>()
  private readonly bookings = new Map<string, Booking>()
  private readonly walking = new Set<string>()
  private readonly pairSpoke = new Map<string, number>()
  /** When each one last stood aside, so it is a courtesy and not a stammer. */
  private readonly yielded = new Map<string, number>()
  private readonly saidAt = new Map<string, number>()
  private speaking = new Set<string>()
  private readonly fidgeting = new Set<string>()
  /** Who is stepping aside for a walker right now (makeWay). */
  private readonly aside = new Set<string>()
  /** The one standing figure stepping aside right now, if any. */
  private shuffler: string | null = null
  // Never, rather than zero. Zero means "one just happened at start-up", so
  // the first greeting of a session would have waited out SOCIAL_GAP on top
  // of SOCIAL_NOT_BEFORE — a minute of the crew pointedly ignoring each other.
  private lastSocial = -Infinity
  private lastBubble = 0
  private sinceSocial = 0
  private clock = 0
  /**
   * Who is waiting for a gap to set off, since when, when it last asked (maySetOff), and whether
   * what it waits for is its first trip of the visit.
   */
  private readonly waits = new Map<string, { since: number; asked: number; first: boolean }>()
  private readonly random: () => number
  private readonly bubbleBudget: number

  /** One body width, in world units, at this room's scale (see PERSONAL). */
  private readonly personal: number
  /** Where every bookable place is, so a place next to a held one is not free. */
  private readonly places: ReadonlyMap<string, { readonly x: number; readonly y: number }>

  constructor(opts: {
    random?: () => number
    narrow?: boolean
    /** The crew's standing height in this room (NavGraph.height): spacing scales with it. */
    crewHeight?: number
    places?: Iterable<{ readonly id: string; readonly x: number; readonly y: number }>
  } = {}) {
    this.random = opts.random ?? Math.random
    this.bubbleBudget = opts.narrow ? BUBBLES.mobile : BUBBLES.desktop
    // 108 was one body width for the first crew at height 160; the mochi
    // crew are wider for their height (0.68 from the front, more from the side), and in the new room
    // they stand 200 tall, where 108 let two overlap by a third (11-22
    // time-lapse: MOMO and POKO merged at the benches).
    // 0.8 of the height: a mochi seen from the side (walking, or at a thing
    // that faces sideways) is wider than from the front — at 0.68, two side
    // views 115 apart still covered 40 % of each other on screen.
    this.personal = Math.max(PERSONAL, Math.round((opts.crewHeight ?? 0) * 0.8))
    this.places = new Map([...(opts.places ?? [])].map((p) => [p.id, { x: p.x, y: p.y }]))
  }

  join(m: CrowdMember): void {
    this.members.set(m.id, m)
  }

  leave(id: string): void {
    this.members.delete(id)
    this.walking.delete(id)
    this.aside.delete(id)
    this.speaking.delete(id)
    this.fidgeting.delete(id)
    if (this.shuffler === id) this.shuffler = null
    for (const [slot, b] of this.bookings) if (b.by === id) this.bookings.delete(slot)
  }

  get size(): number {
    return this.members.size
  }

  // ── Occupancy ────────────────────────────────────────────────────────────
  /**
   * Book a standing place. Two dokkaebi in the fridge door is the single
   * clearest way to break the illusion, and it is also the easiest to prevent.
   *
   * Bookings expire. A dokkaebi that is interrupted on the way — the visitor
   * opens the thing it was walking to, the tab is hidden for ten minutes —
   * would otherwise hold a slot nobody can use for the rest of the session.
   */
  claim(slot: string, by: string, ms = 45_000): boolean {
    const held = this.bookings.get(slot)
    if (held && held.by !== by && held.until > this.clock) return false
    this.bookings.set(slot, { by, until: this.clock + ms })
    return true
  }

  release(slot: string, by: string): void {
    if (this.bookings.get(slot)?.by === by) this.bookings.delete(slot)
  }

  /** Who has this place booked, if anyone. */
  holder(slot: string): string | null {
    const held = this.bookings.get(slot)
    return held && held.until > this.clock ? held.by : null
  }

  free(slot: string, forWhom: string): boolean {
    const by = this.holder(slot)
    if (by !== null && by !== forWhom) return false
    // A place within a body width of one somebody else holds is not free
    // either: two neighbouring marks (a bench's two ends, the radio and the
    // cushion beside it) put two of them shoulder-in-shoulder, and while
    // they work or sit nobody shuffles apart.
    const at = this.places.get(slot)
    if (!at) return true
    for (const [other, b] of this.bookings) {
      if (b.by === forWhom || b.until <= this.clock || other === slot) continue
      const o = this.places.get(other)
      if (o && Math.abs(o.x - at.x) < this.personal * 0.95 && Math.abs(o.y - at.y) < this.personal * 0.6) return false
    }
    // Nor one somebody is standing at without a booking: arriving at a bare
    // patch of floor gives the booking up, and the next walker chose the
    // same patch and stopped in front of them (11-22: NUNU over YOMI).
    for (const [other, m] of this.members) {
      if (other === forWhom || this.walking.has(other)) continue
      if (Math.abs(m.at.x - at.x) < this.personal * 0.9 && Math.abs(m.at.y - at.y) < this.personal * 0.75) return false
    }
    return true
  }

  // ── Activity budget ──────────────────────────────────────────────────────
  /**
   * May this one set off? Already walking counts as yes.
   *
   * This is the question for carrying on a walk that stopped for a moment and for the room's own
   * summons, which do not queue. A first trip that is waiting for a gap still comes before them: in a
   * 12-11 room log a walk resumed after a glance took the gap a first trip had waited eight seconds for.
   */
  mayWalk(id: string): boolean {
    if (this.walking.has(id)) return true
    return this.walking.size < WALKERS && !this.firstTripWaiting(id)
  }

  /** Somebody other than `id` is in line for its first trip of the visit (and still asking). */
  private firstTripWaiting(id: string): boolean {
    if (this.waits.get(id)?.first) return false
    for (const [other, w] of this.waits) {
      if (other !== id && w.first && this.clock - w.asked <= WAIT_STALE_MS) return true
    }
    return false
  }

  /** In line ahead of `w`: a first trip before any later one, then whoever has waited longest. */
  private static ahead(o: { since: number; first: boolean }, w: { since: number; first: boolean }): boolean {
    if (o.first !== w.first) return o.first
    return o.since < w.since
  }

  /**
   * May this one set off on an errand of its own now (PHASE E)? The first
   * walker always may; a second only sometimes, and otherwise waits a beat
   * and asks again. Two is the limit; one at a time is what the room should
   * mostly look like, with the others at a job or resting. Forced walks —
   * stepping aside for the visitor, coming on stage — do not ask.
   */
  maySetOff(id: string, firstTrip = false): boolean {
    if (this.walking.has(id)) return true
    for (const [other, w] of this.waits) if (this.clock - w.asked > WAIT_STALE_MS) this.waits.delete(other)
    const w = this.waits.get(id) ?? { since: this.clock, asked: this.clock, first: firstTrip }
    w.asked = this.clock
    w.first = firstTrip
    this.waits.set(id, w)
    if (this.walking.size >= WALKERS) return false
    // First trips of the visit before anybody's next one; within each, whoever has waited longest.
    // Nobody waits for ever behind luckier ones. 12-11 (CI, iPhone WebKit): with six in the room and
    // two at a time, a first trip queued behind the others' second trips and NUNU stood 40 s.
    for (const [other, o] of this.waits) if (other !== id && Crowd.ahead(o, w)) return false
    // A first trip of the visit does not wait a beat: everybody in the room has one to take, and
    // two at a time is room enough for all of them early on.
    if (this.walking.size === 0 || firstTrip || this.clock - w.since >= PATIENT_MS || this.random() < SECOND_WALKER) {
      this.waits.delete(id)
      return true
    }
    return false
  }

  startWalk(id: string): void {
    this.walking.add(id)
    this.waits.delete(id)
  }

  endWalk(id: string): void {
    this.walking.delete(id)
  }

  get walkers(): number {
    return this.walking.size
  }

  isWalking(id: string): boolean {
    return this.walking.has(id)
  }

  member(id: string): CrowdMember | null {
    return this.members.get(id) ?? null
  }

  // ── Getting by ───────────────────────────────────────────────────────────
  /** One body width at this room's scale (see PERSONAL). */
  get personalSpace(): number {
    return this.personal
  }

  /** How deep a lane goes round somebody in the way (PASS_LANE). */
  get passDepth(): number {
    return Math.round(this.personal * PASS_LANE)
  }

  /**
   * Who is in this walker's way (12-11): somebody standing, sitting, or going the same way more
   * slowly, ahead on its line to `to` and at about its depth — the one it would otherwise walk into
   * the back of. Head-on walkers are `oncoming`'s. `atTarget` when the place it is going to is right
   * beside them: going round would never get it there.
   */
  inTheWay(id: string, x: number, y: number, to: { x: number; y: number }): { member: CrowdMember; atTarget: boolean } | null {
    const way = Math.sign(to.x - x)
    if (!way) return null
    const reach = Math.min(Math.abs(to.x - x) + this.personal * 0.6, this.personal * 2.2)
    let best: CrowdMember | null = null
    let bestD = Infinity
    for (const [other, m] of this.members) {
      if (other === id) continue
      if (this.walking.has(other) && m.heading !== way) continue
      const along = (m.at.x - x) * way
      if (along <= 0 || along > reach) continue
      if (Math.abs(m.at.y - y) >= this.personal * PASS_CLEAR) continue
      if (along < bestD) {
        bestD = along
        best = m
      }
    }
    if (!best) return null
    const atTarget = Math.abs(to.x - best.at.x) < this.personal * 0.9 && Math.abs(to.y - best.at.y) < this.personal * PASS_CLEAR
    return { member: best, atTarget }
  }

  mayStepAside(id: string): boolean {
    return this.aside.has(id) || this.aside.size < ASIDE
  }

  startAside(id: string): void {
    this.aside.add(id)
  }

  endAside(id: string): void {
    this.aside.delete(id)
  }

  /**
   * Small movements while standing about — a tilt of the head, a sway, a
   * hop. Two at once is a room that is alive; five at once is a room that
   * is twitching.
   */
  mayFidget(id: string): boolean {
    // One while anybody is crossing the floor (PHASE E): a walker and a
    // fidget is already two things moving, and the room's own ambience is
    // the third.
    return this.fidgeting.has(id) || this.fidgeting.size < (this.walking.size > 0 ? 1 : 2)
  }

  startFidget(id: string): void {
    this.fidgeting.add(id)
  }

  endFidget(id: string): void {
    this.fidgeting.delete(id)
  }

  /**
   * Stepping aside while standing about (keeping its distance from somebody
   * who has come too close). It is on its feet, so it is movement on the
   * floor like a walk: with six in the room, two walkers and two standing
   * figures shuffling at once was four things crossing the boards (CI, 2.0).
   * One at a time; the next waits the fraction of a second it takes.
   */
  mayShuffle(id: string): boolean {
    // One at a time — but not for ever. A shuffler pinned against the end of
    // the boards never stops being pushed, and while it held the turn two
    // others stood inside each other for 44 s (11-22 room check). After two
    // seconds the turn passes on.
    if (this.shuffler !== null && this.shuffler !== id && this.clock - this.shuffleSince > 2000) this.shuffler = null
    if (this.shuffler === null || this.shuffler === id) {
      if (this.shuffler !== id) this.shuffleSince = this.clock
      this.shuffler = id
      return true
    }
    return false
  }

  private shuffleSince = 0

  endShuffle(id: string): void {
    if (this.shuffler === id) this.shuffler = null
  }

  /** The nearest other member along the boards within `r`, if any. */
  nearest(id: string, x: number, y: number, r: number): CrowdMember | null {
    let best: CrowdMember | null = null
    let bestD = r
    for (const [other, m] of this.members) {
      if (other === id) continue
      const d = Math.hypot(m.at.x - x, (m.at.y - y) * 0.5)
      if (d < bestD) {
        bestD = d
        best = m
      }
    }
    return best
  }

  /** Everybody within `r` of a point, along the boards. */
  around(x: number, y: number, r: number): CrowdMember[] {
    return [...this.members.values()].filter((m) => Math.hypot(m.at.x - x, (m.at.y - y) * 0.5) <= r)
  }

  /**
   * How much is going on, as an attention floor for the room's own ambience.
   *
   * With one dokkaebi this was simply "is it walking". With five, somebody is
   * nearly always walking, and treating that as a reason to hold the room
   * still would mean the lamp never flickers and no star ever twinkles again.
   *
   * So the bar is what is worth watching rather than what is moving: a
   * conversation or a bubble beats ambience outright, two of them in transit
   * is enough to hold off the background but not the object glows, and one
   * dokkaebi crossing the floor is just Tuesday.
   */
  attention(levels: { crew: number; object: number }): number {
    if (this.speaking.size > 0) return levels.crew
    if (this.walking.size >= 2) return levels.object
    return 0
  }

  // ── Spacing ──────────────────────────────────────────────────────────────
  /**
   * Which way to lean to stop standing in somebody. A push, not a wall: a
   * dokkaebi that cannot pass another one deadlocks in a doorway, and a room
   * where two of them shuffle apart and carry on is both easier to write and
   * closer to what people do.
   *
   * Returns a unit-ish vector and a speed multiplier. Zero when there is
   * nobody near, which is most of the time.
   */
  separation(id: string, x: number, y: number): { x: number; y: number; slow: number } {
    let px = 0
    let py = 0
    let closest = Infinity
    for (const [other, m] of this.members) {
      if (other === id) continue
      // Passing (12-11): with one of the two on the move or stepping aside and the two plainly at
      // different depths, one goes by in front of the other. Pushing them apart along the boards
      // here is what had a walker shuffle backwards into the back of somebody standing still.
      if ((this.walking.has(id) || this.walking.has(other) || m.stepping) && Math.abs(y - m.at.y) >= this.personal * PASS_CLEAR) continue
      // Directly in front of or behind somebody, the only way apart that the
      // eye can see is sideways; which side is decided by name, so the two of
      // them do not both pick the same one.
      const dx = Math.abs(x - m.at.x) < 8 ? (id < other ? -40 : 40) : x - m.at.x
      // The floor is a shallow strip and the figures are taller than it is
      // deep, so two of them at different depths still overlap on screen
      // unless they are clear of each other along the boards. Depth counts
      // for little; the push is along the boards.
      const dy = (y - m.at.y) * 0.5
      const d = Math.hypot(dx, dy)
      const space = this.personal * m.radius
      if (d >= space) continue
      closest = Math.min(closest, d / Math.max(m.radius, 0.01))
      // Straight apart, hardest when they are closest. A perpendicular
      // component would be smoother, and would also make them orbit.
      const push = (space - d) / space
      const n = Math.max(d, 1)
      px += (dx / n) * push
      py += (dy / n) * push * 0.4
    }
    if (px === 0 && py === 0) return { x: 0, y: 0, slow: 1 }
    const len = Math.hypot(px, py) || 1
    // Slow to a shuffle when properly on top of each other, so the separation
    // has time to work before either of them has walked through the other.
    const slow = closest < PRESSING * (this.personal / PERSONAL) ? 0.45 : 0.8
    return { x: px / len, y: py / len, slow }
  }

  /**
   * Whether this walker should stand aside for a moment: somebody else is
   * walking toward it on the same stretch and the two would meet. The one
   * later in the alphabet yields, which is arbitrary and therefore stable —
   * both stepping aside for each other is the deadlock this exists to avoid.
   */
  /**
   * Stand aside for somebody coming the other way — at most once in a while.
   *
   * The cooldown is the whole of this method's memory, and it is here because
   * of what happened without it: the test is "is somebody ahead of me on this
   * stretch", which stays true for as long as they are ahead of me, so a
   * dokkaebi walking behind a slower one yielded, stepped once, yielded
   * again, and did that nineteen times in a row without moving. Standing
   * aside is a courtesy; doing it twice a second is a stammer.
   */
  shouldYield(id: string, x: number, y: number, headingX: number): boolean {
    if (!this.walking.has(id)) return false
    if (this.clock - (this.yielded.get(id) ?? -Infinity) < YIELD_COOLDOWN) return false
    for (const other of this.walking) {
      if (other === id || other > id) continue
      const m = this.members.get(other)
      if (!m) continue
      const dx = m.at.x - x
      if (Math.abs(m.at.y - y) > 70) continue
      // Ahead of us, and close.
      if (Math.sign(dx) !== Math.sign(headingX) || Math.abs(dx) > CROSSING) continue
      this.yielded.set(id, this.clock)
      return true
    }
    return false
  }

  /**
   * Somebody walking straight at this walker on the same stretch of the
   * boards (11-22): the two of them should pass each other, not meet. Head-on
   * only — following somebody slower is the separation's business — and only
   * near enough to matter: about two and a half body widths ahead, within
   * about half a body width of depth.
   */
  oncoming(id: string, x: number, y: number, headingX: number): { readonly id: string; readonly y: number } | null {
    if (!headingX) return null
    let best: { id: string; y: number; d: number } | null = null
    for (const other of this.walking) {
      if (other === id) continue
      const m = this.members.get(other)
      if (!m || m.heading !== -headingX) continue
      const dx = m.at.x - x
      if (Math.sign(dx) !== Math.sign(headingX) || Math.abs(dx) > this.personal * 2.6) continue
      if (Math.abs(m.at.y - y) > this.personal * 0.55) continue
      if (!best || Math.abs(dx) < best.d) best = { id: other, y: m.at.y, d: Math.abs(dx) }
    }
    return best ? { id: best.id, y: best.y } : null
  }

  /** How far apart in depth two walkers pass: enough that one is plainly in front. */
  get laneWidth(): number {
    return Math.round(this.personal * 0.5)
  }

  // ── Talking ──────────────────────────────────────────────────────────────
  /**
   * Whether this one may put a bubble up. Budgeted globally, because the
   * failure mode is not one character talking too much — it is the room
   * turning into a chat window.
   */
  maySpeak(id: string): boolean {
    if (this.speaking.size >= this.bubbleBudget) return false
    if (this.clock - this.lastBubble < BUBBLE_GAP) return false
    return this.clock - (this.saidAt.get(id) ?? -Infinity) >= BUBBLE_COOLDOWN
  }

  /**
   * Whether one more bubble fits on screen right now, without the pacing
   * rules above: an answer to the visitor, or the next line of a
   * conversation (src/systems/dialogue.ts). The budget itself still holds.
   */
  mayShow(id: string): boolean {
    return this.speaking.has(id) || this.speaking.size < this.bubbleBudget
  }

  startSpeaking(id: string): void {
    this.speaking.add(id)
    this.saidAt.set(id, this.clock)
    this.lastBubble = this.clock
  }

  stopSpeaking(id: string): void {
    this.speaking.delete(id)
  }

  // ── Social ───────────────────────────────────────────────────────────────
  step(dt: number): void {
    this.clock += dt
    this.sinceSocial += dt
    if (this.clock < SOCIAL_NOT_BEFORE) return
    if (this.sinceSocial < SOCIAL_EVERY) return
    this.sinceSocial = 0
    if (this.clock - this.lastSocial < SOCIAL_GAP) return

    // Standing about, or passing close enough to stop for a second.
    const free = [...this.members.values()].filter((m) => !m.busy || m.passing)
    for (let i = 0; i < free.length; i++) {
      for (let j = i + 1; j < free.length; j++) {
        const a = free[i]!
        const b = free[j]!
        if (Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y) > GREET_RADIUS) continue
        const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`
        if (this.clock - (this.pairSpoke.get(key) ?? -Infinity) < PAIR_COOLDOWN) continue
        // Both have to be willing. Two quiet ones passing each other in a
        // corridor mostly say nothing, and that is correct.
        if (this.random() > a.social * b.social) continue
        this.pairSpoke.set(key, this.clock)
        this.lastSocial = this.clock
        a.greet(b)
        b.greet(a)
        return
      }
    }
  }
}
