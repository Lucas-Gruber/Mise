import { expect, test } from '@playwright/test'

test('home page renders the Mise wordmark', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('mise.').first()).toBeVisible()
})
