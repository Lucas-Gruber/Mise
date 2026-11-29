import { expect, test } from '@playwright/test'

test.use({ locale: 'de-DE' })

test('main navigation reaches all sections', async ({ page }) => {
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Hauptnavigation' }).locator('visible=true')
  for (const [label, path] of [
    ['Kochbücher', '/cookbooks'],
    ['Rezepte', '/recipes'],
    ['Einkaufsliste', '/shopping'],
    ['Profil', '/profile'],
    ['Start', '/'],
  ] as const) {
    await nav.getByRole('link', { name: label }).click()
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    await expect(nav.getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page')
  }
})

test('theme can be switched and persists across reloads', async ({ page }) => {
  await page.goto('/profile')
  await page.getByText('Dunkel', { exact: true }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.getByText('Hell', { exact: true }).click()
  await expect(page.locator('html')).not.toHaveClass(/dark/)
})

test('font size setting applies to the root element', async ({ page }) => {
  await page.goto('/profile')
  await page.getByLabel('Schriftgröße').click()
  await page.getByRole('option', { name: 'Groß', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-font-size', 'lg')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-font-size', 'lg')
})
