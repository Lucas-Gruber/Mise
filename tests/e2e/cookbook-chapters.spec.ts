import { expect, test } from '@playwright/test'

test.use({ locale: 'de-DE' })

test('arrange a cookbook into chapters and reorder recipes', async ({ page, baseURL }) => {
  const headers = { origin: new URL(baseURL!).origin }
  const suffix = `${test.info().project.name}-${Date.now()}`
  const book = await (
    await page.request.post('/api/v1/cookbooks', { headers, data: { title: `Kapitel ${suffix}` } })
  ).json()
  for (const title of ['Tomatensuppe', 'Käsekuchen', 'Brownies']) {
    const res = await page.request.post('/api/v1/recipes', {
      headers,
      data: {
        recipe: {
          title: `${title} ${suffix}`,
          status: 'published',
          steps: [{ id: 's', body: 'x' }],
        },
        options: { cookbookId: book.id, duplicatePolicy: 'create' },
      },
    })
    expect(res.status()).toBe(201)
  }

  await page.goto(`/cookbooks/${book.id}`)
  await page.getByRole('button', { name: 'Weitere Aktionen' }).click()
  await page.getByRole('menuitem', { name: 'Anordnen' }).click()
  for (const chapter of ['Suppen', 'Süßes']) {
    await page.getByRole('button', { name: 'Kapitel hinzufügen' }).click()
    await page.getByRole('textbox', { name: 'Titel' }).fill(chapter)
    await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click()
    await expect(page.getByRole('heading', { level: 2, name: chapter })).toBeVisible()
  }

  const assign = async (recipe: string, chapter: string) => {
    await page.getByRole('combobox', { name: `Kapitel für „${recipe} ${suffix}“` }).click()
    await page.getByRole('option', { name: chapter }).click()
  }
  await assign('Tomatensuppe', 'Suppen')
  await assign('Käsekuchen', 'Süßes')
  await assign('Brownies', 'Süßes')
  const sweets = page.getByRole('region', { name: 'Süßes' })
  await expect(sweets.getByRole('link')).toHaveCount(2)
  await expect(sweets.getByRole('link').first()).toContainText('Käsekuchen')

  // Brownies first, then move the chapter "Süßes" above "Suppen".
  await page.getByRole('button', { name: `„Brownies ${suffix}“ nach oben` }).click()
  await expect(sweets.getByRole('link').first()).toContainText('Brownies')
  await page.getByRole('button', { name: '„Süßes“ nach oben' }).click()
  await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('Süßes')
  await page.screenshot({
    path: `test-results/cookbook-chapters-${test.info().project.name}.png`,
    fullPage: true,
  })
  await page.getByRole('button', { name: 'Fertig' }).click()

  // The order is stored on the server.
  await page.reload()
  await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('Süßes')
  await expect(page.getByRole('region', { name: 'Süßes' }).getByRole('link').first()).toContainText(
    'Brownies',
  )

  // Deleting a chapter keeps its recipes.
  await page.getByRole('button', { name: 'Weitere Aktionen' }).click()
  await page.getByRole('menuitem', { name: 'Anordnen' }).click()
  await page.getByRole('button', { name: '„Suppen“ löschen' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Suppen' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: new RegExp(`Tomatensuppe ${suffix}`) })).toBeVisible()
})
