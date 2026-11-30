import { expect, test, type Locator, type Page } from '@playwright/test'

test.use({ locale: 'de-DE' })

/** Renders a small "food photo" (warm gradient, plate) in the browser and returns JPEG bytes. */
async function makeJpeg(page: Page, width = 1200, height = 900): Promise<Buffer> {
  const dataUrl = await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')!
      const bg = ctx.createLinearGradient(0, 0, w, h)
      bg.addColorStop(0, '#d9b38c')
      bg.addColorStop(1, '#7a4b2a')
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#f4efe6'
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.36, 0, Math.PI * 2)
      ctx.fill()
      const food = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, Math.min(w, h) * 0.26)
      food.addColorStop(0, '#e8a33d')
      food.addColorStop(1, '#a4512a')
      ctx.fillStyle = food
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.26, 0, Math.PI * 2)
      ctx.fill()
      return canvas.toDataURL('image/jpeg', 0.9)
    },
    [width, height] as const,
  )
  return Buffer.from(dataUrl.split(',')[1]!, 'base64')
}

async function expectLoaded(img: Locator) {
  await expect(img).toBeVisible()
  await expect
    .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth), {
      timeout: 15_000,
    })
    .toBeGreaterThan(0)
}

test('upload a recipe cover and show it as hero', async ({ page }) => {
  const title = `Foto-Kuchen ${test.info().project.name}-${Date.now()}`
  await page.goto('/recipes/new')
  await expect(page.getByRole('heading', { level: 1, name: 'Neues Rezept' })).toBeVisible()
  await page.getByLabel('Titel', { exact: true }).fill(title)

  const jpeg = await makeJpeg(page)
  await page
    .getByLabel('Bilddatei für Titelbild auswählen')
    .setInputFiles({ name: 'kuchen.jpg', mimeType: 'image/jpeg', buffer: jpeg })

  // Uploaded: the preview offers replace/remove and an alt text field.
  await expect(page.getByRole('button', { name: 'Titelbild ersetzen' })).toBeVisible({
    timeout: 30_000,
  })
  await expectLoaded(page.locator('#editor-basics [data-slot="responsive-image"] img'))
  await page.getByLabel('Bildbeschreibung').fill('Goldbrauner Kuchen auf einem Teller')

  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page).toHaveURL(/\/recipes\/[0-9a-f-]{36}$/)
  const id = new URL(page.url()).pathname.split('/').pop()!

  const hero = page.getByTestId('recipe-hero').locator('img')
  await expect(hero).toHaveAttribute('alt', 'Goldbrauner Kuchen auf einem Teller')
  await expect(hero).toHaveAttribute('srcset', /w320 320w.*w1280 1280w/)
  await expectLoaded(hero)

  const recipe = await (await page.request.get(`/api/v1/recipes/${id}`)).json()
  expect(recipe.images[0]).toMatchObject({
    role: 'cover',
    alt: 'Goldbrauner Kuchen auf einem Teller',
  })
  expect(recipe.images[0].mediaId).toMatch(/^[0-9a-f-]{36}$/)

  // The rendition is served as an image.
  const rendition = await page.request.get(`/api/v1/media/${recipe.images[0].mediaId}/w640`)
  expect(rendition.ok()).toBe(true)
  expect(rendition.headers()['content-type']).toMatch(/^image\//)

  // Edit: remove the cover again.
  await page.goto(`/recipes/${id}/edit`)
  await page.getByRole('button', { name: 'Titelbild entfernen' }).click()
  await expect(page.getByLabel('Bildbeschreibung')).toHaveCount(0)
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page).toHaveURL(new RegExp(`/recipes/${id}$`))
  await expect(page.getByTestId('recipe-hero')).toHaveCount(0)
})

test('rejects non-image files with a friendly message', async ({ page }) => {
  await page.goto('/recipes/new')
  const input = page.getByLabel('Bilddatei für Titelbild auswählen')
  await expect(input).toBeEnabled()
  await input.setInputFiles({
    name: 'notiz.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('kein Bild'),
  })
  await expect(page.getByRole('alert').filter({ hasText: 'Dateiformat' })).toBeVisible()
})

test('set a cookbook cover photo', async ({ page }) => {
  const title = `Fotobuch ${test.info().project.name} ${Date.now()}`
  await page.goto('/cookbooks')
  await page.getByRole('button', { name: 'Neues Kochbuch' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Titel', { exact: true }).fill(title)

  const jpeg = await makeJpeg(page, 900, 1200)
  await dialog
    .getByLabel('Bilddatei für Coverfoto auswählen')
    .setInputFiles({ name: 'cover.jpg', mimeType: 'image/jpeg', buffer: jpeg })
  await expect(dialog.getByRole('button', { name: 'Coverfoto ersetzen' })).toBeVisible({
    timeout: 30_000,
  })
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()

  await page.goto('/cookbooks')
  const book = page.getByRole('link', { name: new RegExp(title) })
  await expect(book).toBeVisible()
  await expectLoaded(book.locator('img'))
})
