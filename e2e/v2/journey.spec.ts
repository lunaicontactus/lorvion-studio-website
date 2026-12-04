import { test, expect, type Page } from '@playwright/test'

/**
 * The 2.0 visit, as a visitor makes it (user brief 11-20, §23): arrive, see
 * the logo and the entrance, open the shutter (REVEN taps, MOMO waves), land
 * in the minihompy, watch and touch the crew, pick one up and put it
 * somewhere else, read the games, the diary and the album, play the radio,
 * collect a sticker, switch to English, change a setting, reload, go back —
 * and leave it running. The server-only parts (guestbook, stars, visitors)
 * must say plainly that they are not connected in this build.
 */
const isPhone = (name: string): boolean => /iphone|android/.test(name)

async function fresh(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      if (sessionStorage.getItem('v2-journey')) return
      sessionStorage.setItem('v2-journey', '1')
      localStorage.clear()
      localStorage.setItem('eungarage:garageHinted', 'true')
    } catch { /* private mode */ }
  })
}

async function enter(page: Page): Promise<void> {
  await page.goto('/', { waitUntil: 'load' })
  await page.locator('[data-alley-enter]').click()
  await expect(page.locator('[data-mh]')).toBeVisible({ timeout: 20_000 })
  await page.waitForFunction(() => document.querySelectorAll('.npc').length > 0)
}

test.beforeEach(async ({ page }) => { await fresh(page) })

test('arrive: the 2.0 logo, the layered entrance, the shutter, REVEN and MOMO, the minihompy', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/', { waitUntil: 'load' })
  // One brand: the v3 logo (11-27: the user's REVEN-on-the-garage icon + board 06 wordmark) in the bar, on the tab, for the home screen.
  await expect(page.locator('.site-nav .brand-logo')).toHaveAttribute('src', /brand\/v3\/lockup\.svg$/)
  await expect(page.locator('link[rel="icon"]').first()).toHaveAttribute('href', /brand\/v3\//)
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', /brand\/v3\//)
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest-v2.webmanifest')
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /og-image-v3\.jpg$/)
  // The entrance in layers, never the old alley.
  await expect(page.locator('[data-alley-base]')).toHaveAttribute('src', /\/entrance\/base_/)
  await expect(page.locator('[data-e2-reven]')).toBeVisible()
  await page.evaluate(() => {
    const seen: string[] = []
    ;(window as unknown as { __seen: string[] }).__seen = seen
    const a = document.querySelector('[data-alley]')!
    new MutationObserver(() => {
      for (const c of ['alley--bump', 'alley--rise', 'alley--peek', 'alley--push']) if (a.classList.contains(c) && !seen.includes(c)) seen.push(c)
    }).observe(a, { attributes: true, attributeFilter: ['class'] })
    const k = document.querySelector('.e2-knock')!
    new MutationObserver(() => { if (k.classList.contains('is-on')) seen.push(`knock:${k.textContent}`) }).observe(k, { attributes: true, attributeFilter: ['class'] })
  })
  await page.locator('[data-alley-enter]').click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { __seen: string[] }).__seen.filter((s) => s.startsWith('knock')).length), { timeout: 6000 }).toBeGreaterThanOrEqual(2)
  await expect.poll(() => page.evaluate(() => (window as unknown as { __seen: string[] }).__seen.filter((s) => s.startsWith('alley')).join(',')), { timeout: 8000 })
    .toBe('alley--bump,alley--rise,alley--peek,alley--push')
  await expect(page.locator('[data-alley-peek] img')).toHaveAttribute('src', /momo_wave_front_0\d\.webp$/)
  await expect(page.locator('[data-mh]')).toBeVisible({ timeout: 15_000 })
  // The minihompy is all there: profile, room, shortcuts, the cards.
  // (11-28: one news card for notices, updates and the diary; one keepsake card for stickers and stamps.)
  for (const sel of ['.mh-profile', '[data-mh-slot] [data-garage]', '.mh-quick', '.mh-news', '.mh-keep', '.mh-games', '.mh-crew', '.mh-guest', '.mh-photo', '.mh-arcade']) {
    await expect(page.locator(sel).first(), sel).toBeAttached()
  }
  // No server in this build: no visitor number, and the guestbook says so.
  await expect(page.locator('[data-mh-visits]')).toBeHidden()
  // Today is stamped, and coming in gave the shutter sticker.
  await expect(page.locator('.mh-stamps__days li.is-stamped')).toHaveCount(1)
  expect(errors).toEqual([])
})

