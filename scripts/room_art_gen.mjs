// EUNGARAGE 2.0 art generation — ElevenLabs Image API (/v1/flows/image) ONLY.
// (11-26: never Meshy, never Higgsfield — memory image-gen-elevenlabs-only.)
//
//   node scripts/room_art_gen.mjs --id room_v1 --prompt assets/brand-v2/prompts/room.txt \
//     --ref assets/brand-v2/source/entrance_approved.png,assets/brand-v2/room_layout_reference_2940x1260.png \
//     [--model gpt-image-2.5-flare] [--ar 2:1] [--res 2K] [--quality high] --est 2200
//
// Rules (memory: paid-credit-cap-rule):
// - assets/brand-v2/PAID_CALLS_LOCKED present → stops before reading the key or touching the network.
// - assets/brand-v2/ART_BUDGET.json { "cap": <credits the user named>, "approved": "…" } is required;
//   the cap is the user's number and is never raised here.
// - every call, ok or not, is written to assets/brand-v2/art_ledger.jsonl with the account's usage
//   before and after (the account is shared with other projects, so a delta can include their use);
//   a call whose estimate would pass the cap is not made. One image per call, no automatic retries.
// - the key comes from ELEVENLABS_API_KEY and is never printed; signed URLs are not printed either.
import fs from 'node:fs'
import path from 'node:path'

const DIR = 'assets/brand-v2'
if (fs.existsSync(path.join(DIR, 'PAID_CALLS_LOCKED'))) { console.error('LOCKED: paid image calls need the user\'s approved credit cap first.'); process.exit(4) }
const budgetFile = path.join(DIR, 'ART_BUDGET.json')
if (!fs.existsSync(budgetFile)) { console.error('No ART_BUDGET.json: ask the user for a credit cap.'); process.exit(4) }
const { cap } = JSON.parse(fs.readFileSync(budgetFile, 'utf8'))
const LEDGER = path.join(DIR, 'art_ledger.jsonl')
const rows = () => (fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])

const a = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, all) => (v.startsWith('--') ? [...acc, [v.slice(2), all[i + 1]]] : acc), []))
if (!a.id || !a.prompt || !a.est) { console.error('need --id --prompt --est'); process.exit(2) }
const key = process.env.ELEVENLABS_API_KEY
if (!key) { console.error('ELEVENLABS_API_KEY is not set'); process.exit(3) }
const BASE = 'https://api.elevenlabs.io'
const H = { 'xi-api-key': key }
// What has really been spent on images since the approval: the account's own
// usage by model (shared account → includes any other project's image use, so
// this errs on the safe side). The ledger's per-call deltas overlap when calls
// run in parallel and are kept only as a record.
const { since } = JSON.parse(fs.readFileSync(budgetFile, 'utf8'))
async function realSpent() {
  const start = Date.parse(since ?? '2026-11-26T11:00:00Z')
  const j = await (await fetch(`${BASE}/v1/usage/character-stats?start_unix=${start}&end_unix=${Date.now()}&breakdown_type=model&aggregation_interval=day`, { headers: H })).json()
  return Object.entries(j.usage ?? {}).filter(([k]) => /image|seedream/.test(k)).reduce((s, [, v]) => s + v.reduce((x, y) => x + y, 0), 0)
}
const real0 = await realSpent()
// …and usage is booked late: never trust it alone. Every call of this round counts for at
// least its estimate, whatever the account says so far.
const booked = rows().filter((x) => Date.parse(x.t) >= Date.parse(since ?? 0)).reduce((s, x) => s + Math.max(x.credits ?? 0, x.ok === false ? 0 : x.est ?? 0), 0)
const real = Math.max(real0, booked)
if (real + Number(a.est) > cap) { console.error(`STOP: ${real} really spent on images + ~${a.est} would pass the approved cap ${cap}.`); process.exit(5) }
const used = async () => (await (await fetch(`${BASE}/v1/user/subscription`, { headers: H })).json()).character_count

