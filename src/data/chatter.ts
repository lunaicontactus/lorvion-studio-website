/**
 * What the crew say, by the room's own moods.
 *
 * The lines themselves are src/data/crewLines.ts, as Korean / English pairs;
 * this maps the state machine's moods (src/scenes/npc.ts) onto them. Which
 * line is said, and that it is not said again soon, is the dialogue
 * director's job (src/systems/dialogue.ts); `chatterFor` is the plain pick
 * for a room that has no director.
 *
 * Short, because a bubble is read in passing and a sentence in a bubble over
 * a 210px character is a wall. Never instructions, never navigation, never a
 * label for something clickable: the room's own objects do that job, and a
 * character that explains the site turns into a tooltip with legs.
 */
import type { ChatterMood } from '@/types/character'
import type { Line, LineKind } from '@/data/crewLines'
import { linesOf } from '@/data/lineBook'
import { lang } from '@/systems/i18n'

/** Which kind of line each mood of the state machine says. */
export const MOOD_KIND: Readonly<Record<ChatterMood, LineKind>> = {
  idle: 'general',
  work: 'work',
  sit: 'rest',
  greet: 'greet',
  touched: 'talk',
  petted: 'pet',
  lifted: 'lift',
  putDown: 'putDown',
  heart: 'heart',
}

/** Moods that answer the visitor rather than the room. */
export const VISITOR_MOODS: ReadonlySet<ChatterMood> = new Set<ChatterMood>(['touched', 'petted', 'lifted', 'putDown', 'heart'])

/** Every line this character has for this mood, as pairs. */
export function chatterLines(id: string, mood: ChatterMood): readonly Line[] {
  return linesOf(id, MOOD_KIND[mood])
}

/** One line in the visitor's language, or null if this character has nothing to say in this mood. */
export function chatterFor(id: string, mood: ChatterMood, random = Math.random): string | null {
  const lines = chatterLines(id, mood)
  if (lines.length === 0) return null
  const line = lines[Math.floor(random() * lines.length)]
  return line ? (lang === 'en' ? line.en : line.ko) : null
}
