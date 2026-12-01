import { expect, test } from '@playwright/test'
import { waitForHydration } from './fixtures'
import { cinnamonRolls } from '../unit/recipe/fixtures'

test.use({ locale: 'de-DE' })

test('recipe library: search, filters and home sections', async ({ page, baseURL }) => {
  const headers = { origin: new URL(baseURL!).origin }
  const unique = `Kardamom${test.info().project.name}${Date.now()}`
  const res = await page.request.post('/api/v1/recipes', {
    headers,
    data: {
      recipe: { ...cinnamonRolls, title: `Schnecken ${unique}` },
      options: { duplicatePolicy: 'create' },
    },
  })
  const { recipe } = await res.json()

  await page.goto('/recipes')
  await waitForHydration(page)
  await page.getByRole('searchbox', { name: 'Suchen' }).fill(unique)
  const link = page.getByRole('link', { name: new RegExp(unique) })
  await expect(link).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`q=${unique}`))

  // Imported via API → shows up under "Zu prüfen", not under favorites.
  await page.getByRole('radio', { name: 'Zu prüfen' }).click()
  await expect(link).toBeVisible()
  await page.getByRole('radio', { name: 'Favoriten' }).click()
  await expect(link).toBeHidden()
  await expect(page.getByText('Nichts gefunden')).toBeVisible()

  // Opening the recipe adds it to "Zuletzt geöffnet" on the home page.
  await page.goto(`/recipes/${recipe.id}`)
  await expect(page.getByRole('heading', { level: 1 })).toContainText(unique)
  await expect
    .poll(
      async () =>
        (await (await page.request.get(`/api/v1/recipes/${recipe.id}/me`)).json()).lastOpenedAt,
    )
    .not.toBeNull()
  await page.goto('/')
  const recent = page.getByRole('region', { name: 'Zuletzt geöffnet' })
  await expect(recent.getByRole('link', { name: new RegExp(unique) })).toBeVisible()
})
