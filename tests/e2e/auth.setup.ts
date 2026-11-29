import { expect, test as setup } from '@playwright/test'
import { ADMIN, STORAGE_STATE } from './fixtures'

setup.use({ locale: 'de-DE' })

/** First run on a fresh database: the setup screen creates the administrator. */
setup('set up the instance and sign in as administrator', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/setup$/)
  await expect(page.getByRole('heading', { name: 'Mise einrichten' })).toBeVisible()

  await page.getByLabel('Name').fill(ADMIN.displayName)
  await page.getByLabel('E-Mail').fill(ADMIN.email)
  await page.getByLabel('Passwort').fill(ADMIN.password)
  await page.getByRole('button', { name: 'Einrichtung abschließen' }).click()

  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Willkommen' })).toBeVisible()
  await page.context().storageState({ path: STORAGE_STATE })
})
