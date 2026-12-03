#!/usr/bin/env node
/**
 * End-to-end smoke test of the Docker Compose installation (compose.yaml):
 * built-in PostgreSQL + Valkey + the Mise image. Starts a throwaway stack, then checks
 * first-admin registration, image upload, recipe creation, Valkey usage, persistence across a
 * restart of Mise (database + media volume) and the admin CLI. Removes everything afterwards.
 *
 *   MISE_IMAGE=mise:smoke node scripts/compose-smoke.mjs
 *
 * Optional: SMOKE_PORT (default 3300), SMOKE_KEEP=1 (keep the stack), POSTGRES_IMAGE and
 * VALKEY_IMAGE (e.g. a registry mirror).
 */
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { deflateSync } from 'node:zlib'

const image = process.env.MISE_IMAGE
if (!image) {
  console.error('MISE_IMAGE is required (e.g. a locally built image: mise:smoke)')
  process.exit(2)
}
const port = process.env.SMOKE_PORT || '3300'
const base = `http://localhost:${port}`
const project = `mise-smoke-${randomBytes(3).toString('hex')}`
const env = {
  ...process.env,
  MISE_IMAGE: image,
  MISE_PORT: port,
  MISE_PUBLIC_URL: base,
  POSTGRES_PASSWORD: randomBytes(18).toString('base64url'),
  MISE_VALKEY_URL: 'redis://valkey:6379',
  MISE_REGISTRATION: 'invite',
}
const compose = (...args) =>
  execFileSync(
    'docker',
    ['compose', '-p', project, '--profile', 'builtin-postgres', '--profile', 'valkey', ...args],
    { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
  )

function step(name) {
  console.log(`\n▶ ${name}`)
}
function assert(condition, message) {
  if (!condition) throw new Error(`Assertion failed: ${message}`)
  console.log(`  ✓ ${message}`)
}

/** Minimal PNG encoder (solid color), so the script needs no dependencies. */
function png(width, height, [r, g, b]) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c >>> 0
  })
  const crc = (buf) => {
    let c = 0xffffffff
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length)
    out.writeUInt32BE(data.length, 0)
    out.write(type, 4, 'latin1')
    data.copy(out, 8)
    out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length)
    return out
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr.set([8, 2, 0, 0, 0], 8) // 8 bit, RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array(width).fill([r, g, b]).flat())])
  const raw = Buffer.concat(Array(height).fill(row))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

let cookie = ''
async function api(path, init = {}) {
  const res = await fetch(`${base}${path}`, {
    ...init,
    redirect: 'manual',
    headers: { origin: base, ...(cookie && { cookie }), ...init.headers },
  })
  const set = res.headers.getSetCookie().find((c) => c.startsWith('mise_session='))
  if (set) cookie = set.split(';')[0]
  return res
}
const json = (body) => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
})

async function waitReady(timeoutMs = 120_000) {
  const until = Date.now() + timeoutMs
  while (Date.now() < until) {
    try {
      const res = await fetch(`${base}/api/health/ready`)
      if (res.ok) return
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 1000))
  }
  console.error(compose('logs', '--no-color', '--tail', '80', 'mise'))
  throw new Error('Mise did not become ready in time')
}

async function main() {
  step(`Start stack ${project} (${image})`)
  compose('up', '-d')
  await waitReady()
  assert(true, 'Mise is ready (migrations applied against the built-in PostgreSQL)')

  step('First account becomes administrator')
  const email = 'admin@example.com'
  const password = randomBytes(12).toString('base64url')
  let res = await api(
    '/api/v1/auth/register',
    json({ displayName: 'Smoke Admin', email, password }),
  )
  const registered = await res.json()
  assert(res.status === 201, `registration returns 201 (got ${res.status})`)
  assert(registered.user.role === 'admin', 'first user is admin')
  res = await api(
    '/api/v1/auth/register',
    json({ displayName: 'X', email: 'x@example.com', password }),
  )
  assert(res.status === 403, `further registration needs an invitation (got ${res.status})`)

  step('Image upload and recipe')
  const form = new FormData()
  form.set('kind', 'recipe_image')
  form.set('file', new Blob([png(640, 400, [122, 158, 126])], { type: 'image/png' }), 'cover.png')
  res = await api('/api/v1/media', { method: 'POST', body: form })
  const media = await res.json()
  assert(res.status === 201, `upload returns 201 (got ${res.status})`)
  res = await api(
    '/api/v1/recipes',
    json({
      recipe: {
        title: 'Smoke-Test-Suppe',
        status: 'published',
        yield: { amount: 2, unit: 'servings' },
        ingredientGroups: [
          {
            id: 'g',
            ingredients: [
              { id: 'w', name: 'Wasser', quantity: { kind: 'exact', value: 1, unit: 'l' } },
            ],
          },
        ],
        steps: [{ id: 's', body: 'Kochen.' }],
        images: [{ mediaId: media.id, role: 'cover' }],
      },
      options: { duplicatePolicy: 'create' },
    }),
  )
  const created = await res.json()
  assert(res.status === 201, `recipe created (got ${res.status})`)
  const recipeId = created.recipe.id

  step('Valkey holds the shared rate-limit counters')
  const keys = Number(compose('exec', '-T', 'valkey', 'valkey-cli', 'dbsize').trim())
  assert(keys > 0, `Valkey has ${keys} key(s)`)

  step('Restart Mise: data and images persist')
  compose('restart', 'mise')
  await waitReady()
  res = await api(`/api/v1/recipes/${recipeId}`)
  const recipe = await res.json()
  assert(res.status === 200, 'session survives the restart')
  assert(recipe.title === 'Smoke-Test-Suppe', 'recipe is still there')
  res = await api(`/api/v1/media/${media.id}/w640`)
  const bytes = Buffer.from(await res.arrayBuffer())
  assert(res.status === 200, `image is served from the media volume (got ${res.status})`)
  assert(bytes.subarray(8, 12).toString('latin1') === 'WEBP', 'image is delivered as WebP')

  step('Admin CLI inside the container')
  const users = compose('exec', '-T', 'mise', 'node', '.output/server/admin.ts', 'list-users')
  assert(users.includes(email) && users.includes('admin'), 'list-users shows the administrator')

  step('Container health check')
  const id = compose('ps', '-q', 'mise').trim()
  let health = ''
  for (let i = 0; i < 60 && health !== 'healthy'; i++) {
    health = execFileSync('docker', ['inspect', '-f', '{{.State.Health.Status}}', id], {
      encoding: 'utf8',
    }).trim()
    if (health !== 'healthy') await new Promise((r) => setTimeout(r, 2000))
  }
  assert(health === 'healthy', `Docker reports the Mise container as ${health}`)
}

let failed = false
try {
  await main()
  console.log('\nCompose smoke test passed.')
} catch (error) {
  failed = true
  console.error(`\n✗ ${error instanceof Error ? error.message : error}`)
} finally {
  if (process.env.SMOKE_KEEP) {
    console.log(`Stack kept: docker compose -p ${project} down -v`)
  } else {
    compose('down', '-v', '--remove-orphans')
  }
}
process.exit(failed ? 1 : 0)
