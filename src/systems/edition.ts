/**
 * Which edition of the site this is: EUNGARAGE 2.0 (`vite --mode v2`) or the
 * first one. One answer for the browser and for the build's prerender:
 *  - in the browser, every 2.0 page says so in its markup (`<html data-v2>`,
 *    vite.config.ts v2Shell), before any script runs;
 *  - while prerendering (node), vite.config.ts sets EG_V2.
 * Data that differs between the two (which records the archive shows, which
 * logo files the press page offers) asks here, so 2.0 never shows the first
 * edition's pictures by accident.
 */
export const isV2 = (): boolean =>
  (typeof document !== 'undefined' && document.documentElement.hasAttribute('data-v2')) ||
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.['EG_V2'] === '1'

/**
 * 12-17 (Search Console): 2.0 folded the public archive into the album, and
 * /archive.html now only forwards there (noindex). A link inside the site goes
 * to the album itself, so search engines are never sent through the old
 * address. The first edition keeps its own archive page.
 */
export const siteHref = (href: string): string =>
  isV2() && /^\/archive\.html(?:#.*)?$/.test(href) ? '/photo.html' : href
