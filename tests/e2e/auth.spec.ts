import { expect, test } from '@playwright/test'
import { ADMIN } from './fixtures'

test.use({ locale: 'de-DE', storageState: { cookies: [], origins: [] } })

test('redirects anonymous visitors to the login page', async ({ page }) => {
  await page.goto('/recipes')
  await expect(page).toHaveURL(
    (url) => url.pathname === '/login' && url.searchParams.get('next') === '/recipes',
  )
  await expect(page.getByRole('heading', { name: 'Willkommen zurück' })).toBeVisible()
})

test('rejects wrong credentials with a neutral message', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('E-Mail oder Benutzername').fill(ADMIN.email)
  await page.getByLabel('Passwort').fill('definitely wrong')
  await page.getByRole('button', { name: 'Anmelden' }).click()
  await expect(page.getByRole('alert')).toHaveText('E-Mail/Benutzername oder Passwort ist falsch.')
})

test('signs in, returns to the requested page and signs out', async ({ page }) => {
  await page.goto('/cookbooks')
  await page.getByLabel('E-Mail oder Benutzername').fill(ADMIN.email.toUpperCase())
  await page.getByLabel('Passwort').fill(ADMIN.password)
  await page.getByRole('button', { name: 'Anmelden' }).click()
  await expect(page).toHaveURL((url) => url.pathname === '/cookbooks')

  await page.goto('/profile')
  await expect(page.getByText(ADMIN.displayName)).toBeVisible()
  await page.getByRole('button', { name: 'Abmelden' }).click()
  await expect(page).toHaveURL((url) => url.pathname === '/login')
  await page.goto('/')
  await expect(page).toHaveURL(/\/login/)
})

test('API rejects cross-site state-changing requests', async ({ request, baseURL }) => {
  const res = await request.post('/api/v1/auth/login', {
    data: { identifier: ADMIN.email, password: ADMIN.password },
    headers: { origin: 'https://evil.example' },
  })
  expect(res.status()).toBe(403)
  const ok = await request.post('/api/v1/auth/login', {
    data: { identifier: ADMIN.email, password: ADMIN.password },
    headers: { origin: new URL(baseURL!).origin },
  })
  expect(ok.status()).toBe(200)
})

test('keeps credentials typed or autofilled before the app hydrated', async ({ page }) => {
  // Hold back the app's JavaScript until the fields are filled, like a slow phone with autofill.
  let release!: () => void
  const released = new Promise<void>((r) => (release = r))
  await page.route('**/_nuxt/**', async (route) => {
    if (route.request().resourceType() === 'script') await released
    await route.continue()
  })
  await page.goto('/login', { waitUntil: 'commit' })
  await expect(page.getByLabel('E-Mail oder Benutzername')).toBeVisible()
  await page.getByLabel('E-Mail oder Benutzername').fill(ADMIN.email)
  await page.getByLabel('Passwort').fill(ADMIN.password)
  release()
  await page.getByRole('button', { name: 'Anmelden' }).click()
  await expect(page).toHaveURL((url) => url.pathname === '/')
})
