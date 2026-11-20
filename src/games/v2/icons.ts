/**
 * Little drawings for the arcade's games (EUNGARAGE 2.0), drawn in code so
 * nothing new has to be painted: light bulbs, stars, a sleepy cloud, a paw
 * print, a fish treat, notes. All decorative — every one sits in a button or
 * a cell that says in words what it is.
 */
export const BULB = `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="20" r="17" fill="#fff6b8" opacity=".75"/><path d="M24 7a12 12 0 0 0-7 21.7c1.4 1 2 2.3 2 3.8V34h10v-1.5c0-1.5.6-2.8 2-3.8A12 12 0 0 0 24 7z" fill="#ffd84d" stroke="#b9871c" stroke-width="2"/><rect x="19" y="35" width="10" height="5" rx="2" fill="#d9c9f2" stroke="#8c76b8" stroke-width="1.6"/><path d="M21 43h6" stroke="#8c76b8" stroke-width="2.4" stroke-linecap="round"/><path d="M19 16c1.5-2.6 4-3.6 6-3.5" stroke="#fff" stroke-width="2.6" stroke-linecap="round" fill="none"/></svg>`

export const STAR = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 4l5.6 12.2 13.3 1.5-9.9 9 2.8 13.1L24 33.2l-11.8 6.6 2.8-13.1-9.9-9 13.3-1.5z" fill="#ffb3d1" stroke="#c4467e" stroke-width="2.2" stroke-linejoin="round"/><circle cx="19" cy="22" r="1.8" fill="#6b2a45"/><circle cx="29" cy="22" r="1.8" fill="#6b2a45"/><path d="M21.5 26.5q2.5 2 5 0" stroke="#6b2a45" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>`

export const BIG = `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="20" r="19" fill="#ffe27a" opacity=".55"/><path d="M24 6a13 13 0 0 0-7.6 23.6c1.5 1.1 2.1 2.4 2.1 4V35h11v-1.4c0-1.6.6-2.9 2.1-4A13 13 0 0 0 24 6z" fill="#ffc21f" stroke="#a8700c" stroke-width="2.2"/><rect x="18.5" y="36" width="11" height="5" rx="2" fill="#ffd6e7" stroke="#c4467e" stroke-width="1.6"/><path d="M24 12l1.8 4 4.2.4-3.2 2.8 1 4.2-3.8-2.2-3.8 2.2 1-4.2-3.2-2.8 4.2-.4z" fill="#fff"/><path d="M5 9l3 1M43 9l-3 1M3 22h4M45 22h-4" stroke="#ffb000" stroke-width="2.4" stroke-linecap="round"/></svg>`

export const CLOUD = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M13 36a8 8 0 0 1-1-15.9A11 11 0 0 1 33 16a8.5 8.5 0 0 1 3 20z" fill="#d9d4e8" stroke="#7d7396" stroke-width="2"/><path d="M17 27q2 1.6 4 0M27 27q2 1.6 4 0" stroke="#4f4766" stroke-width="1.8" fill="none" stroke-linecap="round"/><text x="35" y="12" font-size="9" font-weight="700" fill="#7d7396" font-family="sans-serif">z</text><text x="40" y="7" font-size="7" font-weight="700" fill="#7d7396" font-family="sans-serif">z</text></svg>`

/** A cat's paw print, pointing up; turned with CSS to point somewhere. */
export const PAW = `<svg viewBox="0 0 32 32" aria-hidden="true"><ellipse cx="16" cy="20" rx="7" ry="6" fill="currentColor"/><ellipse cx="8.5" cy="12.5" rx="2.6" ry="3.2" fill="currentColor"/><ellipse cx="13.5" cy="8" rx="2.6" ry="3.3" fill="currentColor"/><ellipse cx="18.5" cy="8" rx="2.6" ry="3.3" fill="currentColor"/><ellipse cx="23.5" cy="12.5" rx="2.6" ry="3.2" fill="currentColor"/></svg>`

/** REVEN's treat: a little fish biscuit. */
export const TREAT = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 24c6-9 18-11 27-4l7-5v18l-7-5c-9 7-21 5-27-4z" fill="#ffc38a" stroke="#b5642a" stroke-width="2.2" stroke-linejoin="round"/><circle cx="16" cy="22" r="2" fill="#5a2e14"/><path d="M22 18q3 6 0 12M27 19q2.4 5 0 10" stroke="#e08a4c" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M38 6l1.5 3.2 3.5.4-2.6 2.3.8 3.4-3.2-1.8-3.2 1.8.8-3.4-2.6-2.3 3.5-.4z" fill="#ffd84d"/></svg>`

/** Things in REVEN's room, so the floor is somewhere and not a chessboard. */
export const DECOR: readonly string[] = [
  // cushion
  `<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="5" y="11" width="22" height="13" rx="6" fill="#ffd6e4" stroke="#d07a9b" stroke-width="1.6"/><path d="M10 17.5h12" stroke="#d07a9b" stroke-width="1.4" stroke-dasharray="2 2"/></svg>`,
  // box
  `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 12l10-4 10 4v12l-10 4-10-4z" fill="#f6dcb5" stroke="#b28a55" stroke-width="1.6" stroke-linejoin="round"/><path d="M6 12l10 4 10-4M16 16v12" stroke="#b28a55" stroke-width="1.4" fill="none"/></svg>`,
  // yarn
  `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="17" r="9" fill="#e7ddff" stroke="#8c76b8" stroke-width="1.6"/><path d="M9 13q7 2 13 11M11 23q4-8 12-11M14 9q3 7 1 16" stroke="#8c76b8" stroke-width="1.2" fill="none"/></svg>`,
  // plant
  `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M11 20h10l-1.5 8h-7z" fill="#ffd6b0" stroke="#b97a4a" stroke-width="1.5"/><path d="M16 20c0-6-5-9-8-9 0 4 3 8 8 9zM16 20c0-6 5-10 8-10 0 5-3 9-8 10z" fill="#bfeed6" stroke="#4f9c78" stroke-width="1.4"/></svg>`,
  // rug corner
  `<svg viewBox="0 0 32 32" aria-hidden="true"><ellipse cx="16" cy="18" rx="11" ry="6" fill="#d8ecff" stroke="#6f97c4" stroke-width="1.5"/><ellipse cx="16" cy="18" rx="6" ry="3" fill="none" stroke="#6f97c4" stroke-width="1.2"/></svg>`,
  // slipper-ish mug
  `<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="9" y="12" width="12" height="13" rx="3" fill="#fff1b8" stroke="#b9971c" stroke-width="1.5"/><path d="M21 15h2.5a3 3 0 0 1 0 6H21" fill="none" stroke="#b9971c" stroke-width="1.5"/></svg>`,
]

/** YOMI's note heads, one colour per lane. */
export const NOTE = `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M20 5v15.5a5.5 4.5 0 1 1-2.6-3.8V9.5l9-2.5v4l-6.4 1.8" fill="currentColor"/></svg>`
