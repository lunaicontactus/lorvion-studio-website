/**
 * The 2027 new-year dressing (12-26, the user's direction): snow and a string
 * of lights outside the garage, a small red sheep — 2027 is the year of the
 * red sheep — the crew in little hats, and a place to leave a wish for the
 * year. Everything is drawn by the page (SVG, canvas, CSS); no picture was
 * generated for it.
 *
 * This file is the part every page loads: whether the dressing is on. The
 * dressing itself (src/season/newyear.ts) is fetched only when it is.
 *
 *   on from 2026-12-26 00:00 to 2027-02-08 00:00, Korean time — the solar new
 *   year through the lunar one (2027-02-06) and the day after;
 *   `?season=newyear` shows it at any date and `?season=off` hides it, for
 *   this page view only (looking at it early, and the tests).
 */
export const NEW_YEAR_FROM = Date.parse('2026-12-26T00:00:00+09:00')
export const NEW_YEAR_UNTIL = Date.parse('2027-02-08T00:00:00+09:00')

export function newYearActive(now: number = Date.now(), search: string = typeof location === 'undefined' ? '' : location.search): boolean {
  const asked = new URLSearchParams(search).get('season')
  if (asked === 'off') return false
  if (asked === 'newyear') return true
  return now >= NEW_YEAR_FROM && now < NEW_YEAR_UNTIL
}
