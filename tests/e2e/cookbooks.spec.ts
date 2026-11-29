import { expect, test, type APIRequestContext } from '@playwright/test'

test.use({ locale: 'de-DE' })

async function registerUser(request: APIRequestContext, baseURL: string, name: string) {
  const email = `${name.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@mise.test`
  const res = await request.post('/api/v1/auth/register', {
    data: { displayName: name, email, password: 'second user password' },
    headers: { origin: new URL(baseURL).origin },
  })
  expect(res.status()).toBe(201)
  return { email }
}

test('create, open, edit and share a cookbook', async ({ page, baseURL, playwright }) => {
  const title = `Familienrezepte ${test.info().project.name} ${Date.now()}`

  await page.goto('/cookbooks')
  await page.getByRole('button', { name: 'Neues Kochbuch' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Titel', { exact: true }).fill(title)
  await dialog.getByLabel('Untertitel').fill('seit 1987')
  await dialog.getByRole('button', { name: 'Speichern' }).click()

  // Lands on the new cookbook.
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
  await expect(page.getByText('seit 1987').first()).toBeVisible()
  await expect(page.getByText('0 Rezepte')).toBeVisible()

  // Appears in the library shelf.
  await page.goto('/cookbooks')
  await expect(page.getByRole('link', { name: new RegExp(title) })).toBeVisible()
  await page.getByRole('link', { name: new RegExp(title) }).click()

  // Edit.
  await page.getByRole('button', { name: 'Weitere Aktionen' }).click()
  await page.getByRole('menuitem', { name: 'Bearbeiten' }).click()
  await page.getByRole('dialog').getByLabel('Untertitel').fill('Omas Klassiker')
  await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Omas Klassiker').first()).toBeVisible()

  // Share with a second account.
  const other = await playwright.request.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  })
  const { email } = await registerUser(other, baseURL!, 'Bea')
  await page.getByRole('button', { name: 'Weitere Aktionen' }).click()
  await page.getByRole('menuitem', { name: 'Mitglieder' }).click()
  const members = page.getByRole('dialog')
  await members.getByPlaceholder('E-Mail oder Benutzername').fill(email)
  await members.getByRole('button', { name: 'Teilen' }).click()
  await expect(members.getByText('Bea', { exact: true })).toBeVisible()

  // The second user now sees the shared cookbook.
  const list = await other.get('/api/v1/cookbooks')
  const { items } = await list.json()
  expect(items).toEqual(
    expect.arrayContaining([expect.objectContaining({ title, role: 'editor', shared: true })]),
  )
  await other.dispose()
})
