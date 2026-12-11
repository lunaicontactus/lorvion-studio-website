/**
 * One dokkaebi, living in the room.
 *
 * The point is not that something moves. It is that the room looks occupied:
 * somebody walks over to the desk, stays there a while, wanders off, stands
 * about doing nothing for long enough that you stop watching them. Most of
 * this file is therefore about waiting, not about motion.
 *
 * What it is built on:
 * - a small state machine, so behaviour is readable and testable;
 * - waypoints in world units, so the camera and the window are irrelevant;
 * - an injectable random source, so a test can make it walk a fixed route.
 *
 * With five of them the machine is unchanged and the numbers differ
 * (src/data/behaviour.ts). What the individual does not decide for itself is
 * anything that only makes sense across the whole crew — how many may walk at
 * once, who has the fridge door, how close two of them may stand, who is
 * allowed to speak. That belongs to the Crowd (src/systems/crowd.ts), which
 * this one asks rather than assumes.
 *
 * Art comes in two grades and the room takes whichever a character has. A
 * character with rendered frames (src/data/sprites.ts) walks and breathes; one
 * with only the three-view turnaround gets the old behaviour — a travelling
 * side view, and the back view for using something against the wall. Nothing
 * is bounced or stretched to fake frames it does not have.
 */
import { ticker } from '@/systems/tick'
import { motion } from '@/systems/motion'
import { log } from '@/systems/log'
import { navFor, objectPoints, pointNamed, type NavGraph, type SitPoint, type Waypoint } from '@/data/navigation'
import { behaviourFor } from '@/data/behaviour'
import { routinesFor, type RoutineStep } from '@/data/routines'
import { chooseRoutine, detour, insideObstacle, resolveStep, tendencyFor, walkPatience, type Origin } from '@/systems/routine'
import { clock } from '@/systems/clock'
import { VISITOR_MOODS, chatterFor } from '@/data/chatter'
import { bubbleMs, type DialogueDirector } from '@/systems/dialogue'
import { depthOf } from '@/data/occlusion'
import { HIT_BOX, allFrames, catPose, durationOf, idleFrames, metricsFor, mochiCrew, sinkFor, spritesFor, type CatPose } from '@/data/sprites'
import { SpriteAnimator, preloadFrames } from '@/systems/spriteAnimator'
import type { Crowd, CrowdMember } from '@/systems/crowd'
import type { CharacterConfig, ChatterMood, SpriteAction, SpriteDirection } from '@/types/character'

export type NpcState =
  | 'SPAWN'
  | 'IDLE'
  | 'CHOOSE_TARGET'
  | 'WALK'
  | 'INTERACT'
  | 'WORK'
  | 'SIT'
  | 'LOOK'
  | 'GREET'
  | 'REACT'
  /** Stopped mid-walk for a moment: to let somebody by, or to glance at somebody sitting. */
  | 'GLANCE'
  /** Off the edge of the plate. Still here, still one of the crew, not on the floor. */
  | 'AWAY'
  | 'PAUSED'

/**
 * Which state may interrupt which. A touch from the visitor beats anything; a
 * dokkaebi that wanders off mid-conversation is the room ignoring you.
 */
const PRIORITY: Readonly<Record<NpcState, number>> = {
  REACT: 70, INTERACT: 60, GREET: 55, WORK: 50, SIT: 40, WALK: 30, GLANCE: 30,
  LOOK: 20, IDLE: 10, CHOOSE_TARGET: 10, SPAWN: 0, PAUSED: 0, AWAY: 0,
}

export interface NpcOptions {
  /** Injected so a test can pin the route. Defaults to Math.random. */
  readonly random?: () => number
  /** Debug overlay. Off unless asked for. */
  readonly debug?: boolean
  /** Someone touched the character. It has already stopped and looked up.
   *  `anchor` is its hit box, for anything the room shows beside it. */
  readonly onTouch?: (character: CharacterConfig, anchor: HTMLElement) => void
  /**
   * CSS pixels per world unit. The room is scaled by the camera, so a hit box
   * sized in world units shrinks with it: at 360px wide a dokkaebi is 58 CSS
   * px tall and its body would be a 25px target. Given the scale, the box can
   * be grown to the 44px the rest of the room already guarantees.
   */
  readonly scale?: number
  /** The rest of the crew. Without one, this dokkaebi lives alone and the
   *  spacing, booking, budget and social rules are all no-ops. */
  readonly crowd?: Crowd
  /** Where in an animation cycle this one starts, 0 to 1. */
  readonly phase?: number
  /**
   * Which of the crew this is, counting from zero. Only used to stagger the
   * loading: five characters asking for their standing frames on the same
   * frame is one request storm where five small ones would do.
   */
  readonly order?: number
  /**
   * The painted room. Nothing beyond this one's own standing frame is fetched
   * until it has arrived: on a slow phone two hundred low-priority frame
   * requests used to share the line with the plate, and the plate — the one
   * thing the visitor was waiting for — came in last.
   */
  readonly ready?: Promise<unknown>
  /** Start off the edge of the plate rather than in the room (src/systems/stage.ts). */
  readonly away?: boolean
  /**
   * A foot came down (PHASE 6). Once per stride, only while walking, and
   * told whether the walker is in view; the room decides whether that makes
   * a sound (src/systems/footsteps.ts).
   */
  readonly onStep?: (onscreen: boolean) => void
  /**
   * Settled into something (11-26 sound): 'work' at a thing (its object id),
   * or 'sit'. Only while the visitor can see it; the room decides whether a
   * sound fits and how often.
   */
  readonly onSettle?: (kind: 'work' | 'sit', objectId: string | undefined) => void // work: the object; sit: the seat id
  /**
   * The middle of every thing in the room, in world units (SITE UPGRADE
   * PHASE E). Wherever this one is standing, a finger on one of these
   * reaches the thing and not the dokkaebi in front of it: on a phone the
   * hit box is grown to a fingertip, and a fingertip-sized dokkaebi beside
   * the radio covered a third of every minute of it.
   */
  readonly keepClear?: readonly { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }[]
  /**
   * Which line, and conversations between the crew (src/systems/dialogue.ts).
   * Without one, lines are picked plainly and nobody converses.
   */
  readonly dialogue?: DialogueDirector
}

export interface NpcHandle {
  /** Walk off the edge of the plate. False when it is in the middle of something. */
  leave(): boolean
  /** Walk back on from an edge, to wherever it usually is. False when it is not away. */
  comeBack(): boolean
  /** Off the plate. */
  readonly away: boolean
  /** Something happened at `from`: hop, and turn to look. */
  startle(from: { x: number; y: number }): void
  /**
   * Go and look at a thing. False when it is busy or away, or when two are
   * already walking and the room itself is asking. The visitor's own moment
   * (opening the parcel) passes `forVisitor` and is not kept waiting.
   */
  summon(to: Waypoint, forVisitor?: boolean): boolean
  /** The visitor has just come in: notice them. */
  greetVisitor(): void
  /** Stop choosing and moving; the current pose is held. */
  setPaused(paused: boolean): void
  /**
   * Something is open. Finish what you are doing, then stay put: a figure
   * pacing behind an open panel is a distraction, and stopping it dead
   * mid-stride is worse.
   */
  setCalm(calm: boolean): void
  /** The visitor opened this thing: get out of its way. */
  yieldTo(objectId: string): void
  /**
   * Whether this one is anywhere near the view. Offscreen it keeps thinking
   * and keeps its place in the world — it is not deleted and does not
   * teleport on return — but stops touching the DOM, which is the only part
   * that costs anything.
   */
  setOnscreen(on: boolean): void
  /**
   * Free to be pulled into something small — a glance, a walk over to the
   * parcel — without interrupting anything that matters. Standing about, or
   * at a job it can look up from; never mid-stride, mid-hello or off-plate.
   */
  readonly openTo: boolean
  /**
   * Look over at a point for a moment, then go back to whatever it was
   * doing. False when it is busy with something it should not be pulled off.
   */
  glanceAt(point: { x: number; y: number }, ms?: number): boolean
  /** Walk over to stand at a floor point to talk; ms it will take, or -1. */
  stepNear(to: { x: number; y: number }): number
  /** Stay where it is sitting a while longer. False unless it is sitting. */
  linger(ms: number): boolean
  /** Whether the visitor can see its face from where the camera is. */
  readonly faceShown: boolean
  /** Whether asking it to turn round now would interrupt something. */
  readonly mayTurn: boolean
  /** Look over at the room for a moment, then back to the job. */
  turnToCamera(ms?: number): void
  /**
   * The visitor's menu (EUNGARAGE 2.0): say something, be petted (the body
   * presses down and springs back, eyes on the visitor), or be picked up
   * (lifted where it stands, legs dangling, and set back down on the same
   * spot — always floor it can stand on). False when it is away or the
   * room is paused.
   */
  act(kind: 'talk' | 'pet' | 'lift' | 'heart'): boolean
  /**
   * Picked up to be carried somewhere else (EUNGARAGE 2.0, PART 9.2): held
   * in the air, legs dangling, following `carryTo` until `drop` puts it
   * down where the room says it may stand. False when it cannot be picked up.
   */
  carry(): boolean
  /** While carried: over this floor point (feet), `ok` = it may land here. */
  carryTo(x: number, y: number, ok: boolean): void
  /** Put down at this floor point, with a squashy landing. */
  drop(x: number, y: number): void
  /**
   * Put a line up over its head for `ms` — a line of a conversation the
   * dialogue director is running. False when it is away or the screen has
   * no room for another bubble.
   */
  speak(text: string, ms: number): boolean
  readonly id: string
  readonly state: NpcState
  /** On the move. The room drops its ambience while this is true. */
  readonly walking: boolean
  readonly target: string | null
  /** World position of the feet. */
  readonly at: { x: number; y: number }
  destroy(): void
}

/**
 * How much of the time a decision starts a routine (src/data/routines.ts)
 * rather than a single errand. Most of it: a routine is a job with a reason
 * and an end. The rest stays single errands, so the room is not a schedule.
 */
const ROUTINE_SHARE = 0.75
/** How long it spends at a thing once it gets there. */
const INTERACT_MS = { min: 2000, max: 7000 }
/** Watching something is a longer stay than opening a fridge. */
const WATCH_MS = { min: 9000, max: 26000 }
/** Long enough to read as an exchange, short enough not to be a scene. */
const GREET_MS = 2600
/** Under a fingertip of travel is not worth a walk. */
const ARRIVED = 4
/** The same floor every other hit area in this room stands on. */
const MIN_TOUCH = 44
/**
 * No progress for this long while walking means something is in the way that
 * politeness will not solve — usually two of them wanting the same gap. Rather
 * than model the standoff, give up on the errand and pick another. A visitor
 * cannot tell the difference between a dokkaebi that changed its mind and one
 * that was rescued, and only one of those is achievable.
 */
const STUCK_MS = 3800
/**
 * Far enough that going there is visibly going somewhere: an opening errand (farEnough) and the
 * first trip of the visit are at least this long. 12-11: a "first trip" to the PC NUNU was already
 * standing at lasted 9 ms — no step on screen, none a test could see — and used the first trip up.
 */
const A_TRIP = 60
/**
 * And the first trip of the visit is at most this far, when anywhere that near will do. Six in the
 * room take their first trips two at a time, so the last one sets off only when four have arrived:
 * REVEN's 2,000-unit first trip to the fridge (10 s) and RUKI's to the telescope held a place on
 * the floor while four others stood in line (12-11, measured: last first step 30–36 s in 3 loads of
 * 40). Across the room can come second; the room the visitor walks into is everybody on the move.
 */
const FIRST_REACH = 640
/**
 * A beat after a reaction before the same dokkaebi can be poked again. Long
 * enough that a double tap is one reaction, short enough that somebody
 * playing with it never feels ignored.
 */
const POKE_GAP = 420

