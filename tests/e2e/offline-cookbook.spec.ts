import { expect, test } from '@playwright/test'
import { waitForHydration } from './fixtures'

test.use({ locale: 'de-DE' })

test('a cookbook made available offline works without network', async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    test.info().project.name !== 'iphone',
    'service worker state; run on the primary platform',
  )
  const headers = { origin: new URL(baseURL!).origin }
  const suffix = Date.now()
  const book = await (
    await page.request.post('/api/v1/cookbooks', { headers, data: { title: `Offline ${suffix}` } })
  ).json()
  const titles = [`Linsensuppe ${suffix}`, `Apfelkuchen ${suffix}`]
  const ids: string[] = []
  for (const title of titles) {
    const res = await page.request.post('/api/v1/recipes', {
      headers,
      data: {
        recipe: { title, status: 'published', steps: [{ id: 's', body: `Schritt für ${title}` }] },
        options: { cookbookId: book.id, duplicatePolicy: 'create' },
      },
    })
    ids.push((await res.json()).recipe.id)
  }

  // Let the service worker take control of the page.
  await page.goto('/')
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    const sw = reg.active
    if (sw && sw.state !== 'activated') {
      await new Promise((resolve) => sw.addEventListener('statechange', resolve))
    }
  })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)

  await page.goto(`/cookbooks/${book.id}`)
  await waitForHydration(page)
  await page.getByRole('button', { name: 'Weitere Aktionen' }).click()
  await page.getByRole('menuitem', { name: 'Offline verfügbar machen' }).click()
  await expect(
    page
      .getByRole('region', { name: /Benachrichtigungen/ })
      .getByText('2 Rezepte offline gespeichert'),
  ).toBeVisible()
  await expect(page.getByText(/Offline verfügbar \(Stand/)).toBeVisible()

  await context.setOffline(true)
  // In-app navigation loads data from the (cached) API.
  await page.getByRole('link', { name: new RegExp(titles[0]!) }).click()
  await expect(page.getByRole('heading', { level: 1, name: titles[0] })).toBeVisible()
  await expect(page.getByText(`Schritt für ${titles[0]}`)).toBeVisible()
  // A cold start of a never visited recipe page and its cooking mode work too.
  await page.goto(`/recipes/${ids[1]}`)
  await expect(page.getByRole('heading', { level: 1, name: titles[1] })).toBeVisible()
  await page.goto(`/recipes/${ids[1]}/cook`)
  await expect(page.getByText(`Schritt für ${titles[1]}`)).toBeVisible()
  await context.setOffline(false)

  // Removing the offline data deletes the stored pages.
  await page.goto(`/cookbooks/${book.id}`)
  await waitForHydration(page)
  await page.getByRole('button', { name: 'Weitere Aktionen' }).click()
  await page.getByRole('menuitem', { name: 'Offline-Daten entfernen' }).click()
  await expect(page.getByText(/Offline verfügbar \(Stand/)).toHaveCount(0)
  const cached = await page.evaluate(async (id) => {
    const cache = await caches.open('mise-pages')
    return Boolean(await cache.match(`/recipes/${id}/cook`))
  }, ids[1])
  expect(cached).toBe(false)
})
