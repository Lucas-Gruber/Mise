import { expect, test } from '@playwright/test'
import { waitForHydration } from './fixtures'

test.use({ locale: 'de-DE' })

test('admin invites a person who registers via the link', async ({ page, browser }) => {
  test.skip(test.info().project.name !== 'desktop', 'run once')
  await page.goto('/profile')
  await waitForHydration(page)
  await page.getByRole('button', { name: 'Person einladen' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Einladungslink erstellen' }).click()
  const link = (await page.getByRole('dialog').locator('code').textContent())!.trim()
  expect(link).toContain('/register?invite=')

  const guest = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    locale: 'de-DE',
  })
  const guestPage = await guest.newPage()
  await guestPage.goto(link)
  await expect(guestPage.getByText('Du wurdest zu Mise eingeladen.')).toBeVisible()
  await guestPage.getByLabel('Name').fill('Gina Gast')
  await guestPage.getByLabel('E-Mail').fill(`gina-${Date.now()}@mise.test`)
  await guestPage.getByLabel('Passwort').fill('invited user password')
  await guestPage.getByRole('button', { name: 'Konto erstellen' }).click()
  await expect(guestPage.getByRole('heading', { level: 1, name: /Gina/ })).toBeVisible()

  // Single use: the link no longer works.
  const again = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    locale: 'de-DE',
  })
  const againPage = await again.newPage()
  await againPage.goto(link)
  await expect(againPage.getByText('Diese Einladung ist ungültig oder abgelaufen.')).toBeVisible()
  await guest.close()
  await again.close()
})