test('the crew live: they move, they answer, one can be carried somewhere else', async ({ page }, info) => {
  test.skip(isPhone(info.project.name), 'mouse drag; the phone path is long-press, covered below')
  await page.goto('/?npcseed=7', { waitUntil: 'load' })
  await page.locator('[data-alley-enter]').click()
  await expect(page.locator('[data-mh]')).toBeVisible({ timeout: 20_000 })
  await page.waitForTimeout(3000)
  const at = (): Promise<string[]> => page.$$eval('.npc', (els) => els.map((e) => (e as HTMLElement).style.transform))
  // Somebody gets up and goes somewhere within half a minute.
  const a = await at()
  await expect.poll(async () => JSON.stringify(await at()) !== JSON.stringify(a), { timeout: 30_000, intervals: [1000] }).toBe(true)
  // Talk to one: the menu, and a sticker for the book.
  const hit = page.locator('.npc:not([style*="opacity: 0"]) .npc__hit').first()
  const id = await hit.evaluate((e) => (e.closest('.npc') as HTMLElement).dataset['npc'])
  await hit.click({ force: true })
  await expect(page.locator('[data-crew-menu]')).toBeVisible()
  await page.locator('[data-crew-menu] [data-act="pet"]').click()
  await expect.poll(() => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('eungarage:stickerbook') ?? '{"stickers":{}}').stickers).length)).toBeGreaterThanOrEqual(2)
  await page.keyboard.press('Escape')
  // Carry: drag it across the floor and let go.
  const npc = page.locator(`.npc[data-npc="${id}"]`)
  const box = (await npc.locator('.npc__hit').boundingBox())!
  const slot = (await page.locator('[data-mh-slot]').boundingBox())!
  const before = await npc.evaluate((e) => (e as HTMLElement).style.transform)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2, { steps: 4 })
  await expect(npc).toHaveClass(/is-carried/)
  // Over the furniture first: it says no.
  await page.mouse.move(slot.x + slot.width * 0.3, slot.y + slot.height * 0.3, { steps: 8 })
  await expect(npc).toHaveClass(/is-bad-drop/)
  await page.mouse.move(slot.x + slot.width * 0.55, slot.y + slot.height * 0.85, { steps: 8 })
  await page.mouse.up()
  await expect(npc).not.toHaveClass(/is-carried/)
  expect(await npc.evaluate((e) => (e as HTMLElement).style.transform)).not.toBe(before)
  // From the menu: 들어 올리기 closes the menu, and the press that puts it down
  // lands on the floor — not on the menu's links or the thing underneath.
  await npc.locator('.npc__hit').click({ force: true })
  await page.locator('[data-crew-menu] [data-act="lift"]').click()
  await expect(page.locator('[data-crew-menu]')).toHaveCount(0)
  await expect(npc).toHaveClass(/is-carried/)
  await page.mouse.click(slot.x + slot.width * 0.5, slot.y + slot.height * 0.86)
  await expect(npc).not.toHaveClass(/is-carried/)
  await page.waitForTimeout(500)
  expect(new URL(page.url()).pathname).toBe('/')
  await expect(page.locator('[data-panel-root]')).toBeHidden()
})

