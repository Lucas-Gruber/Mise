import { expect, test } from '@playwright/test'
import { cinnamonRolls } from '../unit/recipe/fixtures'

test.use({ locale: 'de-DE' })

test('recipe detail: scaling, variants, check-off and private data', async ({ page, baseURL }) => {
  const headers = { origin: new URL(baseURL!).origin }
  const title = `Zimtschnecken ${test.info().project.name} ${Date.now()}`
  const res = await page.request.post('/api/v1/recipes', {
    headers,
    data: { recipe: { ...cinnamonRolls, title }, options: { duplicatePolicy: 'create' } },
  })
  const { recipe } = await res.json()

  await page.goto(`/recipes/${recipe.id}`)
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
  await expect(page.getByText('automatisch importiert')).toBeVisible()

  const ingredients = page.getByRole('region', { name: 'Für den Teig' })
  await expect(ingredients.getByText('500 g', { exact: true })).toBeVisible()

  // Doubling the yield scales amounts but not times or temperatures.
  const stepper = page.getByRole('group', { name: 'Portionen anpassen' })
  for (let i = 0; i < 12; i++) await stepper.getByRole('button', { name: 'Mehr' }).click()
  await expect(stepper.getByText('24 Zimtschnecken')).toBeVisible()
  await expect(ingredients.getByText('1.000 g', { exact: true })).toBeVisible()
  await expect(page.getByText('180 °C').first()).toBeVisible()

  // Variant switch shows Thermomix steps.
  await page.getByRole('radio', { name: 'Mit dem Thermomix' }).click()
  await expect(page.getByText('Thermomix TM6').first()).toBeVisible()

  // Check off an ingredient.
  const flour = page.getByRole('checkbox', { name: /Weizenmehl/ })
  await flour.check({ force: true })
  await expect(flour).toBeChecked()

  // Private favorite.
  await page.getByRole('button', { name: 'Zu Favoriten' }).click()
  await expect(page.getByRole('button', { name: 'Aus Favoriten entfernen' })).toBeVisible()
  const me = await page.request.get(`/api/v1/recipes/${recipe.id}/me`)
  expect((await me.json()).favorite).toBe(true)

  // Review the imported recipe.
  await page.getByRole('button', { name: 'Als geprüft markieren' }).click()
  await expect(page.getByText('automatisch importiert')).toBeHidden()
})
