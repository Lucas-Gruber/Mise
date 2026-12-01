import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { expect, test } from '@playwright/test'
import { cinnamonRolls } from '../unit/recipe/fixtures'

type ToolResult = { isError?: boolean; content: { type: string; text: string }[] }
const json = (r: unknown) => JSON.parse((r as ToolResult).content[0]!.text)

async function connect(baseURL: string, token: string) {
  const client = new Client({ name: 'mise-e2e', version: '1.0.0' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL('/mcp', baseURL), {
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    }),
  )
  return client
}

test('MCP: agent imports a structured recipe into a cookbook', async ({ request, baseURL }) => {
  test.skip(test.info().project.name !== 'desktop', 'API-only test, run once')
  const headers = { origin: new URL(baseURL!).origin }

  const tokenRes = await request.post('/api/v1/tokens', {
    headers,
    data: {
      name: 'ChatGPT',
      scopes: [
        'recipes:read',
        'recipes:write',
        'cookbooks:read',
        'cookbooks:write',
        'profile:read',
      ],
    },
  })
  expect(tokenRes.status()).toBe(201)
  const { token } = await tokenRes.json()
  expect(token).toMatch(/^mise_pat_/)

  const client = await connect(baseURL!, token)
  const { tools } = await client.listTools()
  const names = tools.map((t) => t.name)
  for (const name of [
    'search',
    'fetch',
    'get_recipe_schema',
    'validate_recipe',
    'create_recipe',
    'get_recipe',
    'list_recipes',
    'search_recipes',
    'update_recipe',
    'delete_recipe',
    'list_cookbooks',
    'get_cookbook',
    'create_cookbook',
    'update_cookbook',
    'search_cookbooks',
    'add_recipe_to_cookbook',
    'create_cookbook_chapter',
    'move_recipe_in_cookbook',
    'remove_recipe_from_cookbook',
    'list_cookbook_recipes',
    'list_categories',
    'get_user_preferences',
    'list_kitchen_equipment',
  ]) {
    expect(names).toContain(name)
  }
  expect(tools.find((t) => t.name === 'delete_recipe')?.annotations?.destructiveHint).toBe(true)
  expect(tools.find((t) => t.name === 'get_recipe')?.annotations?.readOnlyHint).toBe(true)

  const schema = json(await client.callTool({ name: 'get_recipe_schema', arguments: {} }))
  expect(schema.guide).toContain('ingredientGroups')

  const invalid = json(
    await client.callTool({ name: 'validate_recipe', arguments: { recipe: { title: '' } } }),
  )
  expect(invalid.valid).toBe(false)

  const cookbook = json(
    await client.callTool({ name: 'create_cookbook', arguments: { title: `MCP ${Date.now()}` } }),
  )
  const key = `e2e-mcp-${Date.now()}`
  const created = json(
    await client.callTool({
      name: 'create_recipe',
      arguments: {
        recipe: { ...cinnamonRolls, title: `MCP Zimtschnecken ${key}` },
        cookbookId: cookbook.id,
        idempotencyKey: key,
      },
    }),
  )
  expect(created).toMatchObject({ status: 'draft', needsReview: true, skipped: false })

  // Retrying with the same key does not create a second recipe.
  const retry = json(
    await client.callTool({
      name: 'create_recipe',
      arguments: {
        recipe: { ...cinnamonRolls, title: `MCP Zimtschnecken ${key}` },
        cookbookId: cookbook.id,
        idempotencyKey: key,
      },
    }),
  )
  expect(retry.recipeId).toBe(created.recipeId)

  const recipe = json(
    await client.callTool({ name: 'get_recipe', arguments: { recipeId: created.recipeId } }),
  )
  expect(recipe.phases.length).toBeGreaterThan(0)
  expect(recipe.variants.map((v: { kind: string }) => v.kind)).toContain('thermomix')

  const found = json(await client.callTool({ name: 'search_recipes', arguments: { query: key } }))
  expect(found.items.map((r: { id: string }) => r.id)).toContain(created.recipeId)

  // ChatGPT connector contract: search → { results: [{ id, title, url }] }, fetch → document.
  const hits = json(await client.callTool({ name: 'search', arguments: { query: key } }))
  const hit = hits.results.find((r: { id: string }) => r.id === created.recipeId)
  expect(hit).toMatchObject({ title: `MCP Zimtschnecken ${key}` })
  expect(hit.url).toBe(`${new URL(baseURL!).origin}/recipes/${created.recipeId}`)
  const doc = json(await client.callTool({ name: 'fetch', arguments: { id: created.recipeId } }))
  expect(doc).toMatchObject({ id: created.recipeId, url: hit.url })
  expect(doc.text).toContain('## Zutaten')
  expect(doc.text).toContain('## Zubereitung')
  const missing = (await client.callTool({
    name: 'fetch',
    arguments: { id: 'nope' },
  })) as ToolResult
  expect(missing.isError).toBe(true)

  const chapter = json(
    await client.callTool({
      name: 'create_cookbook_chapter',
      arguments: { cookbookId: cookbook.id, title: 'Gebäck' },
    }),
  )
  await client.callTool({
    name: 'move_recipe_in_cookbook',
    arguments: { cookbookId: cookbook.id, recipeId: created.recipeId, chapterId: chapter.id },
  })
  const book = json(
    await client.callTool({ name: 'get_cookbook', arguments: { cookbookId: cookbook.id } }),
  )
  expect(book.recipes.map((r: { id: string }) => r.id)).toEqual([created.recipeId])
  expect(book.chapters.map((c: { title: string }) => c.title)).toEqual(['Gebäck'])
  expect(book.recipes[0].chapterId).toBe(chapter.id)

  // Conflicts and validation errors come back as tool errors the agent can act on.
  const stale = (await client.callTool({
    name: 'update_recipe',
    arguments: { recipeId: created.recipeId, patch: { title: 'x' }, expectedRevision: 99 },
  })) as ToolResult
  expect(stale.isError).toBe(true)
  expect(JSON.parse(stale.content[0]!.text).error).toBe('CONFLICT')

  // The recipe is visible in the web app's API for the same user.
  const viaRest = await request.get(`/api/v1/recipes/${created.recipeId}`)
  expect(viaRest.status()).toBe(200)
  await client.close()
})

