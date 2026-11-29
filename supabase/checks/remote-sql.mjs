// Run one SQL file against the REAL EUNGARAGE project (lwmtmdciitqyckzzzwat) through the
// Supabase Management API, with the Supabase CLI's own login (macOS keychain). The token is
// read at run time and never printed, written or passed on the command line.
//
//   node supabase/checks/remote-sql.mjs <file.sql>
//
// Only for the read-only checks and the rolled-back admin check (admin_check.sql). It refuses
// any other project ref, so it can never touch LUNAI's or another project's database.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const REF = 'lwmtmdciitqyckzzzwat'
const file = process.argv[2]
if (!file) { console.error('usage: remote-sql.mjs <file.sql>'); process.exit(2) }
let raw = execFileSync('security', ['find-generic-password', '-s', 'Supabase CLI', '-w'], { encoding: 'utf8' }).trim()
if (raw.startsWith('go-keyring-base64:')) raw = Buffer.from(raw.slice('go-keyring-base64:'.length), 'base64').toString('utf8').trim()
const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
  method: 'POST', headers: { Authorization: `Bearer ${raw}`, 'content-type': 'application/json' },
  body: JSON.stringify({ query: readFileSync(file, 'utf8') }),
})
raw = ''
const text = await res.text()
console.log(JSON.stringify({ status: res.status, body: text.slice(0, 20000) }))
