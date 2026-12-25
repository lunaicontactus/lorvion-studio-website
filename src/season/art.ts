/**
 * The new-year drawings, as SVG text. Drawn here by hand in the crew's own
 * manner — round shapes, a soft dark-rose line, pastel fills — so they sit in
 * the pictures without a new picture being made.
 */
const LINE = '#8f2f4f'

/** A little red knitted hat with a woolly brim and a pom-pom. */
export const HAT_SVG = `<svg viewBox="0 0 64 58" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
  <path d="M9 42 C8 16 56 16 55 42 Z" fill="#ee5266" stroke="${LINE}" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M17 31 q4 -4 8 0 t8 0 t8 0 t8 0" fill="none" stroke="#ffd7dd" stroke-width="2" stroke-linecap="round" opacity=".85"/>
  <path d="M22 23 q5 -5 10 0 t10 0" fill="none" stroke="#ffd7dd" stroke-width="2" stroke-linecap="round" opacity=".7"/>
  <g fill="#fffaf4" stroke="${LINE}" stroke-width="2">
    <circle cx="11" cy="44" r="7"/><circle cx="22" cy="46" r="7.5"/><circle cx="32" cy="47" r="7.5"/><circle cx="42" cy="46" r="7.5"/><circle cx="53" cy="44" r="7"/>
  </g>
  <g fill="#fffaf4"><circle cx="16.5" cy="45" r="5.6"/><circle cx="27" cy="46.5" r="6"/><circle cx="37" cy="46.5" r="6"/><circle cx="47.5" cy="45" r="5.6"/></g>
  <circle cx="32" cy="11" r="8" fill="#fffaf4" stroke="${LINE}" stroke-width="2.2"/>
  <circle cx="29.5" cy="8.5" r="2.2" fill="#fff"/>
</svg>`

/** The red sheep doll: woolly red body, cream face, a gold bell, a "2027" tag. */
export const SHEEP_SVG = `<svg viewBox="0 0 140 132" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
  <ellipse cx="70" cy="122" rx="46" ry="7" fill="rgba(80,40,70,.18)"/>
  <g fill="#fff3e6" stroke="${LINE}" stroke-width="3" stroke-linejoin="round">
    <rect x="42" y="96" width="16" height="24" rx="8"/><rect x="82" y="96" width="16" height="24" rx="8"/>
  </g>
  <g fill="#ef5568" stroke="${LINE}" stroke-width="3">
    <circle cx="38" cy="78" r="19"/><circle cx="102" cy="78" r="19"/><circle cx="52" cy="96" r="17"/><circle cx="88" cy="96" r="17"/>
    <circle cx="44" cy="54" r="18"/><circle cx="96" cy="54" r="18"/><circle cx="70" cy="42" r="20"/><circle cx="70" cy="98" r="16"/>
  </g>
  <g fill="#ef5568"><circle cx="70" cy="74" r="34"/><circle cx="46" cy="66" r="17"/><circle cx="94" cy="66" r="17"/><circle cx="54" cy="90" r="15"/><circle cx="86" cy="90" r="15"/></g>
  <g fill="#ff8f9c" opacity=".75"><circle cx="50" cy="46" r="5"/><circle cx="84" cy="38" r="4"/><circle cx="100" cy="70" r="4.5"/><circle cx="40" cy="84" r="4"/></g>
  <g fill="#ffe1c9" stroke="${LINE}" stroke-width="3" stroke-linejoin="round">
    <ellipse cx="37" cy="62" rx="11" ry="6.5" transform="rotate(-24 37 62)"/><ellipse cx="103" cy="62" rx="11" ry="6.5" transform="rotate(24 103 62)"/>
  </g>
  <ellipse cx="70" cy="70" rx="27" ry="23" fill="#fff3e6" stroke="${LINE}" stroke-width="3"/>
  <g fill="#ef5568" stroke="${LINE}" stroke-width="2.6"><circle cx="58" cy="48" r="8"/><circle cx="70" cy="45" r="9"/><circle cx="82" cy="48" r="8"/></g>
  <g fill="#4a2038"><ellipse cx="59" cy="68" rx="3.6" ry="4.4"/><ellipse cx="81" cy="68" rx="3.6" ry="4.4"/></g>
  <g fill="#fff"><circle cx="60.2" cy="66.4" r="1.3"/><circle cx="82.2" cy="66.4" r="1.3"/></g>
  <g fill="#ffb3c4" opacity=".9"><ellipse cx="51" cy="76" rx="5" ry="3.4"/><ellipse cx="89" cy="76" rx="5" ry="3.4"/></g>
  <path d="M64 75 q3 4 6 0 q3 4 6 0" fill="none" stroke="${LINE}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M52 91 q18 9 36 0" fill="none" stroke="#fff3e6" stroke-width="5" stroke-linecap="round"/>
  <circle cx="70" cy="99" r="7" fill="#ffd166" stroke="${LINE}" stroke-width="2.6"/>
  <path d="M65.5 99 h9 M70 99 v4.5" stroke="${LINE}" stroke-width="2" stroke-linecap="round"/>
  <g transform="rotate(10 112 104)">
    <path d="M100 96 h26 a3 3 0 0 1 3 3 v12 a3 3 0 0 1 -3 3 h-26 l-6 -9 z" fill="#fff8ea" stroke="${LINE}" stroke-width="2.4" stroke-linejoin="round"/>
    <text x="114" y="109.5" text-anchor="middle" font-family="ui-rounded, 'Arial Rounded MT Bold', system-ui, sans-serif" font-size="10" font-weight="800" fill="#b03c5c">2027</text>
  </g>
</svg>`

