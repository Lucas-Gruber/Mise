import { expect, test } from '@playwright/test'

test.use({ locale: 'de-DE' })

test('serves a valid web app manifest', async ({ request }) => {
  const res = await request.get('/manifest.webmanifest')
  expect(res.ok()).toBe(true)
  const manifest = await res.json()
  expect(manifest).toMatchObject({ id: '/', name: 'Mise', display: 'standalone', start_url: '/' })
  const purposes = manifest.icons.map((i: { purpose?: string }) => i.purpose ?? 'any')
  expect(purposes).toContain('maskable')
  expect(manifest.icons.some((i: { sizes: string }) => i.sizes === '512x512')).toBe(true)
})

test('links manifest and Apple touch icon', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1)
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
    'href',
    '/apple-touch-icon.png',
  )
})

test('works offline after the first visit', async ({ page, context }) => {
  await page.goto('/')
  // Wait until the service worker is activated. In "prompt" mode it does not claim open pages,
  // so it only controls the page after the next navigation.
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    const sw = reg.active
    if (sw && sw.state !== 'activated') {
      await new Promise((resolve) => sw.addEventListener('statechange', resolve))
    }
  })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  // Visit a page while online so it lands in the page cache.
  await page.goto('/recipes')
  await expect(page.getByRole('heading', { level: 1, name: 'Rezepte' })).toBeVisible()

  await context.setOffline(true)

  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Rezepte' })).toBeVisible()
  await expect(page.getByText('Du bist offline.', { exact: false })).toBeVisible()

  // A page that was never visited falls back to the offline page.
  await page.goto('/shopping')
  await expect(page.getByRole('heading', { name: 'Du bist offline' })).toBeVisible()

  await context.setOffline(false)
})
