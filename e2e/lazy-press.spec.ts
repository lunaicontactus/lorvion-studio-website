import { test, expect } from '@playwright/test'
test('a shot pressed before the works script arrives still opens', async ({ page }) => {
  await page.route(/\/assets\/works-.*\.js$/, async (r) => { await new Promise((ok) => setTimeout(ok, 2500)); await r.continue() })
  await page.goto('/works/liminal.html', { waitUntil: 'domcontentloaded' })
  await page.locator('[data-shot]').first().click()
  await expect(page.locator('.work-view')).toBeHidden()
  await expect(page.locator('.work-view')).toBeVisible({ timeout: 8000 })
})
