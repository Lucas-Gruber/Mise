import { execFileSync } from 'node:child_process'
import { expect, test } from '@playwright/test'

test.use({ locale: 'de-DE' })

const databaseUrl = process.env.E2E_DATABASE_URL ?? 'postgres://mise:mise@localhost:5432/mise_e2e'

test('admin CLI password reset forces a new password at the next sign-in', async ({
  page,
  browser,
  baseURL,
}) => {
  // A fresh account via invitation, so the shared admin session stays untouched.
  const invite = await page.request.post('/api/v1/invitations', {
    headers: { origin: baseURL! },
    data: {},
  })
  expect(invite.status()).toBe(201)
  const { token } = (await invite.json()) as { token: string }
  const email = `rita-${test.info().project.name}-${Date.now()}@mise.test`
  const guest = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    locale: 'de-DE',
  })
  const register = await guest.request.post('/api/v1/auth/register', {
    headers: { origin: baseURL! },
    data: {
      displayName: 'Rita Reset',
      email,
      password: 'forgotten password 1',
      invitationToken: token,
    },
  })
  expect(register.status()).toBe(201)
  await guest.clearCookies()

  const output = execFileSync('node', ['server/cli/admin.ts', 'reset-password', email], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
    encoding: 'utf8',
  })
  const temporary = /New password: (\S+)/.exec(output)![1]!

  const p = await guest.newPage()
  await p.goto('/login')
  await p.getByLabel('E-Mail oder Benutzername').fill(email)
  await p.getByLabel('Passwort').fill(temporary)
  await p.getByRole('button', { name: 'Anmelden' }).click()
  await expect(p).toHaveURL(/\/profile$/)
  await expect(p.getByRole('heading', { name: 'Bitte wähle ein neues Passwort' })).toBeVisible()

  // Everything else is blocked – in the app and on the server.
  await p.goto('/recipes')
  await expect(p).toHaveURL(/\/profile$/)
  const blocked = await p.request.get('/api/v1/recipes')
  expect(blocked.status()).toBe(403)
  expect((await blocked.json()).data.error.reason).toBe('password_change_required')

  const form = p.getByTestId('password-required')
  await form.getByLabel('Aktuelles Passwort').fill(temporary)
  await form.getByLabel('Neues Passwort', { exact: true }).fill('my own new password')
  await form.getByLabel('Neues Passwort wiederholen').fill('my own new password')
  await form.getByRole('button', { name: 'Passwort ändern' }).click()
  await expect(
    p
      .getByRole('region', { name: /Benachrichtigungen/ })
      .getByText('Passwort geändert. Andere Geräte wurden abgemeldet.'),
  ).toBeVisible()
  await expect(p.getByTestId('password-required')).toHaveCount(0)

  expect((await p.request.get('/api/v1/recipes')).status()).toBe(200)
  await p.goto('/recipes')
  await expect(p).toHaveURL(/\/recipes$/)
  await guest.close()
})

test('signed-in users can change their password from the profile', async ({ browser, baseURL }) => {
  test.skip(test.info().project.name !== 'desktop', 'run once')
  const ctx = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    locale: 'de-DE',
  })
  const admin = await ctx.request.post('/api/v1/auth/login', {
    headers: { origin: baseURL! },
    data: { identifier: 'ada@mise.test', password: 'e2e correct horse battery' },
  })
  expect(admin.ok()).toBe(true)
  const invite = await ctx.request.post('/api/v1/invitations', {
    headers: { origin: baseURL! },
    data: {},
  })
  const { token } = (await invite.json()) as { token: string }
  await ctx.clearCookies()
  const email = `paul-${Date.now()}@mise.test`
  const registered = await ctx.request.post('/api/v1/auth/register', {
    headers: { origin: baseURL! },
    data: { displayName: 'Paul', email, password: 'first password 123', invitationToken: token },
  })
  expect(registered.status()).toBe(201)

  const p = await ctx.newPage()
  await p.goto('/profile')
  await p.getByRole('button', { name: 'Passwort ändern' }).click()
  const dialog = p.getByRole('dialog')
  await dialog.getByLabel('Aktuelles Passwort').fill('wrong password 123')
  await dialog.getByLabel('Neues Passwort', { exact: true }).fill('second password 123')
  await dialog.getByLabel('Neues Passwort wiederholen').fill('second password 123')
  await dialog.getByRole('button', { name: 'Passwort ändern' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Das aktuelle Passwort ist falsch.')
  await dialog.getByLabel('Aktuelles Passwort').fill('first password 123')
  await dialog.getByRole('button', { name: 'Passwort ändern' }).click()
  await expect(
    p
      .getByRole('region', { name: /Benachrichtigungen/ })
      .getByText('Passwort geändert. Andere Geräte wurden abgemeldet.'),
  ).toBeVisible()
  await expect(dialog).toHaveCount(0)
  await ctx.close()
})
