import { expect, test } from '@playwright/test'

test.use({ locale: 'de-DE' })

test('categories, utensils and nutrition: edit, show and filter', async ({ page, baseURL }) => {
  const suffix = `${test.info().project.name}-${Date.now()}`
  const title = `Linsensuppe ${suffix}`
  const own = `Meal Prep ${suffix}`

  // A recipe without categories that the category filter must hide.
  const other = await page.request.post('/api/v1/recipes', {
    headers: { origin: new URL(baseURL!).origin },
    data: { recipe: { title: `Ohne Kategorie ${suffix}` }, options: { duplicatePolicy: 'create' } },
  })
  expect(other.ok()).toBe(true)

  await page.goto('/recipes/new')
  await expect(page.getByRole('heading', { level: 1, name: 'Neues Rezept' })).toBeVisible()
  // Wait for hydration (the image picker is enabled once mounted): earlier input gets reset.
  await expect(page.getByLabel('Bilddatei für Titelbild auswählen')).toBeEnabled()
  await page.getByLabel('Titel', { exact: true }).fill(title)
  await page.getByLabel('Zutat 1', { exact: true }).fill('250 g rote Linsen')
  await page.getByLabel('Anleitung für Schritt 1').fill('Linsen weich kochen.')

  // Built-in category (translated by slug) and a new own category.
  const soup = page.getByRole('button', { name: 'Suppe', exact: true })
  await soup.click()
  await expect(soup).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Neue Kategorie …' }).click()
  const newName = page.getByLabel('Name der neuen Kategorie')
  await expect(newName).toBeFocused()
  await newName.fill(own)
  const iconChoice = page.getByRole('radiogroup', { name: 'Symbol' })
  await iconChoice.getByRole('radio', { name: 'Herz' }).click()
  await expect(iconChoice.getByRole('radio', { name: 'Herz' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  await page.getByRole('button', { name: 'Anlegen' }).click()
  await expect(page.getByRole('button', { name: own, exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  // The chosen icon is stored with the category.
  const stored = await (await page.request.get('/api/v1/categories')).json()
  expect(stored.items.find((c: { name: string }) => c.name === own)?.icon).toBe('heart')

  // Creating it again selects the existing category instead of failing.
  await page.getByRole('button', { name: own, exact: true }).click()
  await page.getByRole('button', { name: 'Neue Kategorie …' }).click()
  await page.getByLabel('Name der neuen Kategorie').fill(own.toUpperCase())
  await page.getByLabel('Name der neuen Kategorie').press('Enter')
  await expect(page.getByRole('button', { name: own, exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page).toHaveURL(/\/recipes\/new$/)

  // Utensil and nutrition facts.
  await page.getByRole('button', { name: 'Utensil hinzufügen' }).click()
  const tool = page.getByLabel('Utensil 1', { exact: true })
  await expect(tool).toBeFocused()
  await tool.fill('Pürierstab')
  await page.getByTestId('editor-tool').getByLabel('Hinweis').fill('oder Standmixer')
  await page.getByRole('combobox', { name: 'Bezug' }).click()
  await page.getByRole('option', { name: 'pro 100 g', exact: true }).click()
  await page.getByLabel('Energie (kcal)').fill('120')
  await page.getByLabel('Eiweiß').fill('7,5')

  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page).toHaveURL(/\/recipes\/[0-9a-f-]{36}$/)
  const id = new URL(page.url()).pathname.split('/').pop()!

  const saved = await (await page.request.get(`/api/v1/recipes/${id}`)).json()
  expect(saved.categories.map((c: { name: string }) => c.name).sort()).toEqual(
    [own, 'Suppe'].sort(),
  )
  expect(saved.tools).toEqual([{ name: 'Pürierstab', note: 'oder Standmixer' }])
  expect(saved.nutrition).toEqual({ basis: 'per_100g', energyKcal: 120, protein: 7.5 })

  // Detail page.
  const categories = page.getByTestId('recipe-categories')
  await expect(categories.getByRole('link', { name: 'Suppe' })).toBeVisible()
  await expect(categories.getByRole('link', { name: own })).toBeVisible()
  await expect(page.getByTestId('recipe-tools')).toContainText('Pürierstab – oder Standmixer')
  const nutrition = page.getByTestId('recipe-nutrition')
  await expect(nutrition).toContainText('pro 100 g')
  await expect(nutrition.getByRole('row', { name: /Energie \(kcal\)/ })).toContainText('120 kcal')
  await expect(nutrition.getByRole('row', { name: /Eiweiß/ })).toContainText('7,5 g')

  // Editing keeps everything (round trip).
  await page.goto(`/recipes/${id}/edit`)
  await expect(page.getByRole('button', { name: own, exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.getByLabel('Utensil 1', { exact: true })).toHaveValue('Pürierstab')
  await expect(page.getByLabel('Eiweiß')).toHaveValue('7,5')
  await page.goto(`/recipes/${id}`)

  // A category chip leads to the filtered library.
  await page.getByTestId('recipe-categories').getByRole('link', { name: own }).click()
  await expect(page).toHaveURL(/\/recipes\?category=[0-9a-f-]{36}$/)
  await expect(page.getByRole('link', { name: new RegExp(title) })).toBeVisible()
  await expect(
    page.getByRole('link', { name: new RegExp(`Ohne Kategorie ${suffix}`) }),
  ).toHaveCount(0)

  // The library select filters as well.
  await page.goto(`/recipes?q=${encodeURIComponent(suffix)}`)
  await expect(
    page.getByRole('link', { name: new RegExp(`Ohne Kategorie ${suffix}`) }),
  ).toBeVisible()
  await page.getByRole('combobox', { name: 'Kategorie' }).click()
  await page.getByRole('option', { name: own, exact: true }).click()
  await expect(page).toHaveURL(/category=[0-9a-f-]{36}/)
  await expect(page.getByRole('link', { name: new RegExp(title) })).toBeVisible()
  await expect(
    page.getByRole('link', { name: new RegExp(`Ohne Kategorie ${suffix}`) }),
  ).toHaveCount(0)
})

test('own categories can be renamed and deleted', async ({ page }) => {
  const suffix = `${test.info().project.name}-${Date.now()}`
  const name = `Grillen ${suffix}`

  await page.goto('/recipes/new')
  await expect(page.getByLabel('Bilddatei für Titelbild auswählen')).toBeEnabled()
  await page.getByRole('button', { name: 'Neue Kategorie …' }).click()
  await page.getByLabel('Name der neuen Kategorie').fill(name)
  await page.getByRole('button', { name: 'Anlegen' }).click()
  await expect(page.getByRole('button', { name, exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Eigene verwalten' }).click()
  const dialog = page.getByRole('dialog', { name: 'Eigene Kategorien' })
  await dialog.getByRole('button', { name: `„${name}“ umbenennen` }).click()
  const input = dialog.getByLabel(`Neuer Name für „${name}“`)
  await expect(input).toBeFocused()
  await input.fill(`${name} & BBQ`)
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(dialog.getByText(`${name} & BBQ`)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  // The selection follows the rename.
  await expect(page.getByRole('button', { name: `${name} & BBQ`, exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  await page.getByRole('button', { name: 'Eigene verwalten' }).click()
  await dialog.getByRole('button', { name: `„${name} & BBQ“ löschen` }).click()
  await dialog.getByRole('button', { name: 'Löschen', exact: true }).click()
  await expect(dialog.getByText(`${name} & BBQ`)).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: `${name} & BBQ`, exact: true })).toHaveCount(0)
})
