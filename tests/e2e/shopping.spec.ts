import { expect, test } from '@playwright/test'
import { cinnamonRolls } from '../unit/recipe/fixtures'

test.use({ locale: 'de-DE' })

test('shopping list: quick add, recipe import, check-off and offline sync', async ({
  page,
  baseURL,
  context,
}) => {
  test.skip(test.info().project.name !== 'iphone', 'shares one list; run on the primary platform')
  const headers = { origin: new URL(baseURL!).origin }
  const { recipe } = await (
    await page.request.post('/api/v1/recipes', {
      headers,
      data: {
        recipe: { ...cinnamonRolls, title: `Einkauf ${Date.now()}` },
        options: { duplicatePolicy: 'create' },
      },
    })
  ).json()

  await page.goto('/shopping')
  const add = page.getByRole('textbox', { name: 'Eintrag hinzufügen' })
  await add.fill('2 l Hafermilch')
  await add.press('Enter')
  const milk = page.getByRole('checkbox', { name: /Hafermilch/ })
  await expect(milk).toBeVisible()
  await expect(page.getByRole('region', { name: 'Milchprodukte & Eier' })).toContainText('2 l')

  // Add the recipe from its page (24 pieces = doubled).
  await page.goto(`/recipes/${recipe.id}`)
  const stepper = page.getByRole('group', { name: 'Portionen anpassen' })
  for (let i = 0; i < 12; i++) await stepper.getByRole('button', { name: 'Mehr' }).click()
  await page.getByRole('button', { name: 'Weitere Aktionen' }).click()
  await page.getByRole('menuitem', { name: 'Auf die Einkaufsliste' }).click()
  await expect(page.getByText(/Zutaten hinzugefügt/).first()).toBeVisible()

  await page.goto('/shopping')
  const baking = page.getByRole('region', { name: 'Backzutaten' })
  await expect(baking.getByText('Weizenmehl Type 550')).toBeVisible()
  await expect(baking.getByText('1.000 g')).toBeVisible()
  await expect(page.getByText('Vanillezucker')).toHaveCount(0) // optional → skipped

  // Offline: check off and add, then sync when back online.
  await context.setOffline(true)
  // Checked items move into the collapsed "Erledigt" section.
  await page.getByRole('checkbox', { name: /Hafermilch/ }).click({ force: true })
  await expect(page.getByRole('checkbox', { name: /Hafermilch/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Erledigt (1)' })).toBeVisible()
  await add.fill('Kaffee')
  await add.press('Enter')
  await expect(page.getByText(/Offline/)).toBeVisible()
  await context.setOffline(false)
  await expect(page.getByText(/synchronisiert/)).toBeHidden({ timeout: 10_000 })

  const lists = await (await page.request.get('/api/v1/shopping-lists')).json()
  const state = await (await page.request.get(`/api/v1/shopping-lists/${lists.items[0].id}`)).json()
  const names = state.items.map((i: { name: string; checked: boolean }) => `${i.name}:${i.checked}`)
  expect(names).toEqual(expect.arrayContaining(['Hafermilch:true', 'Kaffee:false']))

  // Clear done items.
  await page.getByRole('button', { name: 'Erledigte entfernen' }).click()
  await expect(page.getByRole('button', { name: /Erledigt \(/ })).toHaveCount(0)
})