const BULBS = ['#ff6b81', '#ffd166', '#7bdcb5', '#8ec5ff', '#ff9ecb'] as const

/**
 * A string of lights `width` px wide: a wire that sags between pegs, a bulb
 * every so often, each with its own place in the twinkle.
 */
export function garlandSvg(width: number, height = 30): string {
  const w = Math.max(120, Math.round(width))
  const spans = Math.max(1, Math.round(w / 190))
  const span = w / spans
  const sag = height - 20
  let wire = 'M0 3'
  const bulbs: string[] = []
  let n = 0
  for (let i = 0; i < spans; i++) {
    const x0 = i * span
    wire += ` Q${(x0 + span / 2).toFixed(1)} ${(3 + sag * 2).toFixed(1)} ${(x0 + span).toFixed(1)} 3`
    const count = Math.max(2, Math.round(span / 46))
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count
      const x = x0 + span * t
      const y = 3 + sag * 4 * t * (1 - t)       // the wire's own curve at t
      const c = BULBS[n % BULBS.length]!
      bulbs.push(`<g class="ny-bulb" style="--i:${n % 7}"><rect x="${(x - 2.2).toFixed(1)}" y="${(y - 1).toFixed(1)}" width="4.4" height="4" rx="1" fill="#7a5a6a"/><ellipse cx="${x.toFixed(1)}" cy="${(y + 7.5).toFixed(1)}" rx="4.6" ry="5.8" fill="${c}"/><ellipse class="ny-bulb__glow" cx="${x.toFixed(1)}" cy="${(y + 7.5).toFixed(1)}" rx="9" ry="10" fill="${c}"/><ellipse cx="${(x - 1.4).toFixed(1)}" cy="${(y + 5.4).toFixed(1)}" rx="1.3" ry="1.9" fill="#fff" opacity=".8"/></g>`)
      n++
    }
  }
  return `<svg class="ny-garland" viewBox="0 0 ${w} ${height}" width="${w}" height="${height}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="${wire}" fill="none" stroke="#7a5a6a" stroke-width="1.6" stroke-linecap="round"/>${bulbs.join('')}</svg>`
}
