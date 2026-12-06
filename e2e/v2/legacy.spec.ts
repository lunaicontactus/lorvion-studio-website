import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * EUNGARAGE 2.0 — nothing of the first edition's look may turn up (11-28).
 *
 * "No console errors and no broken images" is not the same as "the right
 * pictures". The home page was the new design while every piece of furniture
 * opened a panel made of the first garage's knitted furniture, the album
 * still had the old crew, and the header logo was put back by a script.
 * So this does what a visitor does — every page, every thing in the garage,
 * every crew member's menu, every game from its ready card to its end — and
 * fails on any request for a first-edition picture, on any furniture panel
 * opening, and on the three places a visitor could still get to the old worlds.
 *
 * What counts as first-edition (retired from 2.0; the files stay in the
 * repository for the first edition's build):
 *   garage/ (the first room and its props)   alley/ (the first entrance)
 *   dokkaebi/, dokkaebi-v2/, dokka/ (the first crews)   playground/, archive/ (the old worlds)
 *   wip/   brand/eungarage_* and brand/v2/ marks (ribbon.svg is a 2.0 ornament)
 *   the first favicon / icon / og-image
 * The games' own art (works/, artwork/, public-archive/) is theirs and stays.
 */
const LEGACY = /\/assets\/images\/(garage\/|alley\/|dokkaebi\/|dokkaebi-v2\/|dokka\/|playground\/|wip\/|archive\/|brand\/eungarage_|brand\/v2\/(?!ribbon\.svg)|og-image\.jpg|favicon|icon-\d)|\/apple-touch-icon\.png|\/manifest\.webmanifest/

const PAGES = ['/', '/crew.html', '/studio.html', '/works.html', '/works/lunai.html', '/works/wormup.html', '/works/codetta.html', '/works/liminal.html', '/works/lumiora.html', '/works/rubato.html',
  '/arcade.html', '/stars.html', '/stars.html?from=telescope', '/guestbook.html', '/photo.html', '/diary.html', '/radio.html', '/press.html', '/settings.html',
  '/contact.html', '/support.html', '/privacy.html', '/terms.html', '/community-guidelines.html', '/account-deletion.html', '/admin.html', '/no-such-page.html']

function watch(page: Page): string[] {
  const seen: string[] = []
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (LEGACY.test(u.pathname)) seen.push(u.pathname)
  })
  return seen
}

async function enter(page: Page): Promise<void> {
  await page.goto('/', { waitUntil: 'load' })
  await page.locator('[data-alley-enter]').click()
  await expect(page.locator('[data-mh]')).toBeVisible({ timeout: 20_000 })
  await page.waitForFunction(() => document.querySelectorAll('[data-object]').length > 0)
  await page.waitForTimeout(2500)
}