test('MCP: rejects missing, invalid and under-scoped tokens', async ({ request, baseURL }) => {
  test.skip(test.info().project.name !== 'desktop', 'API-only test, run once')
  const headers = { origin: new URL(baseURL!).origin }

  const anonymous = await fetch(new URL('/mcp', baseURL), { method: 'POST', body: '{}' })
  expect(anonymous.status).toBe(401)
  expect(anonymous.headers.get('www-authenticate')).toContain('resource_metadata=')

  const bogus = await fetch(new URL('/mcp', baseURL), {
    method: 'POST',
    body: '{}',
    headers: { authorization: 'Bearer mise_pat_nope' },
  })
  expect(bogus.status).toBe(401)
  expect(bogus.headers.get('www-authenticate')).toContain('invalid_token')

  const readOnly = await (
    await request.post('/api/v1/tokens', {
      headers,
      data: { name: 'read only', scopes: ['recipes:read', 'cookbooks:read'] },
    })
  ).json()
  const client = await connect(baseURL!, readOnly.token)
  const denied = (await client.callTool({
    name: 'create_cookbook',
    arguments: { title: 'Nope' },
  })) as ToolResult
  expect(denied.isError).toBe(true)
  expect(JSON.parse(denied.content[0]!.text).error).toBe('FORBIDDEN')
  await client.close()

  // Revoked tokens stop working immediately.
  await request.delete(`/api/v1/tokens/${readOnly.info.id}`, { headers })
  const revoked = await fetch(new URL('/mcp', baseURL), {
    method: 'POST',
    body: '{}',
    headers: { authorization: `Bearer ${readOnly.token}` },
  })
  expect(revoked.status).toBe(401)
})
