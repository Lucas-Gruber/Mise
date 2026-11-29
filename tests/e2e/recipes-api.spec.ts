import { expect, test } from '@playwright/test'
import { cinnamonRolls } from '../unit/recipe/fixtures'

test('recipe REST API: create, read, update, list, cookbooks', async ({ request, baseURL }) => {
  const headers = { origin: new URL(baseURL!).origin }
  const suffix = `${test.info().project.name}-${Date.now()}`

  const cb = await request.post('/api/v1/cookbooks', { headers, data: { title: `API ${suffix}` } })
  expect(cb.status()).toBe(201)
  const cookbook = await cb.json()

  const created = await request.post('/api/v1/recipes', {
    headers: { ...headers, 'idempotency-key': `e2e-${suffix}` },
    data: {
      recipe: { ...cinnamonRolls, title: `Zimtschnecken ${suffix}` },
      options: { cookbookId: cookbook.id },
    },
  })
  expect(created.status()).toBe(201)
  const { recipe, warnings } = await created.json()
  expect(recipe.revision).toBe(1)
  expect(warnings.length).toBeGreaterThan(0)

  const replay = await request.post('/api/v1/recipes', {
    headers: { ...headers, 'idempotency-key': `e2e-${suffix}` },
    data: {
      recipe: { ...cinnamonRolls, title: `Zimtschnecken ${suffix}` },
      options: { cookbookId: cookbook.id },
    },
  })
  expect((await replay.json()).recipe.id).toBe(recipe.id)

  const patched = await request.patch(`/api/v1/recipes/${recipe.id}`, {
    headers,
    data: { patch: { status: 'published' }, options: { expectedRevision: 1 } },
  })
  expect(patched.status()).toBe(200)
  expect((await patched.json()).revision).toBe(2)

  const stale = await request.patch(`/api/v1/recipes/${recipe.id}`, {
    headers,
    data: { patch: { title: 'x' }, options: { expectedRevision: 1 } },
  })
  expect(stale.status()).toBe(409)
  expect((await stale.json()).data.error).toMatchObject({
    code: 'CONFLICT',
    reason: 'revision_mismatch',
  })

  const list = await request.get('/api/v1/recipes', { params: { q: 'zimt' } })
  expect((await list.json()).items.map((r: { id: string }) => r.id)).toContain(recipe.id)

  const inBook = await request.get(`/api/v1/cookbooks/${cookbook.id}/recipes`)
  expect((await inBook.json()).items.map((r: { id: string }) => r.id)).toEqual([recipe.id])

  const me = await request.patch(`/api/v1/recipes/${recipe.id}/me`, {
    headers,
    data: { favorite: true, rating: 4 },
  })
  expect(await me.json()).toMatchObject({ favorite: true, rating: 4 })

  const invalid = await request.post('/api/v1/recipes', {
    headers,
    data: { recipe: { title: '' } },
  })
  expect(invalid.status()).toBe(422)
  expect((await invalid.json()).data.error.code).toBe('VALIDATION')

  expect((await request.get('/api/v1/recipes/not-a-uuid')).status()).toBe(404)
  const schema = await request.get('/api/v1/schemas/recipe')
  expect((await schema.json()).type).toBe('object')
})

test('recipe API requires authentication', async ({ playwright, baseURL }) => {
  const anon = await playwright.request.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  })
  expect((await anon.get('/api/v1/recipes')).status()).toBe(401)
  await anon.dispose()
})
