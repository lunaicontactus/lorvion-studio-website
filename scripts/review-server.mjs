/**
 * A read-only review copy of EUNGARAGE 2.0 for people outside this Mac (11-28).
 *
 *   node scripts/review-server.mjs [port=4400] [dir=dist-review]
 *   ~/Developer/tools/cloudflared-dl/cloudflared tunnel --url http://localhost:4400
 *
 * - serves a static build (never the Vite dev server: that would hand out source files)
 * - the admin page is not served (404), nor any source map
 * - the data is the LOCAL test stand-in (npm run db:local, 127.0.0.1:54330), never the
 *   real Supabase project: only the public read functions pass; every write, every
 *   admin call and all of /auth are refused with 403. visit_hit (a write) is answered
 *   with visit_counts (a read), so the counters show without counting anyone.
 */
import { createServer, request } from 'node:http'
import { createReadStream, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'

const port = Number(process.argv[2] ?? 4400)
const root = process.argv[3] ?? 'dist-review'
const STAND_IN = { host: '127.0.0.1', port: 54330 }
const PLACEHOLDER = 'https://review-origin.invalid'
const READ_RPC = new Set(['guestbook_list', 'guestbook_mine', 'stars_list', 'star_find', 'visit_counts', 'posts_list', 'status_current', 'character_lines_list', 'game_overrides_list'])
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.xml': 'application/xml', '.txt': 'text/plain',
}
const deny = (res, status, msg) => { res.writeHead(status, { 'content-type': 'application/json', 'x-review': 'read-only' }); res.end(JSON.stringify({ code: 'review_read_only', message: msg })) }

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const path = decodeURIComponent(url.pathname)
  // ── the data: public reads only, to the local test stand-in ──
  if (path.startsWith('/__supabase/')) {
    const rest = path.slice('/__supabase'.length)
    const m = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(rest)
    let fn = m?.[1]
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end() }
    if (fn === 'visit_hit') fn = 'visit_counts'
    if (!fn || req.method !== 'POST' || !READ_RPC.has(fn)) return deny(res, 403, '검수용 읽기 전용 사이트예요. 글쓰기·관리 기능은 꺼져 있어요.')
    const body = []
    req.on('data', (c) => body.push(c))
    req.on('end', () => {
      const payload = fn === 'visit_counts' ? '{}' : Buffer.concat(body).toString() || '{}'
      const up = request({ ...STAND_IN, method: 'POST', path: `/rest/v1/rpc/${fn}`, headers: { 'content-type': 'application/json', apikey: req.headers['apikey'] ?? '', authorization: req.headers['authorization'] ?? '' } }, (r) => {
        res.writeHead(r.statusCode ?? 502, { 'content-type': r.headers['content-type'] ?? 'application/json' })
        r.pipe(res)
      })
      up.on('error', () => deny(res, 503, 'test data is offline'))
      up.end(payload)
    })
    return
  }
  // ── the pages ──
  if (/^\/admin(\.html)?\/?$/.test(path) || path.endsWith('.map')) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found') }
  let file = join(root, normalize(path).replace(/^(\.\.[/\\])+/, ''))
  try {
    if (statSync(file).isDirectory()) file = join(file, 'index.html')
  } catch {
    try { statSync(file + '.html'); file += '.html' } catch { file = join(root, '404.html'); res.statusCode = 404 }
  }
  try { statSync(file) } catch { res.writeHead(404); return res.end('Not found') }
  res.setHeader('content-type', TYPES[extname(file)] ?? 'application/octet-stream')
  // the build names its data server https://review-origin.invalid: answer with the address
  // this request came through (any tunnel, and a tunnel whose domain rotates, all work)
  if (extname(file) === '.js') {
    const js = readFileSync(file, 'utf8')
    if (js.includes(PLACEHOLDER)) {
      const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '').split(',')[0].trim()
      const origin = /^[a-z0-9.-]+(:\d+)?$/i.test(host) ? (host.startsWith('localhost') ? `http://${host}` : `https://${host}`) : ''
      res.setHeader('cache-control', 'no-cache')
      res.setHeader('x-robots-tag', 'noindex, nofollow')
      return res.end(js.replaceAll(PLACEHOLDER, origin))
    }
  }
  res.setHeader('cache-control', extname(file) === '.html' ? 'no-cache' : 'max-age=600')
  res.setHeader('x-robots-tag', 'noindex, nofollow')
  createReadStream(file).pipe(res)
}).listen(port, '127.0.0.1', () => console.log(`review copy on http://localhost:${port} (${root})`))
