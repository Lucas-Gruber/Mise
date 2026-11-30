import { expect, test, type APIRequestContext, type Browser } from '@playwright/test'

test.use({ locale: 'de-DE' })

async function newAccount(
  page: { request: APIRequestContext },
  browser: Browser,
  base: string,
  name: string,
) {
  const headers = { origin: new URL(base).origin }
  const { token } = await (
    await page.request.post('/api/v1/invitations', { headers, data: {} })
  ).json()
  const ctx = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    locale: 'de-DE',
  })
  const email = `${name.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@mise.test`
  const res = await ctx.request.post('/api/v1/auth/register', {
    headers,
    data: { displayName: name, email, password: 'shared list password', invitationToken: token },
  })
  expect(res.status()).toBe(201)
  return { ctx, email }
}

test('share a shopping list, work on it together, leave, rename and delete lists', async ({
  page,
  browser,
  baseURL,
}) => {
  test.skip(test.info().project.name !== 'desktop', 'two accounts; run once')
  const owner = await newAccount(page, browser, baseURL!, 'Olga')
  const guest = await newAccount(page, browser, baseURL!, 'Gustav')
  const o = await owner.ctx.newPage()
  await o.goto('/shopping')

  // Share the default list.
  await o.getByRole('button', { name: 'Listenaktionen' }).click()
  await o.getByRole('menuitem', { name: 'Teilen' }).click()
  const share = o.getByRole('dialog')
  await share.getByRole('textbox', { name: 'E-Mail oder Benutzername' }).fill(guest.email)
  await share.getByRole('button', { name: 'Liste teilen' }).click()
  await expect(share.getByText('Gustav')).toBeVisible()
  await expect(share.getByText('Mitglied', { exact: true })).toBeVisible()
  await o.keyboard.press('Escape')
  await expect(o.getByRole('button', { name: 'Gemeinsame Liste' })).toBeVisible()

  // The guest has no list of their own yet, so the shared list opens directly.
  const g = await guest.ctx.newPage()
  await g.goto('/shopping')
  await expect(g.getByRole('button', { name: 'Gemeinsame Liste' })).toBeVisible()
  const input = g.getByRole('textbox', { name: 'Eintrag hinzufügen' })
  await input.fill('Kaffee')
  await input.press('Enter')
  await expect(g.getByRole('checkbox', { name: /Kaffee/ })).toBeVisible()
  await o.reload()
  await expect(o.getByRole('checkbox', { name: /Kaffee/ })).toBeVisible()

  // The guest leaves; the list disappears for them.
  await g.getByRole('button', { name: 'Gemeinsame Liste' }).click()
  await g.getByRole('dialog').getByRole('button', { name: 'Liste verlassen' }).click()
  await expect(
    g.getByRole('region', { name: /Benachrichtigungen/ }).getByText('Du hast die Liste verlassen'),
  ).toBeVisible()
  await expect(g.getByRole('combobox', { name: 'Liste wählen' })).toHaveCount(0)

  // Owner: rename, create a second list, delete it again.
  await o.getByRole('button', { name: 'Listenaktionen' }).click()
  await o.getByRole('menuitem', { name: 'Umbenennen' }).click()
  await o.getByRole('textbox', { name: 'Name der Liste' }).fill('Wocheneinkauf')
  await o.getByRole('button', { name: 'Speichern' }).click()
  await o.getByRole('button', { name: 'Listenaktionen' }).click()
  await o.getByRole('menuitem', { name: 'Neue Liste' }).click()
  await o.getByRole('textbox', { name: 'Name der Liste' }).fill('Drogerie')
  await o.getByRole('button', { name: 'Speichern' }).click()
  const ownerSelect = o.getByRole('combobox', { name: 'Liste wählen' })
  await expect(ownerSelect).toContainText('Drogerie')
  await o.getByRole('button', { name: 'Listenaktionen' }).click()
  await o.getByRole('menuitem', { name: 'Liste löschen' }).click()
  await o.getByRole('dialog').getByRole('button', { name: 'Liste löschen' }).click()
  await expect(o.getByRole('combobox', { name: 'Liste wählen' })).toHaveCount(0)
  await expect(o.getByRole('checkbox', { name: /Kaffee/ })).toBeVisible()

  await owner.ctx.close()
  await guest.ctx.close()
})
