/**
 * The crew's lines, loaded after the room (PHASE K budgets): the line book
 * (src/data/crewLines.ts, ~600 KO/EN pairs) and the conversations
 * (src/data/crewTalks.ts) are their own chunk, fetched once the garage is
 * up. Until they arrive nobody says anything — a second or two of quiet,
 * never a missing line.
 */
import type { Line, LineKind } from '@/data/crewLines'
import type * as CrewLines from '@/data/crewLines'
import type { CrewTalk } from '@/data/crewTalks'

type Book = typeof CrewLines
let book: Book | null = null
let talks: readonly CrewTalk[] = []
let loading: Promise<void> | null = null

export function linesOf(id: string, kind: LineKind): readonly Line[] {
  return book ? book.linesOf(id, kind) : []
}

export function loadedTalks(): readonly CrewTalk[] {
  return talks
}

export function loadLines(): Promise<void> {
  loading ??= Promise.all([import('@/data/crewLines'), import('@/data/crewTalks')]).then(([l, t]) => {
    book = l
    talks = t.CREW_TALKS
  })
  return loading
}