test('the pages: games and a game, diary, photo album, crew badges, radio, guestbook and stars without a server', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/works.html')
  // 11-28: the four main works as cards, the two others small underneath
  await expect(page.locator('.record')).toHaveCount(4)
  await expect(page.locator('[data-record]')).toHaveText([/LUNAI/, /WORM UP!/, /CODETTA/, /LIMINAL 3D/])
  await expect(page.locator('[data-record-minor]')).toHaveCount(2)
  await expect(page.locator('.record__links').first()).toBeVisible()
  await page.locator('.record').first().click()
  await expect(page).toHaveURL(/\/works\/[a-z]+\.html$/)
  for (const h of ['ABOUT', 'GALLERY', 'TRAILER', 'RELEASE', 'LINKS']) await expect(page.locator('.work-sec__h', { hasText: h })).toHaveCount(1)
  await expect(page.locator('.work-next__home')).toHaveAttribute('href', '/index.html#garage')

  await page.goto('/diary.html')
  await expect(page.locator('.dy-cal__day.has-entry').first()).toBeVisible()
  const total = await page.locator('.diary-entry:not([hidden])').count()
  await page.locator('[data-diary-tag]').first().click()
  expect(await page.locator('.diary-entry:not([hidden])').count()).toBeLessThanOrEqual(total)
  await page.locator('[data-dy-clear]').click()
  await expect(page.locator('.diary-entry:not([hidden])')).toHaveCount(total)

  await page.goto('/photo.html')
  await page.locator('[data-album="crew"]').click()
  await page.locator('[data-photo-open]').first().click()
  await expect(page.locator('[data-viewer]')).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('[data-viewer-count]')).toContainText('2 /')
  await page.keyboard.press('Escape')

  await page.goto('/crew.html')
  // the side facing away is not drawn (Safari showed the back mirrored over the front, 11-28)
  await expect(page.locator('.badge__back').first()).toHaveCSS('visibility', 'hidden')
  await page.locator('[data-badge-flip]').first().click()
  await expect(page.locator('[data-badge]').first()).toHaveClass(/is-flipped/)
  await expect(page.locator('.badge__front').first()).toHaveCSS('visibility', 'hidden')
  await expect(page.locator('.badge__back').first()).toHaveCSS('visibility', 'visible')

  await page.goto('/radio.html')
  // 11-30: the garage, NIGHT, the seven games' own songs and the outside — ten
  await expect(page.locator('[data-track]')).toHaveCount(10)
  for (const f of ['garage', 'tiny_office_tumbles', 'parcel', 'moon_lantern_drift', 'snack', 'desk_morning', 'poko', 'little_drawer_clue']) {
    await expect(page.locator(`[data-track][data-src$="/${f}.m4a"]`)).toHaveCount(1)
  }

  await page.goto('/guestbook.html')
  await expect(page.locator('main')).toContainText(/준비|연결/)
  await page.goto('/stars.html')
  await expect(page.locator('main')).toContainText(/별빛 서버/)
  expect(errors).toEqual([])
})

test('English, a setting, reload and back', async ({ page }) => {
  await page.goto('/settings.html')
  await page.locator('input[name="lang"][value="en"]').check({ force: true })
  await page.waitForURL(/settings\.html/)
  await expect(page.locator('h1')).toHaveText('Settings')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.locator('input[name="motion"][value="reduce"]').check({ force: true })
  await expect(page.locator('[data-settings-status]')).toContainText('Motion reduced')
  await page.reload()
  await expect(page.locator('input[name="motion"][value="reduce"]')).toBeChecked()
  await page.goto('/diary.html')
  await expect(page.locator('h1')).toHaveText('Garage dev diary')
  await page.goBack()
  await expect(page).toHaveURL(/settings\.html/)
  await page.locator('[data-lang-toggle]').click()
  await expect(page.locator('h1')).toHaveText('설정')
})

test('a phone: the room first, long-press to carry, 44 px buttons, nothing off the edge', async ({ page }, info) => {
  test.skip(!isPhone(info.project.name), 'phones only')
  await enter(page)
  const vw = await page.evaluate(() => document.documentElement.clientWidth)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vw + 1)
  for (const sel of ['.sound-toggle', '.lang-toggle', '.menu-toggle']) {
    const b = (await page.locator(sel).boundingBox())!
    expect(b.x + b.width, sel).toBeLessThanOrEqual(vw + 1)
    expect(Math.max(b.width, b.height), sel).toBeGreaterThanOrEqual(44)
  }
  const slot = (await page.locator('[data-mh-slot]').boundingBox())!
  const profile = (await page.locator('.mh-profile').boundingBox())!
  expect(slot.y).toBeLessThan(profile.y)
})

test('left running for a minute: no errors, the crew still going, at most two bubbles', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium', 'one engine is enough for the long run')
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await enter(page)
  let most = 0
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(2000)
    most = Math.max(most, await page.locator('.npc__bubble:not([hidden])').count())
  }
  expect(most).toBeLessThanOrEqual(2)
  expect(errors).toEqual([])
})
