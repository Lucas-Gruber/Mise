import { expect, test } from '@playwright/test'

test.use({ locale: 'de-DE' })

test('iPhone users get instructions to add Mise to the home screen', async ({ page }) => {
  test.skip(test.info().project.name !== 'iphone', 'iOS-specific hint')
  await page.goto('/')
  const hint = page.getByRole('region', { name: 'Mise als App installieren' })
  await expect(hint).toBeVisible()
  await hint.getByRole('button', { name: 'Installieren' }).click()
  const sheet = page.getByRole('dialog', { name: 'Zum Home-Bildschirm hinzufügen' })
  await expect(sheet).toContainText('Zum Home-Bildschirm')
  await page.keyboard.press('Escape')

  // Dismissing hides the hint permanently on this device; the profile still offers it.
  await hint.getByRole('button', { name: 'Hinweis ausblenden' }).click()
  await expect(hint).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('region', { name: 'Mise als App installieren' })).toHaveCount(0)
  await page.goto('/profile')
  await expect(page.getByRole('button', { name: 'Mise als App installieren' })).toBeVisible()
})
