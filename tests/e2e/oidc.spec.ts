import { expect, test, type Page } from '@playwright/test'

/**
 * Single sign-on against a real OpenID Connect provider (scripts/e2e-oidc-provider.mjs):
 * authorization code + PKCE, discovery, claims, groups, provisioning and account linking.
 */
test.use({ locale: 'de-DE', storageState: { cookies: [], origins: [] } })

async function signInAtProvider(page: Page, login: string) {
  await page.locator('input[name="login"]').fill(login)
  await page.locator('input[name="password"]').fill('any password')
  await page.locator('button[type="submit"]').click()
  // Consent screen of the test provider.
  await page.locator('button[type="submit"]').click()
}

test('first sign-in via SSO creates the account; admin group grants the admin role', async ({
  page,
}) => {
  test.skip(test.info().project.name !== 'desktop', 'uses one provider session; run once')
  const login = `anna-${Date.now()}-admin`
  await page.goto('/login?next=/cookbooks')
  await page.getByRole('link', { name: 'Mit Test-SSO anmelden' }).click()
  await signInAtProvider(page, login)

  await expect(page).toHaveURL((url) => url.pathname === '/cookbooks')
  await page.goto('/profile')
  await expect(page.getByText(`SSO ${login}`)).toBeVisible()
  await expect(page.getByText('Administrator', { exact: true })).toBeVisible()
  // SSO-only account: no password to change, the identity is listed.
  await expect(page.getByRole('button', { name: 'Passwort ändern' })).toHaveCount(0)
  await expect(
    page.getByRole('region', { name: 'Single Sign-On' }).getByText(`${login}@sso.test`),
  ).toBeVisible()
  // The only sign-in method cannot be unlinked.
  await page.getByRole('button', { name: 'Verknüpfung mit Test-SSO trennen' }).click()
  await expect(
    page
      .getByRole('region', { name: /Benachrichtigungen/ })
      .getByText('Das ist deine einzige Anmeldemöglichkeit'),
  ).toBeVisible()
})

test('a local account links SSO in the profile and can then sign in with it', async ({
  page,
  baseURL,
}) => {
  test.skip(test.info().project.name !== 'desktop', 'uses one provider session; run once')
  const headers = { origin: new URL(baseURL!).origin }
  const email = `lina-${Date.now()}@mise.test`
  const res = await page.request.post('/api/v1/auth/register', {
    headers,
    data: { displayName: 'Lina Lokal', email, password: 'local password 1' },
  })
  expect(res.status()).toBe(201)

  await page.goto('/profile')
  await page.getByRole('link', { name: 'Mit Test-SSO verknüpfen' }).click()
  const login = `lina-sso-${Date.now()}`
  await signInAtProvider(page, login)
  await expect(page).toHaveURL(/\/profile/)
  await expect(page.getByText(`${login}@sso.test`)).toBeVisible()

  // Sign out, then sign in via SSO: it is the same local account.
  await page.getByRole('button', { name: 'Abmelden' }).click()
  await expect(page).toHaveURL(/\/login/)
  await page.getByRole('link', { name: 'Mit Test-SSO anmelden' }).click()
  // The provider may still have a session; sign in again if it asks.
  if (
    await page
      .locator('input[name="login"]')
      .isVisible()
      .catch(() => false)
  ) {
    await signInAtProvider(page, login)
  }
  await expect(page).toHaveURL((url) => url.pathname === '/')
  await page.goto('/profile')
  await expect(page.getByText('Lina Lokal')).toBeVisible()
  // Unlinking works now because the password still exists.
  await page.getByRole('button', { name: 'Verknüpfung mit Test-SSO trennen' }).click()
  await expect(page.getByRole('link', { name: 'Mit Test-SSO verknüpfen' })).toBeVisible()
})

test('a forged or replayed callback is rejected', async ({ page }) => {
  await page.goto('/api/v1/auth/oidc/callback?code=abc&state=forged')
  await expect(page).toHaveURL(/\/login\?error=oidc_invalid_state/)
  await expect(page.getByRole('alert')).toContainText('abgelaufen oder konnte nicht bestätigt')
})
