import { expect, test } from '@playwright/test'
import { waitForHydration } from './fixtures'

test.use({ locale: 'de-DE' })

test('the shopping list can be sent as plain text (e.g. to Bring!)', async ({ page, context }) => {
  test.skip(test.info().project.name !== 'desktop', 'clipboard fallback; iOS uses the share sheet')
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/shopping')
  await waitForHydration(page)
  const item = `Hafermilch ${Date.now()}`
  const input = page.getByRole('textbox', { name: 'Eintrag hinzufügen' })
  await input.fill(`2 l ${item}`)
  await input.press('Enter')
  await expect(page.getByRole('checkbox', { name: new RegExp(item) })).toBeVisible()

  await page.getByRole('button', { name: 'Listenaktionen' }).click()
  await page.getByRole('menuitem', { name: 'Als Text senden (z. B. an Bring!)' }).click()
  await expect(
    page
      .getByRole('region', { name: /Benachrichtigungen/ })
      .getByText('Liste in die Zwischenablage kopiert'),
  ).toBeVisible()
  const text = await page.evaluate(() => navigator.clipboard.readText())
  expect(text.split('\n')).toContain(`${item} (2 l)`)
})
