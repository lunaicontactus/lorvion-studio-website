#!/usr/bin/env node
// No server secret may ship to browsers. Scans a build folder (default dist)
// for Supabase secret keys: the new `sb_secret_…` keys, and any JWT whose
// payload says role service_role (the legacy server key). The public anon /
// publishable key is allowed — it is meant for the browser.
//
//   node scripts/secret-scan.mjs dist-v2-live
// Exit 1 and the file name on any hit; prints nothing of the key itself.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'

const dir = process.argv[2] ?? 'dist'
const TEXT = new Set(['.js', '.mjs', '.css', '.html', '.json', '.map', '.txt', '.xml', '.webmanifest', '.svg'])
const hits = []
let files = 0
let publicKeys = 0

function walk(d) {
  for (const name of readdirSync(d)) {
    const p = join(d, name)
    if (statSync(p).isDirectory()) { walk(p); continue }
    if (!TEXT.has(extname(name))) continue
    files++
    const s = readFileSync(p, 'utf8')
    if (/sb_secret_[A-Za-z0-9_-]{8,}/.test(s)) hits.push(`${p}: an sb_secret_ key`)
    for (const m of s.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g)) {
      try {
        const payload = JSON.parse(Buffer.from(m[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'))
        if (payload.role === 'service_role') hits.push(`${p}: a service_role JWT`)
        else if (payload.role === 'anon') publicKeys++
      } catch { /* not a JWT */ }
    }
    if (/sb_publishable_[A-Za-z0-9_-]{8,}/.test(s)) publicKeys++
  }
}
walk(dir)
if (hits.length) {
  for (const h of hits) console.error(`::error::${h} — a server key would ship to every visitor`)
  process.exitCode = 1
} else {
  console.log(`secret-scan: ${files} files in ${dir}, no server key (public keys seen: ${publicKeys})`)
}
