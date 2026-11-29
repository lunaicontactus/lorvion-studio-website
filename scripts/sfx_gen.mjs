// EUNGARAGE 2.0 sound effects — ElevenLabs Sound Effects API (/v1/sound-generation).
//
//   node scripts/sfx_gen.mjs --id cat_meow --text "a small kitten…" --duration 1 [--loop] [--influence 0.5] --est 200
//
// Writes assets/sfx-src/<id>.pcm (44.1 kHz 16-bit interleaved stereo, raw) for scripts/sfx_finish.py to trim,
// level, fade and encode into public/assets/audio/sfx/<id>.m4a.
//
// Rules (memory: paid-credit-cap-rule): the cap is the user's number in
// assets/sfx-src/SOUND_BUDGET.json and is never raised here; every call is
// written to assets/sfx-src/sound_ledger.jsonl with the account's usage before
// and after (shared account: deltas may include other projects); a call whose
// estimate would pass the cap is not made; no automatic retries. The key comes
// from ELEVENLABS_API_KEY and is never printed.
import fs from 'node:fs'
import path from 'node:path'

const DIR = 'assets/sfx-src'
const budget = path.join(DIR, 'SOUND_BUDGET.json')
if (!fs.existsSync(budget)) { console.error('No SOUND_BUDGET.json: ask the user for a credit cap.'); process.exit(4) }
const { cap } = JSON.parse(fs.readFileSync(budget, 'utf8'))
const LEDGER = path.join(DIR, 'sound_ledger.jsonl')
const spent = () => (fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).reduce((s, x) => s + Math.max(0, x.credits ?? 0), 0) : 0)

const argv = process.argv.slice(2)
const a = {}
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue
  const k = argv[i].slice(2)
  const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true
  a[k] = v
}
if (!a.id || !a.text || !a.est) { console.error('need --id --text --est'); process.exit(2) }
if (spent() + Number(a.est) > cap) { console.error(`STOP: ${spent()} spent + ~${a.est} would pass the approved cap ${cap}.`); process.exit(5) }
const key = process.env.ELEVENLABS_API_KEY
if (!key) { console.error('ELEVENLABS_API_KEY is not set'); process.exit(3) }
const H = { 'xi-api-key': key }
const used = async () => (await (await fetch('https://api.elevenlabs.io/v1/user/subscription', { headers: H })).json()).character_count

const body = { text: String(a.text), model_id: 'eleven_text_to_sound_v2', prompt_influence: Number(a.influence ?? 0.55) }
if (a.duration) body.duration_seconds = Number(a.duration)
if (a.loop) body.loop = true
const c0 = await used()
const r = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=pcm_44100', {
  method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify(body),
})
const buf = Buffer.from(await r.arrayBuffer())
await new Promise((res) => setTimeout(res, 3000))
const c1 = await used()
const row = { t: new Date().toISOString(), id: a.id, text: body.text, duration: body.duration_seconds ?? null, loop: !!body.loop, est: Number(a.est), used_before: c0, used_after: c1, credits: c1 - c0 }
if (!r.ok) {
  fs.appendFileSync(LEDGER, JSON.stringify({ ...row, ok: false, error: `http ${r.status} ${buf.toString('utf8').slice(0, 200)}` }) + '\n')
  console.error(`FAILED http ${r.status}: ${buf.toString('utf8').slice(0, 200)}`)
  process.exit(1)
}
const out = path.join(DIR, `${a.id}.pcm`)
fs.writeFileSync(out, buf)
fs.appendFileSync(LEDGER, JSON.stringify({ ...row, ok: true, file: out, bytes: buf.length }) + '\n')
console.log(JSON.stringify({ out, seconds: +(buf.length / 4 / 44100).toFixed(2), credits: c1 - c0, total: spent(), cap }))
