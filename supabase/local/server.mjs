// EUNGARAGE 2.0 — a LOCAL stand-in for the site's Supabase project.
//
//   npm run db:local            (from the repo root; keeps its data)
//   npm run db:local -- --reset (start from an empty database)
//
// An embedded Postgres 17 (data in supabase/.local/, gitignored) with the
// Supabase shims and every migration applied, and the small part of the
// Supabase HTTP API the site uses:
//
//   POST /rest/v1/rpc/<fn>   named JSON args → the function, run AS anon or
//                            authenticated (auth.uid() = the signed-in admin),
//                            PostgREST-like results and errors
//   POST /auth/v1/otp        an emailed code — here: printed below and written
//                            to supabase/.local/last-code.txt, and only for
//                            emails in the local admin list
//   POST /auth/v1/verify     the code → an opaque access token
//   POST /auth/v1/logout
//
// It is not Supabase: no JWTs, no tables over REST, no storage, no e-mail.
// It never talks to the network beyond this machine. The vite dev server in
// v2 mode reaches it through /__supabase (vite.config.ts), so a phone on the
// same Wi-Fi that opens the dev server reaches it too.
import EmbeddedPostgres from 'embedded-postgres'
import pg from 'pg'
import { createServer } from 'node:http'
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { asRole, migrate } from './pg.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const STATE = process.env.EG_LOCAL_DIR ?? join(here, '../.local')
const DATA = join(STATE, 'pgdata')
const PG_PORT = Number(process.env.EG_LOCAL_PG_PORT ?? 54331)
const HTTP_PORT = Number(process.env.EG_LOCAL_HTTP_PORT ?? 54330)
const HOST = process.env.EG_LOCAL_HOST ?? '127.0.0.1'
// The anon key is public by design (it is in .env.v2); here it only has to match.
export const ANON_KEY = process.env.EG_LOCAL_ANON_KEY ?? 'local-anon-key-eungarage-not-a-secret'
const ADMINS_FILE = process.env.EG_LOCAL_ADMINS ?? join(STATE, 'admins.json')
const CODE_FILE = join(STATE, 'last-code.txt')
const CODE_TTL = 10 * 60_000
const SESSION_TTL = 60 * 60_000

// PostgREST sends bigint and numeric as JSON numbers and a date as its text.
pg.types.setTypeParser(20, (v) => Number(v))
pg.types.setTypeParser(1700, (v) => Number(v))
pg.types.setTypeParser(1082, (v) => v)

let closing = false
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)

if (args.includes('--reset') && existsSync(DATA)) {
  rmSync(DATA, { recursive: true, force: true })
  log('reset: removed', DATA)
}
mkdirSync(STATE, { recursive: true })
if (!existsSync(ADMINS_FILE)) {
  copyFileSync(join(here, 'admins.example.json'), ADMINS_FILE)
  log('created', ADMINS_FILE, '(from admins.example.json)')
}

/** [{ email, id, admin }] — who may get a code, and who of them is an admin. */
function accounts() {
  const list = JSON.parse(readFileSync(ADMINS_FILE, 'utf8'))
  return list.map((a) => ({ email: String(a.email).trim().toLowerCase(), id: String(a.id), admin: a.admin !== false }))
}

// ── database ──
const fresh = !existsSync(join(DATA, 'PG_VERSION'))
const db = new EmbeddedPostgres({ databaseDir: DATA, user: 'postgres', password: 'postgres', port: PG_PORT, persistent: true, onLog: () => {}, onError: () => {} })
if (fresh) await db.initialise()
try {
  await db.start()
} catch (e) {
  // A crash leaves postmaster.pid behind; Postgres refuses to start on it.
  const pid = join(DATA, 'postmaster.pid')
  if (!existsSync(pid)) throw e
  const owner = Number(readFileSync(pid, 'utf8').split('\n')[0])
  let alive = false
  try { process.kill(owner, 0); alive = true } catch { alive = false }
  if (alive) throw new Error(`Postgres for ${DATA} is already running (pid ${owner}). Is another db:local open?`)
  rmSync(pid)
  await db.start()
}
const pool = new pg.Pool({ host: '127.0.0.1', port: PG_PORT, user: 'postgres', password: 'postgres', database: 'postgres', max: 8 })
// embedded-postgres stops its server on SIGINT/SIGTERM by itself; idle pool
// connections then see "terminating connection" — expected, not a crash.
pool.on('error', (e) => { if (!closing) log('pool:', e.message) })
{
  const c = await pool.connect()
  try {
    const applied = await migrate(c, log)
    if (!applied.length) log('migrations: up to date')
    // The local admin list → public.admins (only rows this server added).
    const admins = accounts().filter((a) => a.admin)
    await c.query(`delete from public.admins where note = 'local stand-in' and not (user_id = any($1::uuid[]))`, [admins.map((a) => a.id)])
    for (const a of admins) {
      await c.query(`insert into public.admins (user_id, note) values ($1, 'local stand-in') on conflict (user_id) do nothing`, [a.id])
    }
  } finally {
    c.release()
  }
}