test('every page, scrolled to its end: no first-edition picture is fetched', async ({ page }) => {
  test.setTimeout(240_000)
  const seen = watch(page)
  for (const path of PAGES) {
    // Firefox on CI never reported `load` for the preview server's 404 answer (11-28, the 25 pages
    // before it all loaded): the document is enough to read what it asks for; its pictures get 10 s.
    await page.goto(path, { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('load', { timeout: 10_000 }).catch(() => undefined)
    const h = await page.evaluate(() => document.documentElement.scrollHeight)
    for (let y = 0; y < h; y += 900) { await page.evaluate((yy) => scrollTo(0, yy), y); await page.waitForTimeout(60) }
    // the pictures a page shows are the ones it names, too (lazy ones that never scrolled in)
    const named = await page.evaluate(() => [...document.querySelectorAll('img')].map((i) => i.getAttribute('src') ?? '').concat(
      [...document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="manifest"], meta[property="og:image"]')].map((e) => e.getAttribute('href') ?? e.getAttribute('content') ?? '')))
    for (const n of named) { try { const u = new URL(n, 'http://x'); if (LEGACY.test(u.pathname)) seen.push(`${path} names ${u.pathname}`) } catch { /* not a url */ } }
  }
  // the album and the archive are one page now: the archive's old address takes its visitor there
  await page.goto('/archive.html')
  await page.waitForURL('**/photo.html')
  expect(seen).toEqual([])
})

test('the garage: every thing a visitor can press goes somewhere new, and no furniture panel opens', async ({ page }) => {
  test.setTimeout(300_000)
  const seen = watch(page)
  await enter(page)
  const ids = await page.$$eval('[data-object]', (els) => els.map((e) => (e as HTMLElement).dataset['object'] ?? ''))
  // What is pressable is decided, not accidental (src/data/roomArt.ts).
  expect(ids.sort()).toEqual(['arcade', 'pc', 'picture-crew', 'poster-codetta', 'poster-liminal', 'poster-lunai', 'poster-wormup', 'radio', 'shelf', 'telescope', 'workbench'])
  const went: Record<string, string> = {}
  for (const id of ids) {
    await enter(page)
    const t = page.locator(`[data-object="${id}"]`)
    await t.focus()
    await page.waitForTimeout(250)
    await t.press('Enter')
    await page.waitForFunction(() => location.pathname !== '/' || !!document.querySelector('[data-game-picker], [data-game-shell]') || !!document.querySelector('[data-panel-root]:not([hidden])'), null, { timeout: 8000 }).catch(() => undefined)
    await page.waitForTimeout(600)
    const st = await page.evaluate(() => ({ path: location.pathname, panel: !!document.querySelector('[data-panel-root]:not([hidden])'), game: !!document.querySelector('[data-game-picker], [data-game-shell]') }))
    expect(st.panel, `${id} opened a first-garage panel`).toBe(false)
    went[id] = st.game ? 'games' : st.path
  }
  expect(went).toEqual({
    arcade: 'games', telescope: '/stars.html', pc: '/works.html', shelf: '/photo.html', workbench: '/diary.html', radio: '/radio.html',
    // 11-28: the four main works' official posters, and the crew's picture in the wooden frame
    'poster-lunai': '/works/lunai.html', 'poster-wormup': '/works/wormup.html', 'poster-codetta': '/works/codetta.html', 'poster-liminal': '/works/liminal.html', 'picture-crew': '/crew.html',
  })
  expect(seen).toEqual([])
})

test('the crew: each one answers with the 2.0 menu, and a minute in the room fetches nothing old', async ({ page }) => {
  test.setTimeout(240_000)
  const seen = watch(page)
  await enter(page)
  // whoever is out in the room right now (some are away; they are not pressed)
  const crew = await page.$$eval('.npc:not([style*="opacity: 0"])', (els) => els.filter((e) => { const r = e.querySelector('.npc__hit')?.getBoundingClientRect(); return !!r && r.width > 0 && r.right > 0 && r.left < innerWidth }).map((e) => (e as HTMLElement).dataset['npc'] ?? ''))
  expect(crew.length).toBeGreaterThanOrEqual(3)
  let menus = 0
  for (const id of crew) {
    const hit = page.locator(`.npc[data-npc="${id}"] .npc__hit`)
    if (!(await hit.click({ force: true, timeout: 4000 }).then(() => true, () => false))) continue
    const menu = page.locator('[data-crew-menu]')
    if (await menu.count()) {
      menus++
      await menu.locator('[data-act="talk"]').click({ timeout: 3000 }).catch(() => undefined)
      await page.waitForTimeout(700)
      await page.keyboard.press('Escape')
    }
    await page.waitForTimeout(300)
  }
  expect(menus).toBeGreaterThanOrEqual(3)
  await page.waitForTimeout(45_000)
  expect(seen).toEqual([])
})

test('every arcade game, from its card to play: no first-edition picture', async ({ page }) => {
  test.setTimeout(300_000)
  const seen = watch(page)
  // Evidence (12-06: once on CI's macOS WebKit the move from the story game to the rhythm game never
  // began — the story game still on screen — until the 300 s test limit; 28 of 28 such moves locally
  // took 30–170 ms with nothing left loading). A move gets 60 s, and if it hangs, what was still
  // loading, where the page is and what it says is printed before the test fails.
  const loading = new Map<object, string>()
  page.on('request', (r) => loading.set(r, `${r.method()} ${r.resourceType()} ${r.url().replace(/^https?:\/\/[^/]+/, '').slice(0, 60)}`))
  page.on('requestfinished', (r) => loading.delete(r))
  page.on('requestfailed', (r) => loading.delete(r))
  for (const id of ['ideas', 'memory', 'treat', 'story', 'rhythm', 'starfall', 'bugs']) {
    const t = Date.now()
    const before = [...loading.values()]
    try {
      await page.goto(`/?play=${id}#garage`, { waitUntil: 'load', timeout: 60_000 })
    } catch (e) {
      const state = await Promise.race([page.evaluate(() => `${location.href} readyState=${document.readyState} state=${document.querySelector('.game-layer')?.getAttribute('data-state')}`).catch((x: Error) => `evaluate failed: ${x.message.split('\n')[0]}`), new Promise<string>((r) => setTimeout(() => r('evaluate did not answer in 5 s'), 5000))])
      console.log(`MOVE HUNG to ${id} after ${Date.now() - t} ms: url ${page.url()}; page: ${state}; loading before the move: [${before.join(' | ')}]; loading now: [${[...loading.values()].join(' | ')}]`)
      throw e
    }
    await page.locator('[data-game-start]').click({ timeout: 30_000 })
    await page.waitForTimeout(3800)
    const targets = page.locator('[data-game-box] button:not([disabled])')
    for (let i = 0; i < 8; i++) {
      const n = await targets.count()
      if (n) await targets.nth(i % n).click({ timeout: 800, force: true }).catch(() => undefined)
      else await page.keyboard.press(['ArrowLeft', 'ArrowDown', 'ArrowRight'][i % 3]!)
      await page.waitForTimeout(220)
    }
  }
  expect(seen).toEqual([])
})

test('the old worlds are closed: the playground games offer the arcade, and old links go nowhere old', async ({ page }) => {
  test.setTimeout(180_000)
  const seen = watch(page)
  // The first edition's three playground games offer the arcade's seven instead of going outside.
  for (const id of ['mugunghwa', 'snack', 'parcel']) {
    await page.goto(`/?play=${id}#garage`, { waitUntil: 'load' })
    await expect(page.locator('[data-game-picker]')).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('[data-pick]')).toHaveCount(7)
  }
  // …and neither old world opens from an old link.
  for (const hash of ['#playground', '#archive']) {
    await page.goto(`/${hash}`, { waitUntil: 'load' })
    await page.locator('[data-alley-enter]').click({ timeout: 5000 }).catch(() => undefined)
    await page.waitForTimeout(6000)
    expect(await page.evaluate(() => document.body.className), hash).not.toMatch(/is-outside|is-in-archive/)
  }
  // The arcade page lists the seven, and only them.
  await page.goto('/arcade.html', { waitUntil: 'load' })
  await expect(page.locator('[data-arcade-game]')).toHaveCount(7)
  expect(seen).toEqual([])
})
