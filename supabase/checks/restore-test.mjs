// Restore a JSON backup (supabase/checks/backup.mjs) into a scratch Postgres that
// has the migrations applied (the local stand-in, started with --reset), and
// prove it: every table's rows go in, and what is read back equals the backup.
//
//   EG_LOCAL_DIR=<scratch> EG_LOCAL_HTTP_PORT=54350 EG_LOCAL_PG_PORT=54351 npm run db:local -- --reset
//   node supabase/checks/restore-test.mjs <backup-dir> [pg-port]
//
// Never point this at the real server: it empties the tables it restores.
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(new URL('../local/server.mjs', import.meta.url))
const pg = require('pg')
const dir = process.argv[2]
const port = Number(process.argv[3] ?? 54351)
if (!dir || port === 5432) { console.error('usage: restore-test.mjs <backup-dir> [scratch pg port]'); process.exit(2) }
const tables = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('_')).map((f) => f.replace('.json', ''))
const data = Object.fromEntries(tables.map((t) => [t, JSON.parse(fs.readFileSync(path.join(dir, `${t}.json`), 'utf8'))]))
const c = new pg.Client({ host: '127.0.0.1', port, user: 'postgres', password: 'postgres', database: 'postgres' })
await c.connect()
// a timestamp is the same moment whatever zone it is written in (the API answers in UTC, a local Postgres in its own zone)
const TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?([+-]\d{2}:?\d{2}|Z)$/
const norm = (v) => (typeof v === 'string' && TS.test(v) ? `${Date.parse(v)}.${(v.split('.')[1] ?? '').replace(/[^0-9].*$/, '').padEnd(6, '0').slice(3)}` : v)
const canon = (rows) => JSON.stringify(rows.map((r) => JSON.stringify(Object.keys(r).sort().map((k) => [k, norm(r[k])]))).sort())

await c.query('begin')
await c.query(`truncate ${tables.map((t) => `public."${t}"`).join(', ')} restart identity cascade`)
// insert in an order the foreign keys accept: retry what fails until nothing moves
let todo = [...tables]
for (let round = 0; todo.length && round < tables.length + 1; round++) {
  const next = []
  for (const t of todo) {
    if (!data[t].length) continue
    try {
      await c.query('savepoint s')
      await c.query(`insert into public."${t}" overriding system value select * from json_populate_recordset(null::public."${t}", $1)`, [JSON.stringify(data[t])])
      await c.query('release savepoint s')
    } catch (e) {
      await c.query('rollback to savepoint s').catch(() => {})
      next.push(t)
      if (round === tables.length) console.error(t, e.message)
    }
  }
  todo = next
}
await c.query('commit')
const result = {}
let ok = todo.length === 0
for (const t of tables) {
  const back = (await c.query(`select coalesce(json_agg(x), '[]'::json) rows from public."${t}" x`)).rows[0].rows
  // timestamps come back in Postgres' own text form: compare through JSON round-trips of both sides
  const same = canon(back.map((r) => JSON.parse(JSON.stringify(r)))) === canon(data[t].map((r) => JSON.parse(JSON.stringify(r))))
  result[t] = { backup: data[t].length, restored: back.length, same }
  if (!same) ok = false
}
await c.end()
console.log(JSON.stringify({ ok, failed: todo, tables: result }, null, 1))
process.exit(ok ? 0 : 1)
