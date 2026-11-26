#!/usr/bin/env node
// EUNGARAGE 2.0 — check a Supabase server from the outside, the way the site
// and a stranger reach it: only the URL and the anon key, nothing else.
//
//   node supabase/checks/verify-remote.mjs <url> <anon-key> [--out report.json] [--write]
//   (or SUPABASE_URL / SUPABASE_ANON_KEY in the environment)
//
// Every result is labelled with WHERE it ran: "LOCAL STAND-IN" (this
// computer's supabase/local/server.mjs) or "PRODUCTION" (a *.supabase.co
// project). A local pass is not a production pass; the report says which.
//
// Read-only by default. `--write` adds ONE guestbook note marked
// "[verify-remote]" — it waits for the admin (moderation) and is never
// public; delete it from /admin.html afterwards.
//
// It refuses to run with a service_role key: that key must never be anywhere
// near the site, and finding it here means it has been copied somewhere wrong.
import { writeFileSync } from 'node:fs'

const args = process.argv.slice(2)
const flag = (f) => args.includes(f)
const opt = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined }
const pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1] === '--out'))
const URL_ = (pos[0] ?? process.env.SUPABASE_URL ?? '').replace(/\/$/, '')
const KEY = pos[1] ?? process.env.SUPABASE_ANON_KEY ?? ''
if (!URL_ || !KEY) {
  console.error('usage: node supabase/checks/verify-remote.mjs <url> <anon-key> [--out report.json] [--write]')
  process.exit(2)
}

const host = new URL(URL_).hostname
const WHERE = /\.supabase\.co$/.test(host) ? 'PRODUCTION' : /^(127\.0\.0\.1|localhost|\[::1\])$/.test(host) ? 'LOCAL STAND-IN' : `OTHER (${host})`

// The key: a real Supabase key is a JWT whose payload says its role.
function keyRole(k) {
  const p = k.split('.')
  if (p.length !== 3) return null
  try { return JSON.parse(Buffer.from(p[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')).role ?? null } catch { return null }
}
// Supabase's newer keys are not JWTs: sb_publishable_… is the public one,
// sb_secret_… is the server one and must never be here either.
const role = KEY.startsWith('sb_publishable_') ? 'anon' : KEY.startsWith('sb_secret_') ? 'service_role' : keyRole(KEY)
if (role === 'service_role') {
  console.error('\n!!! This is a service_role / secret key. Stop: it must never be used by the site or pasted into tools.')
  console.error('!!! Rotate it in Project Settings → API if it has been shared anywhere.\n')
  process.exit(3)
}

const results = []
const record = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`) }

async function rpc(name, body = {}) {
  const res = await fetch(`${URL_}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  let data = null
  try { data = await res.json() } catch { /* empty body */ }
  return { status: res.status, data }
}
const denied = (r) => r.status === 401 || r.status === 403 || r.status === 404 || r.data?.code === '42501' || r.data?.code === 'PGRST202'

console.log(`\nEUNGARAGE server check — ${WHERE} — ${URL_}\n${new Date().toISOString()}\n`)

// 1. the key
if (WHERE === 'PRODUCTION') record('the key is the anon (public) key', role === 'anon', `role = ${role ?? 'not a JWT'}${KEY.startsWith('sb_publishable_') ? ' (publishable key)' : ''}`)
else record('the key is not a service_role key', role !== 'service_role', role ? `role = ${role}` : 'local opaque key')

// 2. what a visitor uses answers
const reads = [
  ['visit_counts', {}], ['guestbook_list', { p_limit: 3 }], ['stars_list', {}], ['posts_list', { p_kind: 'notice' }],
  ['status_current', {}], ['game_overrides_list', {}], ['character_lines_list', {}],
]
for (const [name, body] of reads) {
  try {
    const r = await rpc(name, body)
    record(`visitor function ${name} answers`, r.status === 200, `HTTP ${r.status}${r.status !== 200 ? ` ${JSON.stringify(r.data).slice(0, 120)}` : ''}`)
  } catch (e) { record(`visitor function ${name} answers`, false, String(e.message ?? e)) }
}
{
  const r = await rpc('visit_counts')
  const row = Array.isArray(r.data) ? r.data[0] : r.data
  record('visitor counts are real numbers from the server', row && Number.isFinite(Number(row.today)) && Number.isFinite(Number(row.total)), JSON.stringify(row))
}

// 3. tables are closed to the browser
const TABLES = ['site_settings', 'admins', 'audit_log', 'rate_limits', 'guestbook_entries', 'guestbook_reports', 'visits', 'stars', 'star_reports',
  'posts', 'studio_status', 'game_overrides', 'character_lines']
for (const t of TABLES) {
  try {
    const res = await fetch(`${URL_}/rest/v1/${t}?select=*&limit=1`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } })
    const body = await res.text()
    const open = res.status === 200 && body.trim().startsWith('[') && body.trim() !== '[]'
    const shaped = res.status === 200
    record(`table ${t} cannot be read directly`, !shaped, open ? 'ROWS RETURNED' : `HTTP ${res.status}`)
  } catch (e) { record(`table ${t} cannot be read directly`, false, String(e.message ?? e)) }
}
{
  const res = await fetch(`${URL_}/rest/v1/stars`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ code: 'VERIFY', name: 'verify', x: 0.5, y: 0.5 }),
  })
  record('a star cannot be inserted directly', res.status !== 201 && res.status !== 200 && res.status !== 204, `HTTP ${res.status}`)
}