export function mountNpc(
  room: HTMLElement,
  character: CharacterConfig,
  portrait: boolean,
  opts: NpcOptions = {},
): NpcHandle {
  const rng = opts.random ?? Math.random
  const graph: NavGraph = navFor(portrait)
  const profile = behaviourFor(character.id)
  const pace = graph.speed * profile.pace
  // How long this one stays at a thing. Written per character, because what
  // the visitor reads as personality is time spent, not choices made.
  const workFor = { min: profile.workFor[0], max: profile.workFor[1] }
  const sitFor = { min: profile.sitFor[0], max: profile.sitFor[1] }
  const crowd = opts.crowd ?? null
  const id = character.id

  const el = document.createElement('div')
  el.className = 'npc'
  el.dataset['npc'] = id
  // The picture and its shadow are decoration; the box over the body (below)
  // is the one thing a reader or a keyboard meets, named after the character.
  // The container itself is not hidden, or a focusable button would sit
  // inside a hidden subtree — a stop with no name.
  const art = document.createElement('img')
  art.className = 'npc__art'
  art.alt = ''
  art.decoding = 'async'
  art.setAttribute('aria-hidden', 'true')
  el.append(art)

  // Joins the render to the painted boards. Sits under the art, at the
  // standing point, so it does not rise and fall with the walk.
  const shadow = document.createElement('span')
  shadow.className = 'npc__shadow'
  shadow.setAttribute('aria-hidden', 'true')
  el.prepend(shadow)

  // What it is saying, if anything. Empty and hidden nearly all the time, and
  // a sibling rather than a child: the dokkaebi's own z-index is its place in
  // the room's front-to-back order, and a bubble has to clear all of them.
  const bubble = document.createElement('p')
  bubble.className = 'npc__bubble'
  bubble.dataset['for'] = id
  bubble.hidden = true

  const sprites = spritesFor(id)
  const metrics = metricsFor(id)
  const sink = sinkFor(id)
  const useMochiCrew = mochiCrew()
  const animator = sprites ? new SpriteAnimator(art, opts.phase ?? 0) : null
  // The same offset the frames use, handed to CSS: the breathing and the
  // working bob are one animation each, and five of them starting together
  // is a chorus line rather than five small creatures getting on with it.
  el.style.setProperty('--phase', `${-(opts.phase ?? 0) * 4}s`)
  // A glance and a wave last exactly as long as their own frames do. Both
  // used to be constants, which was right for one character and wrong for the
  // second: NUNU's cycles were rendered with more frames in them, so its
  // wave takes a full second where MOMO's takes five sixths of one.
  const lookMs = sprites ? durationOf(sprites.look.front) : 1500
  const waveMs = sprites ? durationOf(sprites.wave.front) : 900
  if (!sprites) art.src = character.art.front

  // The sprite is mostly empty: the frame is wide enough to hold a turning
  // character, and clicks in those corners belong to the wall behind. So the
  // only thing that takes a pointer is a box over the body.
  let hit: HTMLButtonElement | null = null
  if (sprites && opts.onTouch) {
    hit = document.createElement('button')
    hit.className = 'npc__hit'
    hit.type = 'button'
    hit.setAttribute('aria-label', character.name)
    el.append(hit)
  }
  room.append(el, bubble)

  let debugEl: HTMLElement | null = null
  if (opts.debug) {
    debugEl = document.createElement('p')
    debugEl.className = 'npc__debug'
    el.append(debugEl)
    for (const p of graph.points) {
      const dot = document.createElement('span')
      dot.className = 'npc__waypoint'
      dot.style.left = `${p.x}px`
      dot.style.top = `${p.y}px`
      dot.dataset['point'] = p.id
      room.append(dot)
    }
  }

  // ── The figure ───────────────────────────────────────────────────────────
  let x = 0
  let y = 0
  /** While passing somebody coming the other way: the depth to walk at. */
  let laneY: number | null = null
  /**
   * 12-11: who this walker is going round (standing, sitting, or slower the same way), and whether it
   * has already asked them to step aside this pass.
   */
  let passing: string | null = null
  let askedAside = false
  /** Already gone round this one on this walk: meeting them again, it asks them to step aside. */
  let wentRound: string | null = null
  /**
   * 12-11: stepping aside for a walker who cannot go round (Crowd.inTheWay → makeWay). A short step in
   * depth, a wait until they are by, a step back — and whatever it was doing (the bench, the line for
   * a gap on the floor, what was left of a spell of standing about) carries on where it left off.
   */
  let aside: {
    readonly for: string
    readonly home: { readonly x: number; readonly y: number }
    readonly to: { readonly x: number; readonly y: number }
    readonly from: number
    phase: 'out' | 'wait' | 'back'
    t: number
    readonly action: SpriteAction
    readonly dir: SpriteDirection
  } | null = null
  /** How long a shuffle aside has been pushing without getting anywhere. */
  let shuffleStuck = 0
  /** How long the feet have been going the opposite way to the walk (pushed). */
  let backwards = 0
  let facingRight = true
  let view: 'front' | 'side' | 'back' = 'front'
  /** Which rendered direction is showing. Kept when walking stops, so a
   *  dokkaebi that halts mid-stride does not spin round to face the camera. */
  let direction: SpriteDirection = 'front'
  let onscreen = true
  /**
   * How fast it is actually travelling, as a fraction of its own pace. The
   * walk plays at this rate too: a dokkaebi shuffling round another one at
   * half speed with its legs still going at full speed is sliding, which is
   * the same fault as the wrong frame rate and just as visible.
   */
  let paceScale = 1
  /** Off the plate, or on the way off / on. */
  let away = opts.away === true
  let exiting = false
  let entering = false
  /** How far past the last waypoint the edge of the plate is. */
  const EDGE = 170
  /** Countdown to the next small movement while standing about. */
  let fidgetAt = 6000 + rng() * 8000
  let fidgetTimer: ReturnType<typeof setTimeout> | null = null
  /** The seated one this walk has already glanced at. */
  let glancedAt: string | null = null
  /**
   * Still owed its first errand.
   *
   * The opening spell at home is deliberately short, but a short spell only
   * helps if what follows is a walk, and the idle that follows it is free to
   * choose standing and looking instead — and then to choose it again. On a
   * phone, where the cast is two, that is how the room stood completely still
   * for the first thirty-five seconds of a visit. The first decision each one
   * makes is an errand; every decision after it is its own.
   */
  let owesErrand = true
  /** What to go back to after a brief reaction that interrupted a job. */
  let back: { state: NpcState; wait: number; action: SpriteAction; dir: SpriteDirection } | null = null
  /**
   * 12-09: what was left of a spell of standing about when a moment cut into it (a hello from the
   * crew, a look up, a glance). Standing about resumes with what was left, not a fresh spell. On
   * eungarage.com on an iPhone (six in the room, measured, 6 loads) every hello in the room handed out
   * a new 5–15 s spell, and somebody stood 30–40 s without a step in five loads of six.
   */
  let idleLeft: number | null = null
  /**
   * 12-09: no walk yet this visit. The first spell of standing about is the character's shortest,
   * and the first trip goes at the first gap (Crowd.maySetOff). Measured on the six-strong room on an
   * iPhone: after the opening pose a full 8–15 s spell, then 10–15 s in line, put POKO's first step
   * past 30 s in four loads of six.
   */
  let firstTrip = true
  /**
   * Which way the current job is done. The bench has a front cycle as well as
   * a back one, so a dokkaebi can be busy without showing us the back of its
   * head for the whole shift.
   */
  let workDir: 'front' | 'back' = 'back'
  /**
   * Milliseconds left of turning round to the room. A dokkaebi at the fridge
   * or the bench is facing its job, which is right and also means the visitor
   * never sees its face; this is the glance over the shoulder that fixes it.
   */
  let facingHold = 0

  // Rendered frames run from the floor row up and carry headroom above the
  // hair, so the frame is taller than the dokkaebi by a known ratio.
  const frameHeight = metrics ? graph.height / metrics.figureRatio : graph.height

  const place = (): void => {
    if (!onscreen) return
    // Positioned by the feet: the sprite hangs above its own standing point.
    el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`
    el.style.zIndex = String(depthOf(y))
    // Past the last waypoint the boards run out: fade over the edge rather
    // than walk into the wall and vanish.
    const over = Math.max(FLOOR_ENDS.min - x, x - FLOOR_ENDS.max, 0)
    el.style.opacity = away ? '0' : String(Math.max(0, Math.min(1, 1 - over / (EDGE - 20))))
    art.style.height = `${frameHeight}px`
    // Real left and right frames exist, so nothing is mirrored at runtime.
    const flip = !sprites && view === 'side' && !facingRight ? ' scaleX(-1)' : ''
    art.style.transform = `translate(-50%, calc(-100% + ${(frameHeight * sink).toFixed(1)}px))${flip}`
    // Sized from the dokkaebi, not from its frame. The frame is taller than
    // the character by that character's own headroom, so taking the shadow
    // from it would give whoever has the most hair the biggest feet.
    // The mochi are wider than they are tall (2.0): the shadow is as wide
    // as the body that stands on it, from that character's own measurements.
    const bodyW = metrics && useMochiCrew ? frameHeight * metrics.aspect * metrics.bodyWidth * 0.86 : graph.height * 0.42
    shadow.style.width = `${bodyW}px`
    shadow.style.height = `${Math.max(bodyW * 0.2, graph.height * 0.11)}px`
    // Over the head: the dokkaebi's own height above its feet, plus a little
    // clearance for the horns. Only while there is something to read — the
    // rest of the time this is five transforms a frame writing nothing.
    if (!bubble.hidden) {
      bubble.style.transform =
        `translate3d(${Math.round(x)}px, ${Math.round(y - frameHeight - 10)}px, 0)`
          + ' translate(-50%, -100%)'
    }
    if (hit) {
      // The frame is taller than it is wide; the box is a fraction of the
      // body inside it, which is not the same fraction of the frame for two
      // characters whose widest poses differ.
      const frameWidth = frameHeight * (metrics?.aspect ?? 0.71)
      const min = MIN_TOUCH / Math.max(opts.scale ?? 1, 0.01)
      const w = Math.max(frameWidth * (metrics?.bodyWidth ?? 0.9) * HIT_BOX.body, min)
      const h = Math.max(frameHeight * HIT_BOX.height, min)
      // Standing in front of the middle of a thing, the thing gets that part
      // of the touch and the dokkaebi keeps the rest of itself (PHASE E): the
      // box is cut back to the stretch of the body above or below the
      // thing's middle, whichever is bigger. Only when neither is a usable
      // target does it stop taking touches altogether.
      let top = y - h
      let bottom = y
      let off = false
      const keep = Math.max(h * 0.3, min * 0.6)
      for (const r of opts.keepClear ?? []) {
        if (!(x - w / 2 < r.x1 && x + w / 2 > r.x0 && top < r.y1 && bottom > r.y0)) continue
        const above = r.y0 - top
        const below = bottom - r.y1
        if (above >= below && above >= keep) bottom = r.y0
        else if (below >= keep) top = r.y1
        else {
          off = true
          break
        }
      }
      // What is kept is still a fingertip (PHASE I, I-16): a box cut to 35-40
      // px at 320-412 wide grows on past the head or the feet, away from the
      // thing, rather than staying under 44.
      if (!off && bottom - top < min) {
        if (bottom < y) top = bottom - min
        else bottom = top + min
      }
      hit.style.width = `${w}px`
      hit.style.height = `${bottom - top}px`
      hit.style.bottom = `${y - bottom}px`
      const want = off ? 'none' : ''
      if (hit.style.pointerEvents !== want) hit.style.pointerEvents = want
    }
  }

  /** The turnaround fallback, for a character with no rendered frames. */
  const show = (next: 'front' | 'side' | 'back'): void => {
    if (sprites || view === next) return
    view = next
    art.src = character.art[next]
  }

  /** Being nudged out of somebody's way while standing (PHASE E). */
  let shuffling = false
  let shuffleRate = 0
  /**
   * 11-28 — "they sometimes spin round and round very fast". Two or three of them standing close
   * pushed each other so that stepping aside (facing sideways) and looking round (facing front)
   * took turns every frame: POKO changed direction 343 times in a minute. So a step aside keeps
   * the way it started, may not start again straight after one ended, and no one turns more than
   * once in TURN_HOLD — a turn asked for sooner waits and is made when it may be.
   */
  let shuffleDir: SpriteDirection | null = null
  let shuffleCooldown = 0
  const TURN_HOLD = 600
  let lastTurnAt = -Infinity
  let pendingDir: SpriteDirection | null = null
  /** A cat pose (REVEN) is on, not one of pose()'s drawings — a waiting turn leaves it be. */
  let catShowing = false
  /** What is showing, so a still room can put it back after looking up. */
  let showing: SpriteAction = 'idle'
  /** One place decides what is on screen: an action and a direction. */
  /** When it sat down: 임레븐 settles from sitting to a loaf to asleep. */
  let sitSince = 0
  /** 임레븐's own cat poses (src/data/sprites.ts catPose); false when there are none. */
  const playCat = (which: CatPose): boolean => {
    const anim = catPose(id, which)
    if (!anim || !animator) return false
    showing = 'sit'
    catShowing = true
    animator.play(`cat:${which}`, anim)
    return true
  }
  const sitLikeACat = (): boolean => {
    if (id !== 'reven' || motion.reduced) return false
    const t = performance.now() - sitSince
    if (t < 4000) return false
    return playCat(t < 14_000 ? 'loaf' : 'sleep')
  }
  const pose = (action: SpriteAction, wanted?: SpriteDirection, urgent = false): void => {
    showing = action
    catShowing = false
    const now = performance.now()
    let next = wanted ?? direction
    // The room's last resort (turnToCamera) is never kept waiting: it asks only when nobody's face
    // is on screen, and 11-29 a held turn there left the phone room all backs for half a second.
    if (urgent) lastTurnAt = -Infinity
    // "Keep facing as you are" lets a turn that had to wait happen once it may;
    // asking for the way it already faces is the newest wish, and the waiting turn is dropped.
    if (wanted === undefined && pendingDir && pendingDir !== direction && now - lastTurnAt >= TURN_HOLD) next = pendingDir
    else if (wanted !== undefined && wanted === direction) pendingDir = null
    if (next !== direction) {
      if (now - lastTurnAt < TURN_HOLD) {
        pendingDir = next
        next = direction
      } else {
        lastTurnAt = now
        pendingDir = null
      }
    }
    // Front and back are two drawings with nothing between them, so swapping
    // one for the other is a cut: the figure is simply inside out on the next
    // frame, which reads as a glitch rather than as a turn. A quarter second
    // of narrowing and widening covers the swap and sells the rotation.
    if (!motion.reduced && (next === 'back') !== (direction === 'back')) {
      art.classList.remove('is-turn')
      void art.offsetWidth
      art.classList.add('is-turn')
    }
    direction = next
    if (!sprites || !animator) {
      // A character with only a turnaround has three views and no more, so
      // everything it might be doing collapses onto standing or walking.
      show(action === 'walk' ? 'side' : next === 'back' ? 'back' : 'front')
      return
    }
    animator.play(`${action}:${next}`, sprites[action][next])
  }

  /**
   * Which way a move is facing. Decided from the whole trip rather than the
   * last frame's delta, and only allowed to change once the trip is longer
   * than the threshold — a vector a few units long flips direction on noise,
   * and a dokkaebi that shivers between left and right reads as broken.
   */
  const TURN_THRESHOLD = 12
  const faceFor = (dx: number, dy: number): SpriteDirection => {
    if (Math.abs(dx) < TURN_THRESHOLD && Math.abs(dy) < TURN_THRESHOLD) return direction
    if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left'
    return dy >= 0 ? 'front' : 'back'
  }

  // ── Saying something ─────────────────────────────────────────────────────
  let bubbleTimer: ReturnType<typeof setTimeout> | null = null
  /**
   * Put a line up, if the room has room for one. The crowd holds the budget,
   * because the thing to prevent is not one character talking too much — it is
   * five of them talking at once, which turns a workshop into a chat window.
   */
  const dialogue = opts.dialogue ?? null
  /** Up for as long as it takes to read (src/systems/dialogue.ts bubbleMs). */
  const showLine = (line: string, ms: number): void => {
    crowd?.startSpeaking(id)
    bubble.textContent = line
    bubble.hidden = false
    place()
    if (bubbleTimer) clearTimeout(bubbleTimer)
    bubbleTimer = setTimeout(() => {
      bubble.hidden = true
      crowd?.stopSpeaking(id)
      bubbleTimer = null
    }, ms)
  }
  const say = (mood: ChatterMood, chance = 1): void => {
    if (!crowd) return
    // An answer to the visitor goes up whenever the screen has room for it,
    // and ends any conversation this one was in. The room's own chatter
    // waits its turn, and keeps quiet while two of them are talking.
    const forVisitor = VISITOR_MOODS.has(mood)
    if (forVisitor) dialogue?.interrupt(id)
    else if (dialogue?.quiet) return
    if (!(forVisitor ? crowd.mayShow(id) : crowd.maySpeak(id)) || rng() > chance) return
    const line = dialogue ? dialogue.line(id, mood, rng) : chatterFor(id, mood, rng)
    if (!line) return
    showLine(line, bubbleMs(line))
  }

  // ── The machine ──────────────────────────────────────────────────────────
  let state: NpcState = 'SPAWN'
  let held: NpcState | null = null
  let wait = 0
  let target: Waypoint | null = null
  /** The place currently booked with the crowd, if any. */
  let booked: string | null = null
  /** The last two things used. Remembering one is not enough: it lets the
   *  figure bounce between two neighbours, which reads as a machine. */
  let recent: string[] = []
  /** The thing the visitor has open, which is not ours to stand at. */
  let avoid: string | null = null
  /** True while the visitor has something open: no new errands. */
  let calm = false
  /** Who this one is currently turned toward. */
  let partner: CrowdMember | null = null
  /** Something across the room worth standing and looking at. */
  let lookAt: { x: number; y: number } | null = null
  /** Held up by the walking budget, with the errand still to run. */
  let waiting = false
  /** What it is waiting to do is carry on, not start: the clock is not reset. */
  let resuming = false
  /** How long it has been walking without getting anywhere. */
  let stuck = 0
  /**
   * The nearest it has been to its target this walk. Progress is measured
   * against this, not against where it stood a moment ago: two of them
   * wanting the same gap creep a unit or two every few seconds, and a
   * check against the last position saw that creep as progress and reset
   * the clock every time — RUKI walked on the spot at the door for thirty
   * seconds in one watch, and the check never once fired.
   */
  let nearest = Infinity
  /** How many times running the visitor has poked it. */
  let pokes = 0
  /**
   * Ground covered since the last footfall. The rendered stride is the
   * graph's speed over one cycle (0.889s, see src/data/navigation.ts), and a
   * cycle is two steps; counting distance rather than time keeps the sound
   * on the feet when the walk is slowed to shuffle past somebody.
   */
  let strideAcc = 0
  const STEP_UNITS = (graph.speed * 0.889) / 2

  const between = (range: { min: number; max: number }): number =>
    range.min + rng() * (range.max - range.min)

  /** Weighted pick, by the profile's own pulls. */
  const pick = <T,>(options: readonly (readonly [T, number])[]): T => {
    const total = options.reduce((a, [, w]) => a + w, 0)
    let n = rng() * total
    for (const [value, w] of options) {
      n -= w
      if (n <= 0) return value
    }
    return options[options.length - 1]![0]
  }

  let sitAt: SitPoint | null = null

  // ── Routines (SITE UPGRADE PHASE E) ──────────────────────────────────────
  const routines = routinesFor(id)
  /** What is left of the job in hand. */
  let plan: RoutineStep[] = []
  let lastRoutine: string | null = null
  /** Where the job began, for its last step back. */
  let origin: Origin | null = null
  /** The hour leans the crew a little (src/systems/routine.ts). */
  const lean = (): ReturnType<typeof tendencyFor> => tendencyFor(clock.phase)
  /**
   * A spell of standing about. The character's own length (POKO and NUNU
   * stand a long while, YOMI hardly at all), leaned by the hour — or, in the
   * middle of a job, a beat between one step and the next.
   */
  const idleSpell = (): number => plan.length
    ? 700 + rng() * 1300
    : firstTrip
      ? profile.idleFor[0] * (0.3 + rng() * 0.5) * lean().idle
      : (profile.idleFor[0] + rng() * (profile.idleFor[1] - profile.idleFor[0])) * lean().idle
  const setRoutine = (r: string | null): void => {
    if (r) el.dataset['routine'] = r
    else delete el.dataset['routine']
  }
  const endRoutine = (): void => {
    plan = []
    origin = null
    setRoutine(null)
  }
  const planContext = (): Parameters<typeof resolveStep>[2] => ({
    free: (placeId) => !crowd || crowd.free(placeId, id),
    avoid,
    origin,
    crewAt: () => {
      const who = crowd?.nearest(id, x, y, 1600)
      return who ? { x: who.at.x, y: who.at.y } : null
    },
  })

  const go = (next: NpcState, ms = 0): void => {
    const moment = next === 'REACT' || next === 'GREET' || next === 'LOOK' || next === 'GLANCE'
    if (state === 'IDLE' && moment && wait > 0 && Number.isFinite(wait)) idleLeft = wait
    else if (next === 'IDLE' && idleLeft !== null && Number.isFinite(ms)) {
      // Back from a moment: the rest of the spell it cut into, never longer than a fresh one.
      if (state === 'REACT' || state === 'GREET' || state === 'LOOK' || state === 'GLANCE') ms = Math.min(ms, idleLeft)
      idleLeft = null
    } else if (!moment) idleLeft = null
    if (next === 'SIT' && state !== 'SIT') sitSince = performance.now()
    if (onscreen && !away && next !== state && (next === 'WORK' || next === 'SIT')) {
      opts.onSettle?.(next === 'WORK' ? 'work' : 'sit', next === 'WORK' ? target?.objectId : target?.id)
    }
    state = next
    wait = ms
    el.dataset['state'] = next
    if (next !== 'WALK') {
      crowd?.endWalk(id)
      laneY = null
      passing = null
      askedAside = false
      wentRound = null
    }
    // Anything that moves it on — the visitor's hand, a summons — ends a step aside where it stands.
    if (aside) endAside()
    if (debugEl) debugEl.textContent = `${state} ${target?.id ?? ''}`
  }

  /** Give up whatever place was booked. Called on every way out of one. */
  const unbook = (): void => {
    if (booked && crowd) crowd.release(booked, id)
    booked = null
  }

  /** Whether `next` is allowed to cut in on what is happening now. */
  const mayInterrupt = (next: NpcState): boolean =>
    state === 'PAUSED' || PRIORITY[next] >= PRIORITY[state]

  /**
   * Set off, if the room can spare another pair of feet. When it cannot, wait
   * a beat and ask again — the errand is not cancelled, only deferred, which
   * is why a busy room still gets everything done, just not all at once.
   */
  /**
   * Carry on with a walk that stopped for a moment — a glance, a hello, a
   * startle. Stopping gave its place in the budget back (go() ends the walk),
   * so somebody else may have set off meanwhile; going on regardless was the
   * third pair of feet on the floor the runner saw (PHASE F gate). Two is a
   * hard limit, so this waits for a gap, but it does not roll for the second
   * place again: the errand was already under way.
   */
  const resumeWalk = (): void => {
    if (crowd && !crowd.mayWalk(id)) {
      waiting = true
      resuming = true
      go('IDLE', 400 + rng() * 600)
      return
    }
    beginWalk(true, false)
  }

  const beginWalk = (force = false, fresh = true): void => {
    if (!force && crowd && !crowd.maySetOff(id, firstTrip)) {
      // Wait for a gap and go anyway. Throwing the errand away and rolling
      // again biased the whole room: a dokkaebi whose personality is mostly
      // "wants to be at the bench" wants to walk more often than one whose
      // personality is mostly "looks around", so it lost more decisions to
      // the budget and ended up looking the less busy of the two. The place
      // stays booked while it waits, which is what a reservation is for.
      waiting = true
      // A first trip asks again sooner: a gap on the floor that stands empty for a second or two
      // while the next in line gets round to asking is most of what kept the last one of six
      // waiting (12-11, room logs at a slow machine's frame rate).
      go('IDLE', firstTrip ? 250 + rng() * 350 : 900 + rng() * 1400)
      return
    }
    waiting = false
    resuming = false
    // A walk of a few units to the spot it is standing on is not its first trip.
    if (!target || Math.hypot(target.x - x, target.y - y) >= A_TRIP) firstTrip = false
    crowd?.startWalk(id)
    // Only a new errand starts the patience clock again. Carrying on after
    // standing aside for somebody is the same walk, and resetting it there is
    // how a walk that was going nowhere went nowhere for seventy seconds: the
    // stuck check never got four consecutive seconds to notice.
    if (fresh) {
      stuck = 0
      nearest = Infinity
    }
    go('WALK')
  }

  /**
   * The walk off the plate is over without having got there: the visitor
   * touched it, the room summoned it, or it gave up. It is in the room, so
   * it stays in the room — arriving at the next place must not count as
   * having left, which is how a dokkaebi vanished in front of the bench.
   */
  const stayAfterAll = (): void => {
    exiting = false
  }

  /**
   * Somewhere to go that is not where we just were, and probably not the far
   * end of the room. Weighting by distance is what stops the walk reading as
   * a patrol: people mostly deal with what is near them, and cross the whole
   * floor only now and then. Weighting by the profile's favourites is what
   * makes RUKI's day look different from POKO's without either of them being
   * a special case in this function.
   */
  /**
   * Far enough away that going there is visibly going somewhere.
   *
   * Only while the first errand is still owed. A dokkaebi is free to decide
   * it would like to sit on the cushion it is already sitting on, and mostly
   * that is fine — but as an opening move it is a walk of nought units, the
   * room does not move, and the visitor's first ten seconds are a still life.
   */
  const farEnough = (p: { x: number; y: number }): boolean =>
    !owesErrand || Math.hypot(p.x - x, p.y - y) >= A_TRIP
  /** Near enough for a first trip (FIRST_REACH); any later trip may go anywhere. */
  const inReach = (p: { x: number; y: number }): boolean =>
    !firstTrip || Math.hypot(p.x - x, p.y - y) <= FIRST_REACH
  /** The places in reach, or all of them when none is. */
  const reachable = <T extends { x: number; y: number }>(ps: T[]): T[] => {
    const near = ps.filter(inReach)
    return near.length > 0 ? near : ps
  }

  const chooseTarget = (): Waypoint | null => {
    const bookable = (p: Waypoint): boolean => (!crowd || crowd.free(p.id, id)) && farEnough(p)
    // Not the benches. Those are reached by deciding to work, which is a
    // separate pull in the profile — and while wandering could also land on
    // them, `work` and `wander` were the same decision by another name, and
    // the one dokkaebi who is supposed to be at the bench all day looked no
    // busier than the one who is supposed to be at the fridge.
    const objects = reachable(objectPoints(graph).filter(
      (p) => p.objectId !== avoid && p.kind !== 'work' && bookable(p)))
    const floors = reachable(graph.points.filter((p) => p.objectId === undefined && bookable(p)))
    // Mostly a thing to do, sometimes just standing somewhere else: a room
    // where every trip has a purpose reads as a machine, not a person.
    const wantObject = rng() < 0.72 && objects.length > 0
    const pool = wantObject ? objects : floors.length > 0 ? floors : objects
    if (pool.length === 0) return null
    // Never the thing just used; the one before that is merely unlikely.
    // Barring both would leave a single legal choice and turn three objects
    // into a fixed circuit, which is the pattern this is trying to avoid.
    const fresh = pool.filter((p) => p.id !== target?.id && p.objectId !== recent[0])
    const from = fresh.length > 0 ? fresh : pool
    const weights = from.map((p) => {
      // A favourite is worth crossing the room for, which is a statement
      // about distance and not about desire — so it lengthens the scale
      // rather than multiplying the result. Multiplying was not enough:
      // YOMI's whole character is being interested in the locked door at the
      // far end, and over fifteen minutes it never once went, because a
      // preference three times as strong still loses to a discount five times
      // as steep. It keeps a small multiplier as well, so a favourite that is
      // equally close still wins.
      const liked = p.objectId !== undefined && profile.favours.includes(p.objectId)
      const near = 1 / (1 + Math.hypot(p.x - x, p.y - y) / (liked ? 1100 : 420))
      const stale = p.objectId !== undefined && p.objectId === recent[1] ? 0.35 : 1
      return near * (liked ? 1.6 : 1) * stale
    })
    const total = weights.reduce((a, w) => a + w, 0)
    let choice = rng() * total
    for (let i = 0; i < from.length; i++) {
      choice -= weights[i]!
      if (choice <= 0) return from[i]!
    }
    return from[from.length - 1] ?? null
  }

  /**
   * Keep the feet on the painted boards whatever the steering asks for.
   *
   * The band is read from the graph; the ends are read from the waypoints,
   * because the floor is painted and its edges are wherever the artist put
   * the furniture. Being pushed out of somebody's way is not a reason to end
   * up standing in the wall.
   */
  const FLOOR_ENDS = graph.points.reduce(
    (r, p) => ({ min: Math.min(r.min, p.x), max: Math.max(r.max, p.x) }),
    { min: Infinity, max: -Infinity })
  const clampFloor = (): void => {
    // Leaving or arriving, the walk continues past the last waypoint to the
    // edge of the plate; the rest of the time it stops at the furniture.
    const slack = exiting || entering ? EDGE : 0
    x = Math.min(FLOOR_ENDS.max + slack, Math.max(FLOOR_ENDS.min - slack, x))
    y = Math.min(graph.floor.bottom, Math.max(graph.floor.top, y))
    // Never inside a box on the boards (PHASE E): the walk goes round behind
    // it, and being nudged out of somebody's way does not put a dokkaebi in
    // the radio either.
    const box = insideObstacle(graph.obstacles, x, y)
    if (box) y = box.behind
    for (const f of graph.fronts ?? []) if (x >= f.x0 && x <= f.x1 && y < f.front) y = f.front
  }

  /** Which edge is nearer, as somewhere to walk to. */
  const exitFor = (): Waypoint => {
    const left = x < (FLOOR_ENDS.min + FLOOR_ENDS.max) / 2
    return left
      ? { id: 'exit-left', x: FLOOR_ENDS.min - EDGE, y }
      : { id: 'exit-right', x: FLOOR_ENDS.max + EDGE, y }
  }

  // ── Small movements ──────────────────────────────────────────────────────
  /**
   * A tilt of the head, a sway, a hop: the difference between a figure that
   * is standing and a figure that is standing still. Done with the art's own
   * rotate/translate/scale so the anchoring transform is untouched.
   */
  const nudge = (kind: 'tilt' | 'sway' | 'hop', ms: number): void => {
    if (motion.reduced) return
    art.classList.remove('is-tilt', 'is-sway', 'is-hop')
    void art.offsetWidth
    art.classList.add(`is-${kind}`)
    crowd?.startFidget(id)
    if (fidgetTimer) clearTimeout(fidgetTimer)
    fidgetTimer = setTimeout(() => {
      art.classList.remove(`is-${kind}`)
      crowd?.endFidget(id)
      fidgetTimer = null
    }, ms)
  }

  /** A few sparks over the head: the visitor touched it. */
  const sparkle = (): void => {
    if (motion.reduced) return
    const n = 2 + Math.floor(rng() * 3)
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span')
      s.className = 'npc__spark'
      s.textContent = rng() < 0.5 ? '✦' : '♥'
      s.style.setProperty('--dx', `${Math.round((rng() - 0.5) * 70)}px`)
      s.style.setProperty('--delay', `${Math.round(i * 90)}ms`)
      s.style.transform =
        `translate3d(${Math.round(x)}px, ${Math.round(y - frameHeight * 0.92)}px, 0) translate(-50%, -100%)`
      room.append(s)
      setTimeout(() => s.remove(), 1400)
    }
  }

  /** What a standing dokkaebi does with a spare few seconds. */
  const fidget = (): void => {
    if (!crowd?.mayFidget(id) && crowd) return
    // Less often than it was (4–10s): a figure that is always doing a small
    // thing is a figure performing, not one getting on with its day.
    fidgetAt = 7000 + rng() * 9000
    const seated = state === 'SIT'
    // Facing its job, so the visitor is looking at the back of its head. The
    // only fidget worth having here is the one that turns it round.
    const turnedAway = (state === 'WORK' && workDir === 'back')
      || (state === 'INTERACT' && direction === 'back')
    // No wave and no look-about addressed to nobody (PHASE E): those are
    // gestures, and a gesture needs somebody or something to be for. A wave
    // is for the visitor or for one of the crew; looking about is a step of
    // a job — searching the shelf, checking the floor by the bench.
    const kinds: readonly (readonly ['tilt' | 'sway' | 'hop' | 'wave' | 'peek' | 'glance' | 'turn', number])[] =
      turnedAway
        ? [['turn', 5], ['tilt', 2], ['sway', 2]]
        : seated
          ? [['tilt', 4], ['sway', 3]]
          : [['tilt', 3], ['sway', 3], ['hop', 1], ['glance', 3]]
    // 임레븐 standing about: now and then, a long cat stretch.
    if (id === 'reven' && state === 'IDLE' && !motion.reduced && rng() < 0.35 && playCat('stretch')) {
      go('REACT', 1300)
      return
    }
    const kind = pick(kinds)
    if (kind === 'turn') {
      // Over the shoulder and back to it. Long enough to be read as a face
      // and short enough that the job it walked over for still looks like a
      // job rather than an excuse to stand about.
      facingHold = 700 + rng() * 700
      nudge('tilt', 900)
    } else if (kind === 'tilt') nudge('tilt', 1000)
    else if (kind === 'sway') nudge('sway', 1500)
    else if (kind === 'hop') nudge('hop', 560)
    else if (state !== 'IDLE') nudge('tilt', 1000)
    else if (kind === 'wave') {
      pose('wave', 'front')
      go('LOOK', waveMs)
    } else if (kind === 'peek') {
      go('LOOK', lookMs)
    } else {
      // Look over at whoever is nearest. Real left and right frames, so a
      // real turn — and then back, so it is a glance and not a stare.
      const who = crowd?.nearest(id, x, y, 900)
      if (!who) {
        nudge('tilt', 1000)
        return
      }
      lookAt = { x: who.at.x, y: who.at.y }
      go('LOOK', 1400 + rng() * 800)
    }
  }

  /**
   * The next step of the job in hand. Steps whose place does not exist here
   * or is taken are passed over; a job with nothing left is over. False when
   * there was nothing to do.
   */
  const nextStep = (): boolean => {
    while (plan.length) {
      const action = resolveStep(graph, plan.shift()!, planContext(), rng)
      if (!action) continue
      if (action.kind === 'go' || action.kind === 'sit') {
        const p = action.kind === 'go' ? action.point : action.seat
        sitAt = action.kind === 'sit' ? action.seat : null
        target = action.kind === 'go' ? action.point : { id: p.id, x: p.x, y: p.y }
        if (crowd) {
          crowd.claim(p.id, id)
          booked = p.id
        }
        beginWalk()
        return true
      }
      if (action.kind === 'pause') {
        pose('idle')
        go('IDLE', action.ms)
        return true
      }
      if (action.kind === 'search') {
        // Looking round for something: the front-facing look cycle, played
        // through about one and a half times.
        lookAt = null
        go('LOOK', lookMs * 1.6)
        return true
      }
      lookAt = action.at
      go('LOOK', 1600 + rng() * 1200)
      return true
    }
    endRoutine()
    return false
  }

  /**
   * Take on a job. Its first place is where it starts from and where it comes
   * back to; standing there already, that step is simply done.
   */
  const startRoutine = (): boolean => {
    const r = chooseRoutine(graph, routines, lastRoutine, rng)
    if (!r) return false
    plan = [...r.steps]
    lastRoutine = r.id
    setRoutine(r.id)
    origin = null
    const first = resolveStep(graph, plan[0]!, planContext(), rng)
    if (first && (first.kind === 'go' || first.kind === 'sit')) {
      const p = first.kind === 'go' ? first.point : first.seat
      origin = { kind: first.kind === 'go' ? 'point' : 'sit', id: p.id }
      if (Math.hypot(p.x - x, p.y - y) < 60) plan.shift()
    }
    return nextStep()
  }

  /** Done stepping aside: back to the picture of what it was doing. */
  const endAside = (): void => {
    if (!aside) return
    const a = aside
    aside = null
    delete el.dataset['aside']
    crowd?.endAside(id)
    pose(a.action, a.dir)
    place()
  }
  /** No one else standing (or stepping) on this patch. */
  const clearAt = (p: { x: number; y: number }, r = 0.8): boolean => {
    if (!crowd) return true
    const space = crowd.personalSpace
    for (const other of crowd.around(p.x, p.y, space * 1.2)) {
      if (other.id === id || crowd.isWalking(other.id)) continue
      if (Math.abs(other.at.x - p.x) < space * r && Math.abs(other.at.y - p.y) < space * 0.6) return false
    }
    return true
  }
  const stepAside = (dt: number): void => {
    const a = aside!
    const walker = crowd?.member(a.for) ?? null
    const goneBy = !walker || !crowd?.isWalking(a.for)
      || (walker.at.x - a.home.x) * a.from > (crowd?.personalSpace ?? 136) * 0.75
    const toward = (p: { x: number; y: number }): boolean => {
      const dx = p.x - x
      const dy = p.y - y
      const d = Math.hypot(dx, dy)
      const m = (graph.speed * 0.8 * dt) / 1000
      if (d <= m) {
        x = p.x
        y = p.y
        place()
        return true
      }
      x += (dx / d) * m
      y += (dy / d) * m
      pose('walk', faceFor(dx, dy * 3))
      place()
      return false
    }
    a.t += dt
    if (a.phase === 'out') {
      // Out of the way; if the walker is past before it got there, straight back.
      if (toward(a.to) || goneBy) {
        a.phase = goneBy ? 'back' : 'wait'
        a.t = 0
        // Turned to watch them by.
        if (!goneBy && walker) pose('idle', walker.at.x >= x ? 'right' : 'left')
      }
      return
    }
    if (a.phase === 'wait') {
      if (goneBy || a.t > 3500) {
        a.phase = 'back'
        a.t = 0
      }
      return
    }
    // Back to its place, if the place is still its own. Somebody else standing there now: stay
    // where it is. A job there (the desk, the fridge) waits a little for them to move off; still
    // there, it gives the job up — walking back into them is the one thing it never does.
    if (!clearAt(a.home)) {
      if (booked && a.t < 2500) return
      endAside()
      if (booked && (state === 'WORK' || state === 'INTERACT')) {
        unbook()
        target = null
        sitAt = null
        pose('idle', 'front')
        go('IDLE', 500 + rng() * 900)
      }
      return
    }
    if (toward(a.home)) endAside()
  }

  const step = (dt: number): void => {
    if (state === 'PAUSED' || state === 'AWAY') return
    // Stepping aside: the rest of what it is doing waits, clock and all (it is a moment, not a change).
    if (aside) {
      stepAside(dt)
      return
    }
    wait -= dt
    // Standing about is never standing still. Not while calm, though: a
    // figure fidgeting behind an open panel is a distraction.
    if (facingHold > 0) facingHold -= dt
    // 11-29: a turn that had to wait (TURN_HOLD) used to wait for the next pose() that named no
    // way to face, and a one-off "turn back to the room" might never get one — the figure kept
    // its back to the visitor, and on a phone the whole room could end up all backs. Made here,
    // on the frame it is allowed, whatever else is or is not asking.
    if (pendingDir && pendingDir !== direction && !catShowing && performance.now() - lastTurnAt >= TURN_HOLD) pose(showing, pendingDir)
    if (
      !calm && onscreen
      && (state === 'IDLE' || state === 'INTERACT' || state === 'SIT' || state === 'WORK')
    ) {
      fidgetAt -= dt
      if (fidgetAt <= 0) fidget()
    }

    // Standing too close to somebody is corrected while standing about, not
    // only while walking: two of them can end up shoulder to shoulder because
    // the other one arrived, and neither is going anywhere.
    //
    // Only while standing about. A dokkaebi at the fridge has that place
    // booked and nobody else can be there, so shuffling would only walk it
    // off the thing it came to use.
    if (shuffleCooldown > 0) shuffleCooldown -= dt
    if (crowd && (state === 'IDLE' || state === 'LOOK' || state === 'CHOOSE_TARGET')) {
      const sep = crowd.separation(id, x, y)
      if ((sep.x !== 0 || sep.y !== 0) && (shuffling || shuffleCooldown <= 0) && crowd.mayShuffle(id)) {
        // Brisk enough to be out of the way before a walker arrives. At 26
        // a second a dokkaebi took most of a second to clear its own width,
        // which is long enough to be photographed standing inside somebody.
        const shuffle = (44 * dt) / 1000
        const bx = x
        const by = y
        x += sep.x * shuffle
        y += sep.y * shuffle
        clampFloor()
        // Pushed but going nowhere (against the end of the boards, or a box):
        // stepping aside is not working, so it goes about its business
        // instead — the next errand takes it away. Never just standing in
        // somebody (11-22).
        shuffleStuck = Math.hypot(x - bx, y - by) < shuffle * 0.2 ? shuffleStuck + dt : 0
        if (shuffleStuck > 1200) {
          shuffleStuck = 0
          crowd.endShuffle(id)
          if (state === 'IDLE' || state === 'LOOK') wait = Math.min(wait, 200)
        }
        // On its feet (PHASE E): stepping aside, not gliding. A standing
        // figure that slides a body width with its legs still read as a
        // sticker being dragged — one watch had MOMO slide two hundred units.
        shuffling = true
        // The feet keep to the ground: frames at the rate it is moving.
        shuffleRate = Math.min(1, Math.hypot(sep.x, sep.y)) * 44 / pace
        // the way it starts stepping is the way it keeps stepping
        shuffleDir ??= faceFor(sep.x * 50, sep.y * 50)
        pose('walk', shuffleDir)
        place()
      } else if (shuffling) {
        shuffling = false
        shuffleDir = null
        shuffleCooldown = 700
        crowd.endShuffle(id)
        pose('idle')
      }
    } else if (shuffling) {
      shuffling = false
      shuffleDir = null
      shuffleCooldown = 700
      crowd?.endShuffle(id)
    }

    switch (state) {
      case 'SPAWN':
        // Already there when the visitor arrives, off to one side, doing
        // nothing. No entrance, because nobody makes an entrance at work.
        if (wait <= 0) go('IDLE', idleSpell())
        return

      case 'IDLE': {
        // Whatever it was facing when it stopped. Turning to the camera on
        // arrival is the tell that nobody is home behind the sprite.
        if (!shuffling) pose('idle', facingHold > 0 ? 'front' : undefined)
        if (calm) {
          wait = 500
          return
        }
        if (wait > 0) return
        // Still owed a trip that the budget held up. Take it now rather than
        // deciding again, or the errand never happens.
        if (waiting && target) {
          if (resuming) resumeWalk()
          else beginWalk()
          return
        }
        waiting = false
        resuming = false
        // No trip yet this visit — the first errand was let go before it set off (a hello, the
        // visitor, a place that went), or ended where it stood: what it decides now is a walk.
        if (firstTrip) owesErrand = true
        // Per idle spell, not per tick — this line is past the `wait` guard.
        // The crowd's budget and cooldowns do the real limiting; this only
        // decides which of them is the chatty one.
        say('idle', 0.08 * profile.talkative)

        // The job in hand, or a new one (PHASE E). The single errand below is
        // what is left over: wandering somewhere, or sitting down.
        if (plan.length && nextStep()) return
        if (!owesErrand && rng() < ROUTINE_SHARE && startRoutine()) return
        if (owesErrand && startRoutine()) {
          // (`state` as it is now: startRoutine has just moved it on.)
          const setOff = (state as NpcState) === 'WALK' || waiting
          if (setOff && target && inReach(target) && farEnough(target)) {
            owesErrand = false
            return
          }
          // A job that starts across the room is not a first trip (FIRST_REACH): it can come later.
          // Nor one at the very place it stands (12-11: MOMO, at its desk from the start, "walked" to
          // that desk in one frame and then worked there till 48 s).
          if (setOff) {
            unbook()
            target = null
            sitAt = null
            waiting = false
          }
          // 12-07: a job can begin where it already stands — looking round the shelf, a pause, the
          // bench it is at — and then the first errand was no trip at all. On a phone (a cast of
          // two) the room stood still for 28–40 s of a visit (measured, 12 loads): NUNU went from
          // the bench to the same bench. The first one is a walk; this job can come later.
          endRoutine()
          lookAt = null
        }
        // Somebody else is at the thing this one likes. Stand and look at it
        // rather than quietly going somewhere else: two dokkaebi both wanting
        // the fridge is the room having a moment, and the alternative — the
        // second one silently rerouting — is the room hiding one.
        const wanted = objectPoints(graph).filter(
          (p) => p.objectId !== undefined && profile.favours.includes(p.objectId))
        const held = wanted.length > 0 && crowd !== null
          && wanted.every((p) => !crowd.free(p.id, id))
        if (held && !owesErrand && rng() < 0.45) {
          lookAt = wanted[0]!
          say('idle', 0.6)
          go('LOOK', 2200 + rng() * 2200)
          return
        }
        // What to do next is the whole personality: the same machine, pulled
        // by different numbers per character (src/data/behaviour.ts).
        // A bench or a seat for a first trip is one in reach, or none: wandering is always in reach.
        const benches = objectPoints(graph).filter(
          (p) => p.kind === 'work' && p.objectId !== avoid
            && (!crowd || crowd.free(p.id, id)) && farEnough(p) && inReach(p))
        const seats = graph.sits.filter((p) => (!crowd || crowd.free(p.id, id)) && farEnough(p) && inReach(p))
        // No standing-and-looking-about here any more (PHASE E): looking
        // round is a step of a job now, not a thing to do instead of one.
        // Wandering is always available, so the weights never add to nothing.
        const t = lean()
        const next = pick<'wander' | 'work' | 'sit'>([
          ['wander', profile.wander * t.wander],
          ['work', benches.length ? profile.work * t.work : 0],
          ['sit', seats.length ? profile.sit * t.sit : 0],
        ])
        // Settled here for a seat or a bench (both already far enough, above); a wander settles it
        // in CHOOSE_TARGET, once a place far enough away has been found.
        if (next !== 'wander') owesErrand = false
        if (next === 'sit') {
          // Nearest decent seat, not best seat anywhere. Choosing by comfort
          // alone had NUNU — the one whose whole character is being unhurried
          // — crossing the entire room to sit down, and walking further in
          // half an hour than anybody else.
          sitAt = pick(seats.map((p) =>
            [p, p.weight / (1 + Math.hypot(p.x - x, p.y - y) / 500)] as const))
          target = { id: sitAt.id, x: sitAt.x, y: sitAt.y }
          if (crowd) {
            crowd.claim(sitAt.id, id)
            booked = sitAt.id
          }
          beginWalk()
          return
        }
        if (next === 'work' && benches.length) {
          // Prefer the bench this one likes, then whichever is nearest free.
          const liked = benches.filter((p) => profile.favours.includes(p.objectId!))
          const from = liked.length ? liked : benches
          target = from.reduce((a, b) =>
            Math.hypot(a.x - x, a.y - y) <= Math.hypot(b.x - x, b.y - y) ? a : b)
          if (crowd) {
            crowd.claim(target.id, id)
            booked = target.id
          }
          beginWalk()
          return
        }
        sitAt = null
        go('CHOOSE_TARGET')
        return
      }

      case 'LOOK':
        if (shuffling) {
          // Stepping aside first; the look resumes when it has.
        } else if (lookAt) {
          // Watching something across the room rather than glancing round
          // it. The glance animation is front-only, and a dokkaebi looking
          // at the fridge has to be facing the fridge, so this uses the
          // standing frames — which exist in all four directions — and lets
          // the direction carry it.
          pose('idle', faceFor(lookAt.x - x, lookAt.y - y))
        } else {
          pose('look', 'front')
        }
        if (wait <= 0) {
          lookAt = null
          go('IDLE', idleSpell())
        }
        return

      case 'WORK':
        pose('work', facingHold > 0 ? 'front' : workDir)
        if (wait <= 0) {
          say('work', 0.35)
          unbook()
          // Turn round when the job is done. Work faces the wall, and an idle
          // that inherits that facing leaves a dokkaebi with its nose to the
          // bench for the whole of the pause afterwards — which over twenty
          // minutes is most of what the visitor sees of it.
          pose('idle', 'front')
          go('IDLE', idleSpell())
        }
        return

      case 'SIT':
        if (!sitLikeACat()) pose('sit', sitAt?.facing ?? 'front')
        if (wait <= 0) {
          say('sit', 0.3)
          unbook()
          sitAt = null
          go('IDLE', idleSpell())
        }
        return

      case 'GREET':
        // Turned toward whoever it met. Kept turned toward them: the other
        // one is being separated at the same time, and a dokkaebi that goes
        // on addressing the spot where somebody used to be is worse than one
        // that never looked up. Only an actual change of direction restarts
        // the animation, so this is a turn and not a stutter.
        if (partner && direction !== 'front') {
          const dx = partner.at.x - x
          pose('look', dx >= 0 ? 'right' : 'left')
        }
        if (wait <= 0) {
          partner = null
          // Back to wherever it was going, if it was going anywhere. Still in line for a gap (it
          // never set off): back in line, where it was — not straight onto the floor past the queue.
          if (target && waiting && !resuming) {
            go('IDLE', 0)
          } else if (target) {
            resumeWalk()
          } else {
            pose('idle', 'front')
            go('IDLE', idleSpell())
          }
        }
        return

      case 'REACT':
        // Looked up at whoever touched it. Waving is a maybe, not a reflex.
        if (wait <= 0) {
          if (back) {
            // Back to the bench, the rug, the fridge: a startle or a hello
            // is a moment, not a change of plan. A walk carries on to where
            // it was going (PHASE E).
            const b = back
            back = null
            if (b.state === 'WALK') {
              if (target) resumeWalk()
              else go('IDLE', idleSpell())
            } else {
              pose(b.action, b.dir)
              go(b.state, b.wait)
            }
          } else {
            go('IDLE', idleSpell())
          }
        }
        return

      case 'GLANCE':
        // Stopped mid-walk. The errand is still on; carry on when the moment
        // has passed, once there is room on the floor (resumeWalk).
        if (wait <= 0) {
          if (target) resumeWalk()
          else go('IDLE', idleSpell())
        }
        return

      case 'CHOOSE_TARGET': {
        const next = chooseTarget()
        if (!next) {
          go('IDLE', idleSpell())
          return
        }
        owesErrand = false
        target = next
        // Every waypoint, not only the ones in front of something. A patch of
        // floor is as bookable as a fridge door and for the same reason: two
        // dokkaebi walking to the same one arrive in the same place and merge
        // into a single animal with too many legs. Only the object points
        // were booked, which is why they never collided at the fridge and
        // regularly did in the middle of the room.
        if (crowd) {
          crowd.claim(next.id, id)
          booked = next.id
        }
        beginWalk()
        return
      }

      case 'WALK': {
        if (!target) {
          crowd?.endWalk(id)
          go('IDLE', idleSpell())
          return
        }
        const dx = target.x - x
        const dy = target.y - y
        const distance = Math.hypot(dx, dy)
        if (distance <= ARRIVED) {
          x = target.x
          y = target.y
          crowd?.endWalk(id)
          entering = false
          glancedAt = null
          place()
          if (exiting) {
            // Off the edge. Still one of the crew, just not in the room.
            exiting = false
            away = true
            el.classList.add('is-away')
            crowd?.leave(id)
            unbook()
            target = null
            // Standing, not frozen mid-stride, for whenever it is next seen.
            pose('idle', 'front')
            go('AWAY')
            place()
            return
          }
          if (sitAt) {
            pose('sit', sitAt.facing)
            go('SIT', between(sitFor))
          } else if (target.kind === 'work') {
            recent = [target.objectId!, ...recent].slice(0, 2)
            workDir = target.facing === 'front' ? 'front' : 'back'
            pose('work', workDir)
            go('WORK', between(workFor))
          } else if (target.objectId) {
            recent = [target.objectId, ...recent].slice(0, 2)
            // Everything worth using is against the back wall; the parcel on
            // the floor is looked at sideways, and arrived at with a hop.
            pose('idle', target.facing ?? 'front')
            if (target.objectId === 'parcel') nudge('hop', 560)
            go('INTERACT', between(target.kind === 'watch' ? WATCH_MS : INTERACT_MS))
          } else {
            unbook()
            // Arrived somewhere with nothing to look at. Turn back to the
            // room if the walk left it facing the wall: the back lane runs
            // along the tool wall, and a dokkaebi that walks up to it and
            // then stands there with its back to you spent a quarter of one
            // watch looking like it was sulking.
            if (direction === 'back') pose('idle', 'front')
            go('IDLE', idleSpell())
          }
          return
        }
        // Two of them wanting the same gap is not worth modelling as a
        // negotiation. Give up on the errand and find another; from outside
        // that is indistinguishable from changing your mind. Progress is
        // getting nearer the target at a real rate, not moving at all — nor
        // creeping a few units a second behind somebody who will not move
        // (walkPatience, src/systems/routine.ts).
        const patience = walkPatience({ stuck, nearest }, distance, dt, pace)
        stuck = patience.stuck
        nearest = patience.nearest
        // 12-11: or nearly there, and somebody is standing right where it was going. Asking them
        // to step aside would only have them come back into it; it changes its mind, at once.
        const taken = crowd && !exiting && !entering && distance < crowd.personalSpace * 1.6
          && crowd.inTheWay(id, x, y, target)?.atTarget
        if (stuck > STUCK_MS || taken) {
          unbook()
          target = null
          sitAt = null
          stayAfterAll()
          crowd?.endWalk(id)
          go('IDLE', 600 + rng() * 1400)
          return
        }
        if (crowd && !exiting && !entering) {
          // Somebody coming the other way on the same stretch: the two keep
          // walking and pass, one a little nearer the front and one a little
          // further back, so one is plainly in front of the other as they go
          // by. Standing still to let them through (what this was) left them
          // walking straight through each other a second later (11-22).
          const on = crowd.oncoming(id, x, y, Math.sign(dx))
          // Not on the last stretch: a lane there would keep it from ever
          // reaching a place right beside the one it is passing.
          if (on && laneY === null && Math.abs(target.x - x) > crowd.laneWidth * 2) {
            const want = crowd.laneWidth
            // Whoever is already nearer the front takes the front; a tie is
            // settled by name, so the two never pick the same side.
            const front = y > on.y || (y === on.y && id < on.id)
            const roomFront = graph.floor.bottom - 6 - y
            const roomBack = y - graph.floor.top - 6
            const toFront = front ? roomFront >= want * 0.6 || roomBack < want * 0.6 : roomBack < want * 0.6 && roomFront >= want * 0.6
            laneY = toFront ? Math.min(graph.floor.bottom - 6, y + want) : Math.max(graph.floor.top + 6, y - want)
          } else if (!on && laneY !== null && !passing) {
            laneY = null
          }
          // 12-11: somebody standing (or sitting, or slower the same way) on the line ahead. Go
          // round them, in front or behind, plainly at another depth; where there is no room for
          // that, or the place it is going to is right beside them, or going round is getting
          // nowhere, ask them to step aside. Walking into their back and shuffling there until
          // the errand was given up (3.8 s, ~9 times a visit-minute and a half) is what this was.
          if (passing) {
            const m = crowd.member(passing)
            // By them, or on the last stretch to its place (a lane there would hold it off the place
            // for good): back to its own way.
            if (!m || (m.at.x - x) * Math.sign(dx) < -crowd.personalSpace * 0.7 || Math.abs(m.at.y - y) > crowd.personalSpace * 1.6
              || Math.abs(target.x - x) < crowd.personalSpace * 0.5) {
              if (laneY !== null) wentRound = passing
              passing = null
              askedAside = false
              if (!on) laneY = null
            } else if (!askedAside && stuck > 700) {
              askedAside = true
              m.makeWay?.(member)
            }
          }
          if (!on && !passing) {
            const way = crowd.inTheWay(id, x, y, target)
            if (way && !way.atTarget) {
              const m = way.member
              const want = crowd.passDepth
              const front = m.at.y + want
              const back = m.at.y - want
              const okFront = front <= graph.floor.bottom - 6
              const okBack = back >= graph.floor.top + 6
              // The side nearer where it is going, else whichever there is room on.
              const preferFront = target.y >= m.at.y
              const lane = wentRound === m.id ? null
                : preferFront ? (okFront ? front : okBack ? back : null)
                  : (okBack ? back : okFront ? front : null)
              passing = m.id
              askedAside = false
              if (lane !== null) laneY = lane
              else {
                askedAside = true
                m.makeWay?.(member)
              }
            }
          }
          // Passing somebody sitting down: a glance, once per walk. People
          // look at people eating.
          const near = crowd.nearest(id, x, y, 150)
          if (near?.seated && glancedAt !== near.id) {
            glancedAt = near.id
            pose('idle', near.at.x >= x ? 'right' : 'left')
            nudge('tilt', 900)
            go('GLANCE', 900)
            return
          }
        }
        const sep = crowd?.separation(id, x, y) ?? { x: 0, y: 0, slow: 1 }
        // Passing somebody coming the other way is done at walking pace: slowing
        // down beside them only made the moment they cover each other longer.
        paceScale = laneY !== null ? 1 : sep.slow
        const full = (pace * dt) / 1000
        const move = full * paceScale
        // Round behind the radio or the parcel rather than through it (PHASE
        // E): the next corner of the way, which is the target itself when
        // nothing stands between.
        const route = detour(graph.obstacles, { x, y }, target)
        // Passing somebody: the same way on, in a lane a little in front of
        // or behind them, until they are by.
        // Going round somebody: into the lane within about a body width, not over the whole stretch.
        const aim = laneY === null ? route
          : passing ? { x: x + Math.sign(route.x - x) * Math.min(Math.abs(route.x - x), crowd?.personalSpace ?? 136), y: laneY }
            : { x: route.x, y: laneY }
        const ax = aim.x - x
        const ay = aim.y - y
        const ratio = Math.min(1, move / Math.max(Math.hypot(ax, ay), 0.001))
        // Steering, not collision: the push bends the path around the other
        // one instead of stopping dead at it, and two of them meeting in the
        // middle of the floor drift past each other the way people do.
        //
        // The push is scaled by the full pace, not the slowed one. Slowing
        // down is what happens when they are too close, so tying the strength
        // of the correction to it made the correction weakest exactly when it
        // was most needed, and they went on closing.
        const fromX = x
        x += ax * ratio + sep.x * full * 1.1
        y += ay * ratio + sep.y * full * 1.1
        clampFloor()
        // Face the way the feet actually go. When the push from somebody
        // close is stronger than the walk, the body moves the other way —
        // facing the destination then was a moonwalk (11-22: REVEN, 32 of
        // 320 samples in the new room).
        // Only when it has gone on for a moment: turning on every frame the
        // push wins is a flicker, not a turn.
        const moved = x - fromX
        backwards = Math.sign(moved) !== Math.sign(ax) && Math.abs(moved) > move * 0.35 ? backwards + dt : 0
        const hx = backwards > 300 ? moved : ax
        facingRight = hx >= 0
        // Stepping into a passing lane is a step sideways, not a turn to the
        // wall: the walk keeps facing the way it is going.
        pose('walk', faceFor(hx, laneY !== null ? 0 : ay))
        place()
        strideAcc += move
        if (strideAcc >= STEP_UNITS) {
          strideAcc -= STEP_UNITS
          if (opts.onStep && !away) opts.onStep(onscreen && !exiting && !entering)
        }
        return
      }

      case 'INTERACT':
        // Standing at the thing, facing it. There is no work animation to
        // play, so it breathes there, which is what a person mostly does.
        pose('idle', facingHold > 0 ? 'front' : undefined)
        if (wait <= 0) {
          unbook()
          // Done with it: turn back to the room. Holding the wall-facing pose
          // through the idle afterwards left it nose-to-wall 56% of a
          // twenty-minute watch, which reads as a fault rather than a mood.
          if (direction === 'back') pose('idle', 'front')
          go('IDLE', idleSpell())
        }
        return
    }
  }

  // ── Start ────────────────────────────────────────────────────────────────
  // Where this one already was. Dokkaebi found in the places they belong have
  // lived here; dokkaebi that appear together and disperse have just arrived.
  //
  // The named home is a landscape place — the fridge, the bench, in front of
  // the television — and the portrait room has none of those, being the upper
  // half of the workshop with a wall between it and the rest. So the fallback
  // hands out a different waypoint to each of them rather than putting them
  // all on the same one, which is what a shared default would do.
  const homePoint = graph.points.find((p) => p.id === profile.home) ?? null
  const homeSeat = graph.sits.find((p) => p.id === profile.home) ?? null
  // The fallback skips places somebody already holds: in a room without
  // this one's home, the next waypoint along was POKO's bench, and REVEN
  // came to life standing exactly on POKO (11-22 room check).
  const fallbackHome = (): Waypoint => {
    const n = graph.points.length
    const from = opts.order ?? 0
    for (let k = 0; k < n; k++) {
      const p = graph.points[(from + k) % n]!
      if (!crowd || crowd.free(p.id, id)) return p
    }
    return graph.points[from % n]!
  }
  const home = pointNamed(graph, profile.home) ?? fallbackHome()

  /**
   * Found where it lives, already doing what it does there: at the bench
   * working, on the rug sitting, at the fridge with the door open. Not
   * standing on its mark waiting for the scene to start.
   */
  const settleAtHome = (): void => {
    x = home.x
    y = home.y
    /**
     * How long the first spell lasts.
     *
     * A fraction of a normal one, and never more than nine seconds. Found
     * mid-job is the right first impression; found mid-job and still there
     * half a minute later is a photograph of a job. Measured on a phone,
     * where the cast is two, the room went as long as forty-eight seconds
     * before anybody took a step — RUKI can sit for thirty-two, and then it
     * is somebody's turn to stand about for ten and think about it.
     *
     * The slice is the character's own phase, so they do not all finish
     * together and leave the room empty at the same moment.
     */
    const opening = (range: { min: number; max: number }): number =>
      // 2.0: at most five seconds — the room the visitor walks into is busy.
      Math.min(5000, Math.round(between(range) * (0.18 + (opts.phase ?? 0) * 0.25)))
    if (homeSeat && (!crowd || crowd.free(homeSeat.id, id))) {
      sitAt = homeSeat
      if (crowd) {
        crowd.claim(homeSeat.id, id)
        booked = homeSeat.id
      }
      pose('sit', homeSeat.facing)
      go('SIT', opening(sitFor))
    } else if (homePoint?.kind === 'work' && (!crowd || crowd.free(homePoint.id, id))) {
      target = homePoint
      if (crowd) {
        crowd.claim(homePoint.id, id)
        booked = homePoint.id
      }
      recent = [homePoint.objectId!, ...recent].slice(0, 2)
      workDir = homePoint.facing === 'front' ? 'front' : 'back'
      pose('work', workDir)
      go('WORK', opening(workFor))
    } else if (homePoint?.objectId && (!crowd || crowd.free(homePoint.id, id))) {
      target = homePoint
      if (crowd) {
        crowd.claim(homePoint.id, id)
        booked = homePoint.id
      }
      pose('idle', homePoint.facing ?? 'front')
      go('INTERACT', opening(homePoint.kind === 'watch' ? WATCH_MS : INTERACT_MS))
    } else {
      // 12-11: its home is taken — REVEN's cushion is half a body from the shelf, where RUKI starts —
      // so not on top of whoever is there (they stood in each other for the first 2–3 s of a visit):
      // the nearest place on the floor that is free.
      if (crowd && !clearAt({ x, y })) {
        const spot = graph.points
          .filter((p) => crowd.free(p.id, id) && clearAt(p))
          .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0]
        if (spot) {
          x = spot.x
          y = spot.y
        }
      }
      pose('idle', rng() < 0.5 ? 'front' : 'left')
      // Staggered, so they do not all come to life on the same frame.
      go('SPAWN', 600 + rng() * 3400)
    }
    place()
  }

  // Standing still is what a visitor sees first, so those frames are fetched
  // now and the walk follows once the room has finished arriving. Loading all
  // 48 up front delays the room; loading a walk frame when it is already due
  // on screen leaves a hole where the dokkaebi was.
  const warm: ReturnType<typeof setTimeout>[] = []
  let gone = false
  if (sprites) {
    // Queued behind whoever is ahead in the crew, so five characters do not
    // ask for everything at once and leave the room waiting on its own
    // background. The order is arbitrary; the spacing is the point.
    const slot = opts.order ?? 0
    const start = (): void => {
      if (gone) return
      // Standing is what a visitor sees first.
      warm.push(setTimeout(() => preloadFrames(idleFrames(sprites)), slot * 140))
      // Then the two directions this room actually walks in: the floor is a
      // strip, so front and back walking barely happens.
      warm.push(setTimeout(() => {
        preloadFrames([...sprites.walk.left.frames, ...sprites.walk.right.frames])
      }, 2000 + slot * 500))
      // The rest last, long after the room has settled.
      warm.push(setTimeout(() => preloadFrames(allFrames(sprites)), 9000 + slot * 1800))
    }
    // The room first. Its plate is the thing the visitor is waiting for, and
    // the frames used to be fetched beside it at the same priority.
    if (opts.ready) void opts.ready.then(start, start)
    else start()
  }

  // Reduced motion still gets somebody in the room — standing, not pacing.
  const still = motion.reduced

  /**
   * The room under reduced motion (PHASE E). Nobody walks, nothing slides or
   * hops, no frame cycles — but the crew are not statues either: now and
   * then one looks up from the bench or the cushion for a few seconds, a
   * change of picture rather than a movement, and a touch is answered and
   * then put back. The first look-up waits a good while, so the room is
   * simply quiet when the visitor arrives.
   */
  let stillAt = 18_000 + rng() * 22_000
  let stillBack: { action: SpriteAction; dir: SpriteDirection } | null = null
  const stillStep = (dt: number): void => {
    if (state === 'PAUSED' || state === 'AWAY') return
    wait -= dt
    if (state === 'REACT' || state === 'GREET' || state === 'GLANCE') {
      if (wait > 0) return
      const b = back
      back = null
      partner = null
      if (b && b.state !== 'WALK') {
        pose(b.action, b.dir)
        go(b.state, Infinity)
      } else {
        pose('idle', direction === 'back' ? 'front' : direction)
        go('IDLE', Infinity)
      }
      return
    }
    if (calm) return
    stillAt -= dt
    if (stillAt > 0) return
    if (stillBack) {
      pose(stillBack.action, stillBack.dir)
      stillBack = null
      stillAt = 24_000 + rng() * 30_000
      return
    }
    stillBack = { action: showing, dir: direction }
    // Work and sit have front frames; anything else looks up standing.
    pose(showing === 'work' ? 'work' : showing === 'sit' ? 'sit' : 'idle', 'front')
    stillAt = 3000 + rng() * 2500
  }

  let renew = 0
  const off = ticker.subscribe((info) => {
    // The ticker is already gated on visibility, so a hidden tab costs
    // nothing and time does not pile up into a teleport on return.
    const dt = Math.min(info.delta, 64)
    if (still) {
      stillStep(dt)
      return
    }
    step(dt)
    // A place is held for as long as this one is actually at it (or on the
    // way). Bookings expire after 45 s so an interrupted errand cannot hold a
    // place forever — but a long stint at the bench outlived its booking, and
    // another walked up and stood in exactly the same spot (11-22 room check:
    // POKO and REVEN merged at workbench-a). Renewed every few seconds.
    renew += dt
    if (renew > 4000) {
      renew = 0
      if (booked && crowd) crowd.claim(booked, id)
    }
    // The walk is the one animation tied to the floor, so it is the one that
    // has to slow down when the feet do.
    if (onscreen) animator?.step(state === 'WALK' ? dt * paceScale : shuffling ? dt * shuffleRate : dt)
  }, 30)

  let resume: ReturnType<typeof setTimeout> | null = null
  let pokeReset: ReturnType<typeof setTimeout> | null = null
  /** Not ready to be touched again until this. Wall-clock, like the click. */
  let pokeReady = 0
  const onHit = (e: Event): void => {
    e.preventDefault()
    e.stopPropagation()
    // Already reacting to the visitor: let the wave finish rather than
    // restarting it under a fast hand, which turns a greeting into a
    // stutter. `mayInterrupt` cannot do this on its own — REACT is the top
    // priority and equal priorities are allowed to cut in, which is exactly
    // what makes a second click restart the first one's animation. The gap
    // is the reaction plus a beat, and it is the visitor's alone: a glance
    // the room arranged (glanceAt) sets nothing here, so a click always
    // wins against the room.
    if (Date.now() < pokeReady) return
    if (!mayInterrupt('REACT')) return
    if (resume) clearTimeout(resume)
    // Stop where it is and look up — then carry on (PHASE E). The touch
    // used to throw away the errand, the seat and the job, so a dokkaebi
    // touched on its way to the bench never got there. Now it remembers:
    // the walk goes on, the bench, the seat, the fridge are gone back to
    // for what was left of them, and the rest of the job follows.
    const walkingOn = state === 'WALK' && target !== null && !exiting && !entering
    back = walkingOn
      ? { state: 'WALK', wait: 0, action: 'walk', dir: direction }
      : state === 'WORK'
        ? { state, wait, action: 'work', dir: workDir }
        : state === 'SIT'
          ? { state, wait, action: 'sit', dir: sitAt?.facing ?? 'front' }
          : state === 'INTERACT'
            ? { state, wait, action: 'idle', dir: direction }
            : null
    // Under reduced motion it goes back to exactly the picture it was
    // showing, whatever it was doing: nothing else will change it back.
    if (!back && still) back = { state: state === 'SPAWN' ? 'IDLE' : state, wait: 0, action: showing, dir: direction }
    if (!back) {
      unbook()
      target = null
      sitAt = null
    }
    partner = null
    stayAfterAll()
    crowd?.endWalk(id)
    pokes += 1
    if (pokeReset) clearTimeout(pokeReset)
    pokeReset = setTimeout(() => {
      pokes = 0
      pokeReset = null
    }, 9000)
    // Pleased, not alarmed: a wave, a tilt of the head or a little hop, and
    // a few sparks. Never a stare at the visitor. The first poke gets the
    // character's own reaction; poke it again and it runs out of ways to be
    // surprised, which is also true of people.
    const wave = pokes === 1
      ? rng() < profile.waveChance + 0.25
      : pokes === 2 && rng() < profile.waveChance * 0.5
    if (wave) {
      pose('wave', 'front')
    } else {
      pose('idle', 'front')
      nudge(rng() < 0.5 ? 'hop' : 'tilt', 900)
    }
    sparkle()
    const hold = (wave ? waveMs + 600 : 1300) * (1 + profile.stubborn * 0.3)
    pokeReady = Date.now() + hold + POKE_GAP
    go('REACT', hold)
    say('touched', pokes === 1 ? 0.55 : 0.25)
    if (hit) opts.onTouch?.(character, hit)
    resume = setTimeout(() => {
      resume = null
    }, 2200)
  }
  hit?.addEventListener('click', onHit)

  const member: CrowdMember = {
    id,
    social: profile.social,
    get at(): { x: number; y: number } {
      return { x, y }
    },
    get radius(): number {
      // Sitting takes less floor than standing, and reads as less: a
      // dokkaebi on the rug is a low shape you walk round rather than a
      // silhouette you have to clear.
      // Except the cat: REVEN sitting is REVEN loafing or asleep, stretched
      // out longer than it stands — the one who sits down beside the
      // cushion was standing in the cat (11-22 room check).
      if (state === 'SIT') return id === 'reven' ? 1.2 : 0.8
      return 1
    },
    get seated(): boolean {
      return state === 'SIT'
    },
    get heading(): number {
      if (state !== 'WALK' || !target) return 0
      return Math.sign(target.x - x)
    },
    get passing(): boolean {
      // On an errand of its own, in the room, and not on its way on or off
      // the plate — those two are the stage's business and must not be
      // interrupted by small talk.
      return state === 'WALK' && !away && !calm && target !== null && !exiting && !entering
    },
    get busy(): boolean {
      // Free to be spoken to only when it is standing about. Interrupting a
      // job for small talk is what makes an office look like a party.
      return aside !== null || !(state === 'IDLE' || state === 'LOOK')
    },
    get stepping(): boolean {
      return aside !== null
    },
    makeWay(walker: CrowdMember): boolean {
      if (aside || still || away || exiting || entering || calm || !crowd) return false
      // On its feet and not in anybody's hands: standing about, looking, saying hello, at a job or
      // a thing. Sitting down is gone round, not got up from.
      if (!(state === 'IDLE' || state === 'LOOK' || state === 'GREET' || state === 'WORK' || state === 'INTERACT' || state === 'CHOOSE_TARGET')) return false
      if (!crowd.mayStepAside(id)) return false
      // Away from the walker's depth, a lane's depth; the other way if the floor ends first, and not
      // into anybody else.
      const want = crowd.passDepth
      const away1 = walker.at.y <= y ? 1 : -1
      const pick = [away1, -away1].map((s) => ({ x, y: Math.min(graph.floor.bottom - 6, Math.max(graph.floor.top + 6, y + s * want)) }))
        .find((p) => Math.abs(p.y - walker.at.y) >= want * 0.8 && clearAt(p, 0.7))
      if (!pick) return false
      aside = {
        for: walker.id,
        home: { x, y },
        to: pick,
        from: Math.sign(x - walker.at.x) || 1,
        phase: 'out',
        t: 0,
        action: showing,
        dir: direction,
      }
      el.dataset['aside'] = walker.id
      crowd.startAside(id)
      return true
    },
    greet(other: CrowdMember): void {
      if (!mayInterrupt('GREET')) return
      // Somebody stopping on their way past keeps the errand and the place
      // they had booked: they are saying hello, not changing their mind. The
      // GREET below hands the walk back when it ends. So does somebody standing
      // in line for a gap to set off (`waiting`). 12-11 (room logs, WebKit on an
      // iPhone): a hello threw NUNU's first errand away after 14 s in line, and
      // its place in line with it; the next job began at the PC it stood at, and
      // NUNU did not take a step for 49 s — the CI failure of crew-walk.spec.
      if (state !== 'WALK' && !waiting) {
        unbook()
        target = null
        sitAt = null
      }
      partner = other
      // Turn to them. Left and right are real frames, so this is a real turn.
      const dx = other.at.x - x
      const towards: SpriteDirection = Math.abs(dx) < 24 ? 'front' : dx >= 0 ? 'right' : 'left'
      // The eager ones wave; the quiet ones look over, which is still an
      // acknowledgement and is what quiet people actually do.
      const wave = rng() < profile.social * 0.8
      pose(wave ? 'wave' : 'look', wave ? 'front' : towards)
      go('GREET', GREET_MS)
      say('greet', profile.social)
    },
  }
  if (away) {
    // Not in the room yet. Off the left edge, invisible, not in anybody's
    // way; the stage brings it on when there is room for it.
    x = FLOOR_ENDS.min - EDGE
    y = (graph.floor.top + graph.floor.bottom) / 2
    el.classList.add('is-away')
    pose('idle', 'right')
    go('AWAY')
    place()
  } else {
    crowd?.join(member)
    settleAtHome()
  }

  log.debug('npc: mounted', id, portrait ? 'portrait' : 'landscape')

  return {
    id,
    get away(): boolean {
      return away
    },
    leave(): boolean {
      if (still || away || exiting || state === 'PAUSED' || calm || !mayInterrupt('WALK')) return false
      unbook()
      endRoutine()
      sitAt = null
      partner = null
      lookAt = null
      exiting = true
      target = exitFor()
      beginWalk(true)
      return true
    },
    comeBack(): boolean {
      if (still || !away || state === 'PAUSED') return false
      away = false
      exiting = false
      entering = true
      const fromLeft = rng() < 0.5
      x = fromLeft ? FLOOR_ENDS.min - EDGE : FLOOR_ENDS.max + EDGE
      y = graph.floor.top + rng() * (graph.floor.bottom - graph.floor.top)
      el.classList.remove('is-away')
      crowd?.join(member)
      // Back to where it lives if that is free, else anywhere on the boards.
      const floors = graph.points.filter((p) => p.objectId === undefined)
      const there = homeSeat && (!crowd || crowd.free(homeSeat.id, id))
        ? { id: homeSeat.id, x: homeSeat.x, y: homeSeat.y }
        : homePoint && (!crowd || crowd.free(homePoint.id, id))
          ? homePoint
          : floors[Math.floor(rng() * floors.length)] ?? graph.points[0]!
      if (there.id === homeSeat?.id) sitAt = homeSeat
      target = there
      if (crowd) {
        crowd.claim(there.id, id)
        booked = there.id
      }
      pose('idle', fromLeft ? 'right' : 'left')
      place()
      beginWalk(true)
      return true
    },
    startle(from: { x: number; y: number }): void {
      if (away || state === 'PAUSED' || state === 'WALK' || state === 'REACT' || calm) return
      nudge('hop', 560)
      if (state === 'IDLE' || state === 'LOOK' || state === 'INTERACT' || state === 'WORK') {
        lookAt = null
        back = state === 'WORK'
          ? { state, wait, action: 'work', dir: 'back' }
          : state === 'INTERACT'
            ? { state, wait, action: 'idle', dir: direction }
            : state === 'IDLE'
              ? { state, wait: Math.max(0, wait), action: 'idle', dir: direction }
              : null
        pose('idle', faceFor(from.x - x, from.y - y))
        go('REACT', 1300 + rng() * 600)
      }
    },
    stepNear(to: { x: number; y: number }): number {
      // Over to talk to somebody: a walk like any errand, to a floor point
      // of its own (booked under its own name, so nobody else heads there).
      if (Math.hypot(to.x - x, to.y - y) < 12) return 0
      if (!this.summon({ id: `talk-${id}`, x: to.x, y: to.y })) return -1
      return Math.round((Math.hypot(to.x - x, (to.y - y) * 1.3) / Math.max(pace, 1)) * 1000) + 500
    },
    summon(to: Waypoint, forVisitor = false): boolean {
      if (still || away || state === 'PAUSED' || calm || !mayInterrupt('WALK')) return false
      if (crowd && !crowd.free(to.id, id)) return false
      // The room's own reasons — a trip to the fridge, a look at a noise —
      // wait for the floor like any errand. Summoned past the budget, these
      // were the third pair of feet the runner kept catching (PHASE F gate);
      // every caller takes no for an answer (a glance instead, or nobody).
      if (!forVisitor && crowd && !crowd.mayWalk(id)) return false
      unbook()
      sitAt = null
      partner = null
      lookAt = null
      stayAfterAll()
      target = to
      if (crowd) {
        crowd.claim(to.id, id)
        booked = to.id
      }
      beginWalk(true)
      return true
    },
    greetVisitor(): void {
      // Under reduced motion the room says hello by being there.
      if (still || away || state === 'PAUSED' || state === 'WALK' || !mayInterrupt('REACT')) return
      // Then carry on with whatever it was doing; the bench is not abandoned
      // because somebody came in.
      back = state === 'WORK'
        ? { state, wait, action: 'work', dir: 'back' }
        : state === 'SIT'
          ? { state, wait, action: 'sit', dir: sitAt?.facing ?? 'front' }
          : state === 'INTERACT'
            ? { state, wait, action: 'idle', dir: direction }
            // 12-07: standing about, too, goes back to what was left of it. A fresh spell after
            // every moment meant a room of two glancing at each other never got round to walking.
            : state === 'IDLE'
              ? { state, wait: Math.max(0, wait), action: 'idle', dir: direction }
              : null
      pose('wave', 'front')
      nudge('hop', 560)
      go('REACT', waveMs + 500)
    },
    setPaused(paused: boolean): void {
      if (paused) {
        if (state === 'PAUSED') return
        held = state
        state = 'PAUSED'
        // The attribute mirrors the state, this one included: a paused
        // dokkaebi reads as paused, not as whatever it was doing.
        el.dataset['state'] = state
        crowd?.endWalk(id)
      } else if (state === 'PAUSED') {
        // Come back doing what it was doing, not somewhere new.
        state = held ?? 'IDLE'
        held = null
        el.dataset['state'] = state
        if (state === 'WALK') crowd?.startWalk(id)
      }
    },
    setCalm(next: boolean): void {
      calm = next
      if (!next) avoid = null
    },
    setOnscreen(on: boolean): void {
      if (on === onscreen) return
      onscreen = on
      // Coming back into view, catch the DOM up in one write rather than
      // leaving the sprite where it was when it left.
      if (on) place()
    },
    yieldTo(objectId: string): void {
      avoid = objectId
      if (target?.objectId !== objectId) return
      // The visitor wants this thing. Step away and leave them to it.
      unbook()
      stayAfterAll()
      const floors = graph.points.filter((p) => p.objectId === undefined)
      target = floors[Math.floor(rng() * floors.length)] ?? graph.points[0]!
      // Past the budget: the visitor is waiting on this one to move, and
      // "there are already two walking" is not an answer they can see.
      // Under reduced motion it stays where it is; nothing walks there.
      if (state !== 'PAUSED' && !still) beginWalk(true)
    },
    get openTo(): boolean {
      return !away && !calm && (
        state === 'IDLE' || state === 'LOOK' || state === 'WORK'
        || state === 'SIT' || state === 'INTERACT')
    },
    glanceAt(point: { x: number; y: number }, ms = 900): boolean {
      if (away || calm || state === 'PAUSED' || state === 'AWAY') return false
      // Never the back of a head. Looking up at somebody behind you is a turn
      // of the head, not of the whole body — and a room where interactions
      // can put every face away from the camera is the one thing the floor
      // under src/systems/faces.ts exists to forbid. This way a glance can
      // only ever add a face.
      const towards = faceFor(point.x - x, point.y - y)
      const facing = towards === 'back' ? 'front' : towards
      if (state === 'WALK') {
        // Somebody walking past is exactly who looks up at the bench, so a
        // walk is not a reason to refuse — it is a reason to stop for a
        // second. GLANCE is the room's own word for that and puts the errand
        // back afterwards, so nothing is abandoned and nothing is counted
        // twice against the walking budget.
        if (!target || !mayInterrupt('GLANCE')) return false
        pose('idle', facing)
        go('GLANCE', ms)
        return true
      }
      if (!mayInterrupt('REACT')) return false
      // Remember the job. A glance is a moment, not a change of plan, and
      // REACT hands `back` to whatever it was doing when the moment ends.
      back = state === 'WORK'
        ? { state, wait, action: 'work', dir: 'back' }
        : state === 'SIT'
          ? { state, wait, action: 'sit', dir: sitAt?.facing ?? 'front' }
          : state === 'INTERACT'
            ? { state, wait, action: 'idle', dir: direction }
            // 12-07: standing about, too, goes back to what was left of it. A fresh spell after
            // every moment meant a room of two glancing at each other never got round to walking.
            : state === 'IDLE'
              ? { state, wait: Math.max(0, wait), action: 'idle', dir: direction }
              : null
      lookAt = null
      pose('idle', facing)
      go('REACT', ms)
      return true
    },
    act(kind: 'talk' | 'pet' | 'lift' | 'heart'): boolean {
      if (away || state === 'PAUSED' || exiting || entering) return false
      if (resume) clearTimeout(resume)
      if (state !== 'REACT') {
        back = state === 'WORK'
          ? { state, wait, action: 'work', dir: workDir }
          : state === 'SIT'
            ? { state, wait, action: 'sit', dir: sitAt?.facing ?? 'front' }
            : null
        if (!back) {
          unbook()
          target = null
          sitAt = null
        }
        crowd?.endWalk(id)
      }
      pose('idle', 'front')
      art.classList.remove('is-tilt', 'is-sway', 'is-hop', 'is-pet', 'is-lifted', 'is-landing')
      void art.offsetWidth
      if (kind === 'talk') {
        nudge('tilt', 1000)
        go('REACT', 3000)
        say('touched', 1)
        return true
      }
      if (kind === 'pet') {
        art.classList.add('is-pet')
        sparkle()
        go('REACT', 2200)
        say('petted', 1)
        setTimeout(() => art.classList.remove('is-pet'), 1500)
        return true
      }
      if (kind === 'heart') {
        // Given a heart: the sparkle it gets when petted, and a word for it.
        sparkle()
        go('REACT', 2400)
        say('heart', 1)
        return true
      }
      el.classList.add('is-held')
      art.classList.add('is-lifted')
      go('REACT', 3000)
      say('lifted', 1)
      setTimeout(() => {
        art.classList.remove('is-lifted')
        el.classList.remove('is-held')
        void art.offsetWidth
        art.classList.add('is-landing')
        setTimeout(() => art.classList.remove('is-landing'), 520)
        if (!gone) say('putDown', 1)
      }, 2100)
      return true
    },
    carry(): boolean {
      if (away || state === 'PAUSED' || exiting || entering || gone) return false
      if (resume) clearTimeout(resume)
      // Lifting cuts the last reaction short, so its "let the wave finish"
      // gap goes too: once put down, the next touch is answered at once.
      pokeReady = 0
      back = null
      unbook()
      target = null
      sitAt = null
      crowd?.endWalk(id)
      pose('idle', 'front')
      art.classList.remove('is-tilt', 'is-sway', 'is-hop', 'is-pet', 'is-lifted', 'is-landing')
      void art.offsetWidth
      el.classList.add('is-held', 'is-carried')
      art.classList.add('is-carried')
      // Held for as long as it takes; the drop ends it.
      go('REACT', 600_000)
      say('lifted', 1)
      return true
    },
    carryTo(nx: number, ny: number, ok: boolean): void {
      if (!el.classList.contains('is-carried')) return
      x = nx
      y = ny
      el.classList.toggle('is-bad-drop', !ok)
      place()
    },
    drop(nx: number, ny: number): void {
      if (!el.classList.contains('is-carried')) return
      x = nx
      y = ny
      el.classList.remove('is-held', 'is-carried', 'is-bad-drop')
      art.classList.remove('is-carried')
      void art.offsetWidth
      art.classList.add('is-landing')
      setTimeout(() => art.classList.remove('is-landing'), 520)
      place()
      go('REACT', 1400)
      if (!gone) say('putDown', 1)
    },
    speak(text: string, ms: number): boolean {
      if (away || gone || state === 'AWAY') return false
      if (crowd && !crowd.mayShow(id)) return false
      showLine(text, ms)
      return true
    },
    linger(ms: number): boolean {
      if (away || calm || state !== 'SIT') return false
      wait += ms
      return true
    },
    /** Whether the visitor can see its face from where the camera is. */
    get faceShown(): boolean {
      return !away && state !== 'AWAY' && direction !== 'back'
    },
    /**
     * Whether asking it to turn round would be an interruption.
     *
     * Reacting and greeting are: a figure that snaps to the camera in the
     * middle of either is worse than the back of a head. Walking is not,
     * quite — it cannot turn to face you while walking away, but it can be
     * shown in profile, which is what `turnToCamera` does for it. That is
     * the last resort, and it exists because the alternative is a room with
     * nobody's face in it.
     */
    get mayTurn(): boolean {
      return !away
        && state !== 'AWAY' && state !== 'PAUSED'
        && state !== 'REACT' && state !== 'GREET' && state !== 'GLANCE'
    },
    turnToCamera(ms = 1100): void {
      if (!this.mayTurn) return
      if (state === 'WALK') {
        // Still walking where it was walking; just seen from the side. The
        // room only asks for this when it would otherwise show no face at
        // all, and only one waypoint leads into the back lane, so it is both
        // rare and short.
        if (direction === 'back') pose('walk', facingRight ? 'right' : 'left', true)
        return
      }
      facingHold = Math.max(facingHold, ms)
      // Asked again while already turned, the hold is the whole of the
      // answer: the room renews it before it lapses, and a figure already
      // looking at the visitor has nothing left to turn.
      if (direction !== 'back') return
      // Now, not on the next state tick: the room asks for this because the
      // visitor is looking at the screen at this moment.
      if (state === 'WORK') pose('work', 'front', true)
      else pose('idle', 'front', true)
    },
    get state(): NpcState {
      return state
    },
    get walking(): boolean {
      return state === 'WALK' && !away
    },
    get target(): string | null {
      return target?.id ?? null
    },
    get at(): { x: number; y: number } {
      return { x, y }
    },
    destroy(): void {
      gone = true
      off()
      crowd?.leave(id)
      for (const t of warm) clearTimeout(t)
      if (resume) clearTimeout(resume)
      if (pokeReset) clearTimeout(pokeReset)
      if (bubbleTimer) clearTimeout(bubbleTimer)
      if (fidgetTimer) clearTimeout(fidgetTimer)
      hit?.removeEventListener('click', onHit)
      el.remove()
      bubble.remove()
      for (const dot of room.querySelectorAll('.npc__waypoint')) dot.remove()
    },
  }
}

/**
 * Whether to put anybody in the room. Reduced motion no longer means an empty
 * room: the dokkaebi are mounted and simply do not move, which is the
 * difference between a quiet room and an abandoned one.
 */
export function npcAllowed(): boolean {
  return true
}

/**
 * A small seeded generator, so a test can pin the route the dokkaebi takes.
 * Production passes nothing and gets Math.random.
 */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
