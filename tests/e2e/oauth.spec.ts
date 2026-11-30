import { createHash, randomBytes } from 'node:crypto'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { expect, test } from '@playwright/test'

test.use({ locale: 'de-DE' })

test('OAuth 2.1 + PKCE flow for an MCP client (ChatGPT-style)', async ({ page, baseURL }) => {
  test.skip(test.info().project.name !== 'desktop', 'run once')
  const base = new URL(baseURL!).origin
  const redirectUri = 'https://client.example/callback'

  // Discovery.
  const prm = await (await fetch(`${base}/.well-known/oauth-protected-resource`)).json()
  expect(prm.resource).toBe(`${base}/mcp`)
  const asm = await (await fetch(`${base}/.well-known/oauth-authorization-server`)).json()
  expect(asm.code_challenge_methods_supported).toEqual(['S256'])

  // Dynamic client registration.
  const reg = await fetch(asm.registration_endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      client_name: 'Test Agent',
      redirect_uris: [redirectUri],
      token_endpoint_auth_method: 'none',
    }),
  })
  expect(reg.status).toBe(201)
  const { client_id } = await reg.json()
  const badReg = await fetch(asm.registration_endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ redirect_uris: ['javascript:alert(1)'] }),
  })
  expect(badReg.status).toBe(400)

  // Authorization with consent in the browser (user is signed in via storage state).
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const authorizeUrl = new URL(asm.authorization_endpoint)
  for (const [k, v] of Object.entries({
    response_type: 'code',
    client_id,
    redirect_uri: redirectUri,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state: 'xyz',
    resource: `${base}/mcp`,
    scope: 'recipes:read cookbooks:read',
  }))
    authorizeUrl.searchParams.set(k, v)

  let callback: URL | undefined
  await page.route('https://client.example/**', (route) => {
    callback = new URL(route.request().url())
    return route.fulfill({ status: 200, body: 'ok' })
  })
  await page.goto(authorizeUrl.toString())
  await expect(page.getByRole('heading', { name: 'Test Agent mit Mise verbinden?' })).toBeVisible()
  await expect(page.getByText('deine Rezepte lesen und durchsuchen')).toBeVisible()
  await page.getByRole('button', { name: 'Erlauben' }).click()
  await expect.poll(() => callback?.searchParams.get('code')).toBeTruthy()
  expect(callback!.searchParams.get('state')).toBe('xyz')
  const code = callback!.searchParams.get('code')!

  const token = async (body: Record<string, string>) =>
    fetch(asm.token_endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(body).toString(),
    })

  // Wrong verifier fails; the code is single-use.
  const wrong = await token({
    grant_type: 'authorization_code',
    code,
    client_id,
    redirect_uri: redirectUri,
    code_verifier: randomBytes(32).toString('base64url'),
  })
  expect((await wrong.json()).error).toBe('invalid_grant')

  // Fresh authorization for the real exchange.
  callback = undefined
  await page.goto(authorizeUrl.toString())
  await page.getByRole('button', { name: 'Erlauben' }).click()
  await expect.poll(() => callback?.searchParams.get('code')).toBeTruthy()
  const res = await token({
    grant_type: 'authorization_code',
    code: callback!.searchParams.get('code')!,
    client_id,
    redirect_uri: redirectUri,
    code_verifier: verifier,
  })
  expect(res.status).toBe(200)
  const tokens = await res.json()
  expect(tokens).toMatchObject({ token_type: 'Bearer', scope: 'recipes:read cookbooks:read' })

  // The access token works for MCP, with the granted scopes only …
  const client = new Client({ name: 'oauth-e2e', version: '1.0.0' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL('/mcp', base), {
      requestInit: { headers: { authorization: `Bearer ${tokens.access_token}` } },
    }),
  )
  expect((await client.callTool({ name: 'list_cookbooks', arguments: {} })).isError).toBeFalsy()
  expect(
    (await client.callTool({ name: 'create_cookbook', arguments: { title: 'x' } })).isError,
  ).toBe(true)
  await client.close()

  // … but is audience-bound: not accepted by the REST API.
  const rest = await fetch(`${base}/api/v1/recipes`, {
    headers: { authorization: `Bearer ${tokens.access_token}` },
  })
  expect(rest.status).toBe(401)

  // Refresh rotation and reuse detection.
  const refreshed = await (
    await token({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id })
  ).json()
  expect(refreshed.access_token).toBeTruthy()
  const reuse = await token({
    grant_type: 'refresh_token',
    refresh_token: tokens.refresh_token,
    client_id,
  })
  expect((await reuse.json()).error).toBe('invalid_grant')
  // Reuse revoked the whole grant, including the newest tokens.
  const afterReuse = await fetch(`${base}/mcp`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${refreshed.access_token}`,
      'content-type': 'application/json',
    },
    body: '{}',
  })
  expect(afterReuse.status).toBe(401)
})
