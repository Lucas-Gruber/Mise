import { expect, test, type Page } from '@playwright/test'

test.use({ locale: 'de-DE' })

async function pick(page: Page, combobox: string, option: string, nth = 0) {
  await page.getByRole('combobox', { name: combobox }).nth(nth).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}

test('create a recipe with fast entry and edit it again', async ({ page }) => {
  const suffix = `${test.info().project.name}-${Date.now()}`
  const title = `Editor-Pfannkuchen ${suffix}`

  await page.goto('/recipes/new')
  await expect(page.getByRole('heading', { level: 1, name: 'Neues Rezept' })).toBeVisible()
  await expect(page.getByLabel('Bilddatei für Titelbild auswählen')).toBeEnabled()

  await page.getByLabel('Titel', { exact: true }).fill(title)

  // Fast entry: one line per ingredient, Enter adds the next row.
  const first = page.getByLabel('Zutat 1', { exact: true })
  await first.fill('250 g Mehl')
  await first.press('Enter')
  const second = page.getByLabel('Zutat 2', { exact: true })
  await expect(second).toBeFocused()
  await second.fill('½ TL Salz, fein')
  await second.press('Enter')
  await page.getByLabel('Zutat 3', { exact: true }).fill('300 ml Milch')
  await expect(page.getByTestId('parsed-amount').first()).toHaveText('250 g')
  await expect(page.getByTestId('parsed-amount').nth(1)).toHaveText('½ TL')

  // Step 1 uses half of the flour.
  await page.getByLabel('Anleitung für Schritt 1').fill('Die Hälfte des Mehls mit Milch verrühren.')
  await pick(page, 'Zutat verwenden …', '250 g Mehl')
  await pick(page, 'Menge von 250 g Mehl', 'Hälfte')

  // Step 2 uses the rest.
  await page.getByRole('button', { name: 'Schritt hinzufügen' }).click()
  await page.getByLabel('Anleitung für Schritt 2').fill('Restliches Mehl und Salz einrühren.')
  await pick(page, 'Zutat verwenden …', '250 g Mehl', 1)
  await pick(page, 'Menge von 250 g Mehl', 'Rest', 1)

  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page).toHaveURL(/\/recipes\/[0-9a-f-]{36}$/)
  const id = new URL(page.url()).pathname.split('/').pop()!

  const created = await (await page.request.get(`/api/v1/recipes/${id}`)).json()
  expect(created).toMatchObject({ title, revision: 1, status: 'draft' })
  const ingredients = created.ingredientGroups[0].ingredients
  expect(ingredients).toHaveLength(3)
  expect(ingredients[0]).toMatchObject({
    name: 'Mehl',
    quantity: { kind: 'exact', value: 250, unit: 'g' },
  })
  expect(ingredients[1]).toMatchObject({
    name: 'Salz',
    preparation: 'fein',
    quantity: { kind: 'exact', value: 0.5, unit: 'tsp' },
  })
  expect(ingredients[2]).toMatchObject({
    name: 'Milch',
    quantity: { kind: 'exact', value: 300, unit: 'ml' },
  })
  expect(created.steps).toHaveLength(2)
  expect(created.steps[0].ingredients).toEqual([
    { ingredientId: ingredients[0].id, amount: { mode: 'fraction', fraction: 0.5 } },
  ])
  expect(created.steps[1].ingredients).toEqual([
    { ingredientId: ingredients[0].id, amount: { mode: 'remaining' } },
  ])

  // Edit: change the title and save with the expected revision.
  await page.goto(`/recipes/${id}/edit`)
  const titleInput = page.getByLabel('Titel', { exact: true })
  await expect(titleInput).toHaveValue(title)
  await titleInput.fill(`${title} (bearbeitet)`)
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page).toHaveURL(new RegExp(`/recipes/${id}$`))

  const updated = await (await page.request.get(`/api/v1/recipes/${id}`)).json()
  expect(updated).toMatchObject({ title: `${title} (bearbeitet)`, revision: 2 })
  // Nothing else changed: same ingredient ids and step references.
  expect(updated.ingredientGroups[0].ingredients.map((i: { id: string }) => i.id)).toEqual(
    ingredients.map((i: { id: string }) => i.id),
  )
  expect(updated.steps[0].ingredients).toEqual(created.steps[0].ingredients)
})

test('shows validation errors next to the fields', async ({ page }) => {
  await page.goto('/recipes/new')
  // Wait for hydration (the image picker is enabled once mounted): earlier input gets reset.
  await expect(page.getByLabel('Bilddatei für Titelbild auswählen')).toBeEnabled()
  await page.getByLabel('Zutat 1', { exact: true }).fill('250 g')
  await page.getByRole('button', { name: 'Speichern' }).click()
  const summary = page.getByRole('alert').filter({ hasText: 'Bitte prüfe' })
  await expect(summary).toContainText('Titel: Bitte ausfüllen.')
  await expect(summary).toContainText('Zutat 1: Bitte einen Namen angeben.')
  await expect(page).toHaveURL(/\/recipes\/new$/)
})

test('new recipe from a cookbook lands in that cookbook', async ({ page, baseURL }) => {
  const headers = { origin: new URL(baseURL!).origin }
  const cb = await (
    await page.request.post('/api/v1/cookbooks', {
      headers,
      data: { title: `Editor-Buch ${test.info().project.name} ${Date.now()}` },
    })
  ).json()
  await page.goto(`/cookbooks/${cb.id}`)
  await page.getByRole('link', { name: 'Neues Rezept' }).first().click()
  await expect(page).toHaveURL(new RegExp(`/recipes/new\\?cookbook=${cb.id}`))
  await expect(page.getByLabel('Bilddatei für Titelbild auswählen')).toBeEnabled()
  await page.getByLabel('Titel', { exact: true }).fill(`Aus dem Kochbuch ${Date.now()}`)
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page).toHaveURL(/\/recipes\/[0-9a-f-]{36}$/)
  const recipes = await (await page.request.get(`/api/v1/cookbooks/${cb.id}/recipes`)).json()
  expect(recipes.items).toHaveLength(1)
})