// 4. admin and internal functions refuse a visitor
const ADMIN_FNS = ['is_admin', 'admin_guestbook', 'admin_guestbook_set', 'admin_guestbook_reply', 'admin_guestbook_delete', 'admin_reports',
  'admin_report_resolve', 'admin_setting', 'admin_settings', 'admin_visits', 'admin_star_issue', 'admin_star_update', 'admin_star_style',
  'admin_star_move', 'admin_star_delete', 'admin_stars', 'admin_star_history', 'admin_audit', 'admin_posts', 'admin_post_save',
  'admin_post_status', 'admin_post_delete', 'admin_status_set', 'admin_status_history', 'admin_status_visibility', 'admin_game_overrides',
  'admin_game_override_save', 'admin_game_override_publish', 'admin_game_override_delete', 'admin_character_lines',
  'admin_character_line_save', 'admin_character_line_status', 'admin_character_line_delete']
const INTERNAL = ['setting', 'client_hash', 'rate_ok', 'star_code', 'star_place', 'audit', 'owner_hash', 'spam_reason', 'safe_url',
  'star_spot_ok', 'support_verify', 'star_min_gap', 'require_admin']
let adminOpen = []
for (const f of ADMIN_FNS) {
  const r = await rpc(f)
  // is_admin may answer `false` to anyone; it must never answer true.
  if (f === 'is_admin') { if (r.status === 200 && r.data === true) adminOpen.push(f); continue }
  if (!denied(r)) adminOpen.push(`${f} (HTTP ${r.status} ${JSON.stringify(r.data).slice(0, 60)})`)
}
record(`all ${ADMIN_FNS.length} admin functions refuse a visitor`, adminOpen.length === 0, adminOpen.join('; ') || 'all refused')
let internalOpen = []
for (const f of INTERNAL) { const r = await rpc(f); if (!denied(r)) internalOpen.push(`${f} (HTTP ${r.status})`) }
record(`all ${INTERNAL.length} internal helpers refuse a visitor`, internalOpen.length === 0, internalOpen.join('; ') || 'all refused')

// 5. optional: one real write through the visitor path
if (flag('--write')) {
  const client = `verify-${Date.now().toString(36)}`
  const r = await rpc('guestbook_submit', { p_nickname: 'verify', p_message: '[verify-remote] 연결 확인용 — 관리자가 지워 주세요', p_sticker: 'star', p_client: client })
  record('a visitor can leave a note (it waits for the admin)', r.status === 200, `HTTP ${r.status} ${JSON.stringify(r.data).slice(0, 120)}`)
  const pub = await rpc('guestbook_list', { p_limit: 20 })
  const leaked = Array.isArray(pub.data) && pub.data.some((e) => String(e.message ?? '').includes('[verify-remote]'))
  record('the waiting note is not public', !leaked, leaked ? 'VISIBLE BEFORE APPROVAL' : 'not listed')
}

const failed = results.filter((r) => !r.ok)
console.log(`\n${WHERE}: ${results.length - failed.length}/${results.length} passed${failed.length ? ' — DO NOT CONNECT THE SITE until these are fixed' : ''}`)
console.log('Not covered from outside (check by hand, docs/SUPABASE_SETUP.md): sign-ups off, the magic-link template has {{ .Token }}, admin login works, security_audit.sql all ok.\n')
const out = opt('--out')
if (out) writeFileSync(out, JSON.stringify({ where: WHERE, url: URL_, at: new Date().toISOString(), passed: results.length - failed.length, total: results.length, results }, null, 2))
process.exitCode = failed.length ? 1 : 0
