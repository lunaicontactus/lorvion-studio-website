// EUNGARAGE 2.0 art generation (ElevenLabs /v1/flows/image) — LOCKED until the
// user approves a credit cap in chat.
//
//   node scripts/room_art_gen.mjs --id room_v1 --prompt assets/brand-v2/prompts/room.txt \
//     --ref assets/brand-v2/source/entrance_approved.png,assets/brand-v2/room_layout_reference_2940x1260.png \
//     [--model gpt-image-2.5-flare] [--ar 21:9] [--res 2K] [--quality high] --est 1500
//
// Rules (memory: paid-credit-cap-rule):
// - assets/brand-v2/PAID_CALLS_LOCKED present → stops before reading the key or touching the network.
// - assets/brand-v2/ART_BUDGET.json { "cap": <credits the user named>, "approved": "<date, words>" } is
//   required; the cap is the user's number and is never raised here.
// - every call, ok or not, is written to assets/brand-v2/art_ledger.jsonl with its credits; a call
//   whose estimate would pass the cap is not made.
// - the key comes from ELEVENLABS_API_KEY and is never printed.
import fs from 'node:fs'
import path from 'node:path'

const DIR = 'assets/brand-v2'
if (fs.existsSync(path.join(DIR, 'PAID_CALLS_LOCKED'))) { console.error('LOCKED: paid image calls need the user\'s approved credit cap first.'); process.exit(4) }
const budgetFile = path.join(DIR, 'ART_BUDGET.json')
if (!fs.existsSync(budgetFile)) { console.error('No ART_BUDGET.json: ask the user for a credit cap.'); process.exit(4) }
const { cap } = JSON.parse(fs.readFileSync(budgetFile, 'utf8'))
const LEDGER = path.join(DIR, 'art_ledger.jsonl')
const spent = () => (fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).reduce((s, x) => s + (x.credits ?? 0), 0) : 0)

const a = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, all) => (v.startsWith('--') ? [...acc, [v.slice(2), all[i + 1]]] : acc), []))
if (!a.id || !a.prompt || !a.est) { console.error('need --id --prompt --est'); process.exit(2) }
if (spent() + Number(a.est) > cap) { console.error(`STOP: ${spent()} spent + ~${a.est} would pass the approved cap ${cap}.`); process.exit(5) }
const key = process.env.ELEVENLABS_API_KEY
if (!key) { console.error('ELEVENLABS_API_KEY is not set'); process.exit(3) }

const H = { 'xi-api-key': key, 'content-type': 'application/json' }
const used = async () => { const d = await (await fetch('https://api.elevenlabs.io/v1/user/subscription', { headers: { 'xi-api-key': key } })).json(); return { used: d.character_count, limit: d.character_limit } }
const model = a.model ?? 'gpt-image-2.5-flare'
const body = { model_id: model, prompt: fs.readFileSync(a.prompt, 'utf8').trim(), aspect_ratio: a.ar ?? '21:9', resolution: a.res ?? '2K' }
if (model.startsWith('gpt-image')) body.quality = a.quality ?? 'high'
if (a.ref) body.images = a.ref.split(',').map((f) => ({ type: 'inline_base64', content_base64: fs.readFileSync(f).toString('base64'), mime_type: f.endsWith('.png') ? 'image/png' : f.endsWith('.webp') ? 'image/webp' : 'image/jpeg' }))
const c0 = await used()
const cr = await fetch('https://api.elevenlabs.io/v1/flows/image', { method: 'POST', headers: H, body: JSON.stringify(body) })
const job = await cr.json()
const gen = job.generation_id ?? job.id
let st = null
for (let i = 0; i < 160; i += 1) {
  await new Promise((r) => setTimeout(r, 3000))
  st = await (await fetch(`https://api.elevenlabs.io/v1/flows/image/${gen}`, { headers: { 'xi-api-key': key } })).json()
  if (['completed', 'failed', 'timeout', 'model_error', 'invalid_parameters'].includes(st.status)) break
}
const c1 = await used()
const credits = c1.used - c0.used
const row = { t: new Date().toISOString(), id: a.id, model, ar: body.aspect_ratio, res: body.resolution, refs: a.ref ?? '', gen, credits, status: st?.status }
if (st?.status !== 'completed') { fs.appendFileSync(LEDGER, JSON.stringify({ ...row, ok: false }) + '\n'); console.error(`FAILED ${st?.status} credits ${credits}`); process.exit(1) }
const url = st.images?.[0]?.url ?? st.output?.[0]?.url ?? st.image_url
const buf = Buffer.from(await (await fetch(url)).arrayBuffer())
const out = path.join(DIR, 'generated', `${a.id}.png`)
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, buf)
fs.appendFileSync(LEDGER, JSON.stringify({ ...row, ok: true, file: out }) + '\n')
console.log(JSON.stringify({ out, credits, total: spent(), cap }))