// ── auth ──
const codes = new Map() // email → { code, exp, tries, sentAt }
const sessions = new Map() // token → { id, email, exp }

function sameText(a, b) {
  const x = Buffer.from(String(a))
  const y = Buffer.from(String(b))
  return x.length === y.length && timingSafeEqual(x, y)
}

function whoIs(req) {
  const h = String(req.headers.authorization ?? '')
  const tok = h.startsWith('Bearer ') ? h.slice(7).trim() : ''
  if (!tok || sameText(tok, ANON_KEY)) return { role: 'anon', uid: null }
  const s = sessions.get(tok)
  if (!s || s.exp < Date.now()) {
    sessions.delete(tok)
    return null
  }
  return { role: 'authenticated', uid: s.id, email: s.email }
}

// ── rpc ──
const NAME = /^[a-z_][a-z0-9_]{0,62}$/

async function describe(c, fn) {
  const r = await c.query(`
    select p.oid, p.proretset as set, p.prorettype = 'void'::regtype as void,
           (t.typtype = 'c' or p.prorettype = 'record'::regtype) as composite,
           coalesce(p.proargnames, '{}') as names, coalesce(p.proargmodes::text[], '{}') as modes,
           array(select format_type(x, null) from unnest(p.proargtypes) x) as types, p.pronargdefaults as defaults
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_type t on t.oid = p.prorettype
    where n.nspname = 'public' and p.proname = $1`, [fn])
  return r.rows.map((f) => {
    const inputs = f.names.filter((_, i) => !f.modes.length || f.modes[i] === 'i' || f.modes[i] === 'b')
    return { ...f, inputs, required: inputs.slice(0, inputs.length - f.defaults) }
  })
}

function toParam(v) {
  if (v === null || v === undefined) return null
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}

async function rpc(fn, body, who, ip) {
  if (!NAME.test(fn)) return [404, { code: 'PGRST202', message: `Could not find the function public.${fn}` }]
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return [400, { code: 'PGRST102', message: 'arguments must be a JSON object' }]
  const keys = Object.keys(body)
  const c = await pool.connect()
  try {
    const f = (await describe(c, fn)).find((d) => keys.every((k) => d.inputs.includes(k)) && d.required.every((k) => keys.includes(k)))
    if (!f) return [404, { code: 'PGRST202', message: `Could not find the function public.${fn}(${keys.join(', ')}) in the schema cache` }]
    const named = keys.map((k, i) => `"${k}" => $${i + 1}::${f.types[f.inputs.indexOf(k)]}`).join(', ')
    const call = `public."${fn}"(${named})`
    const sql = f.set || f.composite ? `select * from ${call}` : `select ${call} as v`
    const r = await asRole(c, who.role, sql, keys.map((k) => toParam(body[k])), { uid: who.uid, headers: { 'x-forwarded-for': ip } })
    if (f.set) return [200, r.rows]
    if (f.void) return [200, null]
    if (f.composite) return [200, r.rows[0] ?? null]
    return [200, r.rows[0]?.v ?? null]
  } catch (e) {
    const code = e.code ?? 'XX000'
    const status = code === '42501' ? (who.role === 'anon' ? 401 : 403)
      : code === 'P0002' ? 404 : code === '23505' ? 409 : code === '53400' ? 429
      : code.startsWith('22') || code.startsWith('23') || code === '0A000' || code === '42883' ? 400 : 500
    if (status === 500) log('rpc', fn, 'error', code, e.message)
    return [status, { code, message: e.message, details: e.detail ?? null, hint: e.hint ?? null }]
  } finally {
    c.release()
  }
}

// ── http ──
function send(res, status, body) {
  const text = body === undefined ? '' : JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'apikey, authorization, content-type, x-client-info',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'cache-control': 'no-store',
  })
  res.end(text)
}

async function readJson(req) {
  let size = 0
  const chunks = []
  for await (const ch of req) {
    size += ch.length
    if (size > 64 * 1024) throw Object.assign(new Error('body too large'), { status: 413 })
    chunks.push(ch)
  }
  const text = Buffer.concat(chunks).toString('utf8')
  if (!text) return {}
  try { return JSON.parse(text) } catch { throw Object.assign(new Error('body is not JSON'), { status: 400 }) }
}

function clientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim()
  return fwd || req.socket.remoteAddress || ''
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://local')
  const path = url.pathname
  try {
    if (req.method === 'OPTIONS') return send(res, 204)
    if (path === '/health') return send(res, 200, { ok: true, local: true })
    if (!sameText(req.headers.apikey ?? '', ANON_KEY)) return send(res, 401, { code: 'PGRST301', message: 'No API key found in request (or it is not the local anon key)' })

    const m = /^\/rest\/v1\/rpc\/([^/]+)$/.exec(path)
    if (m && req.method === 'POST') {
      const who = whoIs(req)
      if (!who) return send(res, 401, { code: 'PGRST301', message: 'JWT expired or invalid' })
      const [status, body] = await rpc(decodeURIComponent(m[1]), await readJson(req), who, clientIp(req))
      return send(res, status, body)
    }

    if (path === '/auth/v1/otp' && req.method === 'POST') {
      const b = await readJson(req)
      const email = String(b.email ?? '').trim().toLowerCase()
      const acc = accounts().find((a) => a.email === email)
      const prev = codes.get(email)
      if (prev && Date.now() - prev.sentAt < 30_000) return send(res, 429, { code: 429, error_code: 'over_email_send_rate_limit', msg: 'For security purposes, you can only request this after 30 seconds.' })
      if (!acc) {
        // The same answer as for a listed email: the page cannot learn who is listed.
        log(`[auth] no code: ${email || '(empty)'} is not in ${ADMINS_FILE}`)
        return send(res, 200, {})
      }
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
      codes.set(email, { code, exp: Date.now() + CODE_TTL, tries: 0, sentAt: Date.now() })
      writeFileSync(CODE_FILE, `${email} ${code} ${new Date(Date.now() + CODE_TTL).toISOString()}\n`)
      log(`[auth] ┌──────────────────────────────────────────┐`)
      log(`[auth] │ code for ${email}: ${code}  (10 min)`)
      log(`[auth] └──────────────────────────────────────────┘  also in ${CODE_FILE}`)
      return send(res, 200, {})
    }

    if (path === '/auth/v1/verify' && req.method === 'POST') {
      const b = await readJson(req)
      const email = String(b.email ?? '').trim().toLowerCase()
      const want = codes.get(email)
      const acc = accounts().find((a) => a.email === email)
      const bad = () => send(res, 403, { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' })
      if (!want || !acc || want.exp < Date.now()) return bad()
      if (!sameText(String(b.token ?? '').trim(), want.code)) {
        if (++want.tries >= 5) codes.delete(email)
        return bad()
      }
      codes.delete(email)
      const token = `local.${randomBytes(32).toString('hex')}`
      sessions.set(token, { id: acc.id, email, exp: Date.now() + SESSION_TTL })
      log(`[auth] ${email} signed in (${acc.admin ? 'admin' : 'NOT an admin'})`)
      return send(res, 200, {
        access_token: token, token_type: 'bearer', expires_in: SESSION_TTL / 1000,
        expires_at: Math.floor((Date.now() + SESSION_TTL) / 1000), refresh_token: null,
        user: { id: acc.id, email, aud: 'authenticated', role: 'authenticated' },
      })
    }

    if (path === '/auth/v1/logout' && req.method === 'POST') {
      const h = String(req.headers.authorization ?? '')
      sessions.delete(h.startsWith('Bearer ') ? h.slice(7).trim() : '')
      return send(res, 204)
    }

    if (path === '/auth/v1/user' && req.method === 'GET') {
      const who = whoIs(req)
      if (!who || who.role !== 'authenticated') return send(res, 401, { code: 401, msg: 'invalid JWT' })
      return send(res, 200, { id: who.uid, email: who.email, aud: 'authenticated', role: 'authenticated' })
    }

    return send(res, 404, { code: 'PGRST000', message: `${req.method} ${path} is not part of the local stand-in` })
  } catch (e) {
    return send(res, e.status ?? 500, { code: String(e.status ?? 'XX000'), message: e.message })
  }
})

async function shutdown(signal) {
  if (closing) return
  closing = true
  log(`${signal}: stopping`)
  server.close()
  await pool.end().catch(() => {})
  await db.stop().catch(() => {})
  // Explicit: embedded-postgres can keep the event loop (and the exit code) hostage.
  process.exit(0)
}
process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))

server.listen(HTTP_PORT, HOST, () => {
  const list = accounts()
  log(`EUNGARAGE local Supabase stand-in on http://${HOST}:${HTTP_PORT}  (Postgres ${PG_PORT}, data ${DATA})`)
  log(`accounts (${ADMINS_FILE}): ${list.map((a) => `${a.email}${a.admin ? ' [admin]' : ' [not admin]'}`).join(', ')}`)
  log('the v2 dev server reaches it at /__supabase — npm run dev:v2')
})