// References are uploaded once and their asset ids kept (same file → same id).
const ASSETS = path.join(DIR, 'eleven_assets.json')
const assetIds = fs.existsSync(ASSETS) ? JSON.parse(fs.readFileSync(ASSETS, 'utf8')) : {}
async function assetFor(file) {
  const st = fs.statSync(file)
  const k = `${file}:${st.size}:${Math.round(st.mtimeMs)}`
  if (assetIds[k]) return assetIds[k]
  const fd = new FormData()
  const mime = file.endsWith('.png') ? 'image/png' : file.endsWith('.webp') ? 'image/webp' : 'image/jpeg'
  fd.append('asset', new Blob([fs.readFileSync(file)], { type: mime }), path.basename(file))
  fd.append('name', path.basename(file))
  const r = await fetch(`${BASE}/v1/assets`, { method: 'POST', headers: H, body: fd })
  const j = await r.json()
  if (!r.ok) throw new Error(`upload ${path.basename(file)}: http ${r.status} ${JSON.stringify(j).slice(0, 200)}`)
  assetIds[k] = j.asset_id
  fs.writeFileSync(ASSETS, JSON.stringify(assetIds, null, 2))
  return j.asset_id
}

const model = a.model ?? 'gpt-image-2.5-flare'
const body = { model_id: model, prompt: fs.readFileSync(a.prompt, 'utf8').trim(), aspect_ratio: a.ar ?? '2:1', resolution: a.res ?? '2K' }
if (model.startsWith('gpt-image')) body.quality = a.quality ?? 'high'
const refs = a.ref ? a.ref.split(',') : []
const images = []
for (const f of refs) images.push({ type: 'asset', asset_id: await assetFor(f) })
if (a.gen) for (const g of a.gen.split(',')) images.push({ type: 'generation', generation_id: g })
if (images.length) body.images = images

const c0 = await used()
const row = { t: new Date().toISOString(), id: a.id, model, ar: body.aspect_ratio, res: body.resolution, refs: refs.map((f) => path.basename(f)).join(','), est: Number(a.est), used_before: c0 }
const cr = await fetch(`${BASE}/v1/flows/image`, { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify(body) })
const job = await cr.json()
if (!cr.ok) {
  const c1 = await used()
  fs.appendFileSync(LEDGER, JSON.stringify({ ...row, ok: false, credits: c1 - c0, used_after: c1, error: `create http ${cr.status} ${JSON.stringify(job).slice(0, 200)}` }) + '\n')
  console.error(`create failed http ${cr.status}: ${JSON.stringify(job).slice(0, 300)}`)
  process.exit(1)
}
const gen = job.id ?? job.generation_id
let st = job
for (let i = 0; i < 150 && (st.status === 'pending' || st.status === 'generating' || st.status === 'queued'); i += 1) {
  await new Promise((r) => setTimeout(r, i < 30 ? 2500 : 6000))
  st = await (await fetch(`${BASE}/v1/flows/image/${gen}`, { headers: H })).json()
}
// Usage is sometimes booked a little after completion: wait briefly before reading it.
await new Promise((r) => setTimeout(r, 4000))
const c1 = await used()
const credits = c1 - c0
if (st.status !== 'completed') {
  fs.appendFileSync(LEDGER, JSON.stringify({ ...row, gen, ok: false, credits, used_after: c1, status: st.status, error: `${st.failure_reason ?? ''} ${st.error_message ?? ''}`.trim() }) + '\n')
  console.error(`FAILED ${st.status} ${st.failure_reason ?? ''} credits ${credits}`)
  process.exit(1)
}
const url = st.content_url ?? st.images?.[0]?.url ?? st.output?.[0]?.url
const buf = Buffer.from(await (await fetch(url)).arrayBuffer())
const out = path.join(DIR, 'generated', `${a.id}.png`)
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, buf)
fs.appendFileSync(LEDGER, JSON.stringify({ ...row, gen, ok: true, credits, used_after: c1, file: out, bytes: buf.length, mime: st.content_mime_type }) + '\n')
console.log(JSON.stringify({ out, gen, credits, round_before: real, cap }))
