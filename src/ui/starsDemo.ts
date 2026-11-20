/**
 * STARS: test stars, for the development server only.
 *
 * Loaded by src/ui/starsSource.ts behind `import.meta.env.DEV` and an
 * explicit `?stardemo=1`, so it is never in a built site. Every star is
 * named "테스트 별 …" and says it is test data: these are not people.
 *
 *   ?stardemo=1      sixteen test stars, two of them from today
 *   ?stardemo=empty  a server with no stars yet
 *   ?stardemo=error  the first load fails (to see the retry), then works
 */
import { BackendError, type SkyStar } from '@/systems/backend'
import { searchStars, parseStarCode } from '@/ui/starsData'
import type { StarSource } from '@/ui/starsSource'

const PAIRS = ['AB', 'CD', 'EF', 'GH', 'JK', 'LM', 'NP', 'QR', 'ST', 'UV', 'WX', 'YZ', '23', '45', '67', '89'] as const
const COLOURS: readonly SkyStar['color'][] = ['gold', 'pink', 'mint', 'sky', 'lavender', 'white']

/** Fixed places, spread over the upper sky the way `star_place` spreads them. */
const PLACES: readonly (readonly [number, number])[] = [
  [0.12, 0.18], [0.27, 0.34], [0.41, 0.12], [0.55, 0.29], [0.68, 0.16], [0.83, 0.38],
  [0.93, 0.1], [0.07, 0.47], [0.35, 0.53], [0.6, 0.48], [0.76, 0.56], [0.19, 0.08],
  [0.48, 0.41], [0.88, 0.24], [0.3, 0.22], [0.64, 0.06],
]

export function demoStars(now: Date = new Date()): SkyStar[] {
  return PAIRS.map((p, i) => {
    const [x, y] = PLACES[i]!
    // Two today, the rest a day or more apart before that.
    const ago = i < 2 ? (i + 1) * 3_600_000 : (i - 1) * 86_400_000 * 1.5
    return {
      code: `STAR-TEST${p}`,
      kind: i === 5 ? 'event' : 'supporter',
      name: `테스트 별 ${String(i + 1).padStart(2, '0')}`,
      message: i % 3 === 2 ? null : '테스트 데이터예요. 실제 후원자의 별이 아니에요.',
      color: COLOURS[i % COLOURS.length]!,
      grade: ((i % 3) + 1) as SkyStar['grade'],
      x,
      y,
      created_at: new Date(now.getTime() - ago).toISOString(),
    }
  })
}

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

export function demoSource(variant: string): StarSource {
  const stars = variant === 'empty' ? [] : demoStars()
  let failNext = variant === 'error'
  return {
    mode: 'demo',
    async list() {
      await wait(220)
      if (failNext) {
        failNext = false
        throw new BackendError('test failure', 'XX000', 500)
      }
      return stars
    },
    async find(query) {
      await wait(120)
      return searchStars(stars, query)
    },
    async report(code) {
      await wait(160)
      if (!stars.some((s) => s.code === parseStarCode(code))) throw new BackendError('no such star', 'P0002', 404)
    },
  }
}
