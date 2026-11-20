/**
 * STARS: where the stars come from. The page asks this, never the network.
 *
 *   - `server`: the starlight server's public RPCs (supabase/migrations):
 *     `stars_list()`, `star_find(p_query)`, `star_report(p_code, p_reason,
 *     p_client)`, through src/systems/backend.ts. Used whenever a server is
 *     configured (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).
 *   - `off`: no server. No stars, nothing pretends to be a person; the sky
 *     is still there to look at.
 *   - `demo`: test stars for building the page — only on the development
 *     server (`import.meta.env.DEV`, so a build drops it entirely) and only
 *     when asked for with `?stardemo=1`. Every one is named "테스트 별".
 */
import { BackendError, backend, clientId, rpc, type SkyStar } from '@/systems/backend'
import { queryText, normalizeQuery, sanitizeList, parseStarCode } from '@/ui/starsData'

export type SourceMode = 'server' | 'demo' | 'off'

export interface StarSource {
  readonly mode: SourceMode
  /** Every public star, in the order they were issued. */
  list(): Promise<SkyStar[]>
  /** By exact code or the start of a name; at most 20. */
  find(query: string): Promise<SkyStar[]>
  /** Tell the operators about a star. */
  report(code: string, reason: string): Promise<void>
}

const offline = (): BackendError => new BackendError('not configured', 'offline', 0)

export const offSource: StarSource = {
  mode: 'off',
  list: () => Promise.resolve([]),
  find: () => Promise.reject(offline()),
  report: () => Promise.reject(offline()),
}

export const serverSource: StarSource = {
  mode: 'server',
  async list() {
    return sanitizeList(await rpc<unknown>('stars_list'))
  },
  async find(query) {
    const q = normalizeQuery(query)
    if (q.kind === 'empty') return []
    return sanitizeList(await rpc<unknown>('star_find', { p_query: queryText(q) }))
  },
  async report(code, reason) {
    const c = parseStarCode(code)
    if (!c) throw new BackendError('no such star', 'P0002', 404)
    await rpc<null>('star_report', { p_code: c, p_reason: reason.slice(0, 200), p_client: clientId() })
  },
}

/** The source for this page. */
export async function pickSource(search: string = typeof location === 'undefined' ? '' : location.search): Promise<StarSource> {
  if (import.meta.env.DEV) {
    const want = new URLSearchParams(search).get('stardemo')
    if (want !== null && want !== '0' && want !== 'off') {
      const { demoSource } = await import('@/ui/starsDemo')
      return demoSource(want)
    }
  }
  return backend.configured ? serverSource : offSource
}
