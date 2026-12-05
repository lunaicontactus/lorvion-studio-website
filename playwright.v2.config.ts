import { defineConfig, devices } from '@playwright/test'

/**
 * EUNGARAGE 2.0 — the visitor's journey through the 2.0 build (`--mode v2`,
 * built fresh into dist-v2 and served on its own port), in all three engines
 * and on phones. The default suite (playwright.config.ts) keeps checking the
 * live site's build; this one checks what 2.0 will ship.
 *
 *   npx playwright test -c playwright.v2.config.ts
 */
export default defineConfig({
  testDir: './e2e/v2',
  timeout: 90_000,
  expect: { timeout: 12_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  // 11-29: a failure leaves its last screen in test-results/ (uploaded by CI). No trace: recording
  // one for every test slows WebKit enough to break the timing tests (playwright.config.ts).
  use: { baseURL: 'http://localhost:4175', trace: 'off', screenshot: 'only-on-failure' },
  webServer: {
    command: 'npx vite build --mode v2 --outDir dist-v2 --emptyOutDir && npx vite preview --outDir dist-v2 --port 4175 --strictPort',
    url: 'http://localhost:4175',
    reuseExistingServer: false,
    timeout: 240_000,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    {
      name: 'firefox',
      // The game-music and rhythm-sync specs listen to real playback. Playwright's Linux Firefox
      // (CI) has no AAC decoder and no audio device: every .m4a on the site —
      // the old effects as much as the new songs — fails to load there (11-30
      // CI: round_tick.m4a, game_start.m4a …). The first edition keeps its audio
      // specs off Firefox for the same reason; the other engines run it.
      testIgnore: /(game-music|rhythm-sync)\.spec\.ts/,
      use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } },
    },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } },
    // Emulated phones — not real devices.
    { name: 'iphone-webkit', use: { ...devices['iPhone 13'] } },
    { name: 'android-chromium', use: { ...devices['Pixel 7'] } },
  ],
})
