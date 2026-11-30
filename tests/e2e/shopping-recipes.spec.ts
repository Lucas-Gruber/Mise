import { expect, test } from '@playwright/test'

test.use({ locale: 'de-DE' })

const recipe = (title: string, amount: number, unit: 'servings' | 'pieces', flour: object) => ({
  recipe: {
    title,
    status: 'published',
    yield: { amount, unit },
    ingredientGroups: [
      {
        id: 'g',
        ingredients: [
          { id: 'flour', name: 'Mehl', quantity: flour },
          { id: 'eggs', name: 'Eier', quantity: { kind: 'exact', value: 1, unit: null } },
        ],
      },
    ],
    steps: [{ id: 's', body: 'Zubereiten.' }],
  },
  options: { duplicatePolicy: 'create' },
})

test('several recipes go onto the shopping list at once and equal ingredients add up', async ({
  page,
  browser,
  baseURL,
}) => {
  // A fresh account, so the list is not shared with other tests.
  const headers = { origin: new URL(baseURL!).origin }
  const invite = await page.request.post('/api/v1/invitations', { headers, data: {} })
  const { token } = (await invite.json()) as { token: string }
  const ctx = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    locale: 'de-DE',
  })
  const user = ctx.request
  const registered = await user.post('/api/v1/auth/register', {
    headers,
    data: {
      displayName: 'Wochenplan',
      email: `plan-${test.info().project.name}-${Date.now()}@mise.test`,
      password: 'meal plan password',
      invitationToken: token,
    },
  })
  expect(registered.status()).toBe(201)
  for (const body of [
    recipe('Pfannkuchen Plan', 2, 'servings', { kind: 'exact', value: 200, unit: 'g' }),
    recipe('Brötchen Plan', 6, 'pieces', { kind: 'exact', value: 0.5, unit: 'kg' }),
  ]) {
    expect((await user.post('/api/v1/recipes', { headers, data: body })).status()).toBe(201)
  }

  const p = await ctx.newPage()
  await p.goto('/shopping')
  await p.getByRole('button', { name: 'Rezepte hinzufügen' }).click()
  const sheet = p.getByRole('dialog', { name: 'Rezepte hinzufügen' })
  await sheet.getByRole('textbox', { name: 'Rezepte suchen' }).fill('Plan')
  await sheet.getByRole('button', { name: /Pfannkuchen Plan/ }).click()
  await sheet.getByRole('button', { name: /Brötchen Plan/ }).click()

  // 4 servings pancakes (×2) and 12 rolls (×2).
  await sheet.getByRole('spinbutton', { name: 'Menge für Pfannkuchen Plan' }).fill('4')
  await sheet.getByRole('spinbutton', { name: 'Menge für Brötchen Plan' }).fill('12')
  await expect(sheet.getByText('Stück', { exact: true })).toBeVisible()
  await sheet.getByRole('button', { name: '2 Rezepte hinzufügen' }).click()

  await expect(
    p.getByRole('region', { name: /Benachrichtigungen/ }).getByText('2 Rezepte übernommen'),
  ).toBeVisible()
  await expect(sheet).toHaveCount(0)
  // 400 g + 1 kg flour → 1.4 kg; 2 + 2 eggs → 4, one entry each.
  const flour = p.getByRole('checkbox', { name: /Mehl/ })
  await expect(flour).toHaveCount(1)
  await expect(p.getByRole('listitem').filter({ hasText: 'Mehl' })).toContainText('1,4 kg')
  await expect(p.getByRole('listitem').filter({ hasText: 'Eier' })).toContainText('4')
  await ctx.close()
})
