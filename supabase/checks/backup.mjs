// EUNGARAGE 2.0 — read-only backup of the real server's rows (11-26).
//
//   node supabase/checks/backup.mjs [project-ref] [out-dir]
//
// The Free plan has no downloadable backups and this Mac has no pg_dump, so
// this saves every table in `public` as JSON through the Supabase Management
// API (POST /v1/projects/{ref}/database/query), with the token the Supabase CLI
// keeps in the macOS keychain ("Supabase CLI"; `supabase login` puts it there).
// Only SELECTs are sent. The token is never printed.
//
// The schema is not dumped: it is supabase/migrations/*.sql in this repository.
// Restore = apply the migrations to an empty project, then insert the rows
// (docs/OPERATIONS_2_0.md, 백업과 복구).
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const ref = process.argv[2] ?? 'lwmtmdciitqyckzzzwat'
const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')
const out = process.argv[3] ?? path.join(os.homedir(), 'Developer/eungarage-backups', `db-${stamp}`)

function token() {
  if (process.env.SUPABASE_ACCESS_TOKEN) return process.env.SUPABASE_ACCESS_TOKEN
  const raw = execFileSync('security', ['find-generic-password', '-s', 'Supabase CLI', '-w'], { encoding: 'utf8' }).trim()
  return raw.startsWith('go-keyring-base64:') ? Buffer.from(raw.slice('go-keyring-base64:'.length), 'base64').toString('utf8') : raw
}
const T = token()

async function q(sql) {
  const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { authorization: `Bearer ${T}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query: sql, read_only: true }),
  })
  const j = await r.json()
  if (!r.ok) throw new Error(`http ${r.status}: ${JSON.stringify(j).slice(0, 200)}`)
  return j
}

const tables = (await q(`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`)).map((r) => r.table_name)
fs.mkdirSync(out, { recursive: true })
const summary = { ref, at: new Date().toISOString(), tables: {} }
for (const t of tables) {
  if (!/^[a-z_][a-z0-9_]*$/.test(t)) continue
  const rows = (await q(`select coalesce(json_agg(x), '[]'::json) as rows from public."${t}" x`))[0].rows
  fs.writeFileSync(path.join(out, `${t}.json`), JSON.stringify(rows, null, 1))
  summary.tables[t] = rows.length
}
fs.writeFileSync(path.join(out, '_summary.json'), JSON.stringify(summary, null, 2))
console.log(JSON.stringify({ out, ...summary.tables }))
