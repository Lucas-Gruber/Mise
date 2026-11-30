import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { Validator } from '@seriousme/openapi-schema-validator'
import { describe, expect, it } from 'vitest'
import { buildOpenApiDocument, operations } from '../../server/openapi/document'

/** Route files that intentionally follow other specifications (MCP, OAuth 2.1, RFC 8414/9728). */
const NOT_DOCUMENTED = new Set([
  'ALL /mcp',
  'GET /.well-known/oauth-authorization-server',
  'GET /.well-known/oauth-protected-resource',
  'GET /.well-known/oauth-protected-resource/mcp',
  'GET /oauth/authorize',
  'POST /oauth/register',
  'POST /oauth/revoke',
  'POST /oauth/token',
])

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? routeFiles(full) : [full]
  })
}

/** server/api/v1/cookbooks/[id]/index.get.ts → "GET /api/v1/cookbooks/{id}" */
function routeOf(file: string, base: string, prefix: string): string {
  const rel = relative(base, file).replace(/\.ts$/, '')
  const match = /^(.*?)(?:\.(get|post|put|patch|delete))?$/.exec(rel)!
  const path = `${prefix}/${match[1]}`.replace(/\/index$/, '').replace(/\[(\w+)\]/g, '{$1}')
  return `${(match[2] ?? 'all').toUpperCase()} ${path || '/'}`
}

describe('OpenAPI document', () => {
  const doc = buildOpenApiDocument({ serverUrl: 'https://mise.example.com', version: '1.2.3' })

  it('is a valid OpenAPI 3.1 document', async () => {
    const result = await new Validator().validate(JSON.parse(JSON.stringify(doc)))
    expect(result.errors ?? []).toEqual([])
    expect(result.valid).toBe(true)
  })

  it('documents every REST route and nothing else', () => {
    const files = [
      ...routeFiles('server/api').map((f) => routeOf(f, 'server/api', '/api')),
      ...routeFiles('server/routes').map((f) => routeOf(f, 'server/routes', '')),
    ].filter((r) => !NOT_DOCUMENTED.has(r))
    const documented = operations.map((o) => `${o.method.toUpperCase()} ${o.path}`)
    expect([...documented].sort()).toEqual([...files].sort())
  })

  it('has unique operation ids, auth on every operation and resolvable references', () => {
    const ids: string[] = []
    const json = JSON.stringify(doc)
    for (const methods of Object.values(doc.paths)) {
      for (const operation of Object.values(methods) as {
        operationId: string
        security: unknown
      }[]) {
        ids.push(operation.operationId)
        expect(operation.security).toBeDefined()
      }
    }
    expect(new Set(ids).size).toBe(ids.length)
    for (const [, name] of json.matchAll(/"#\/components\/schemas\/([^"]+)"/g)) {
      expect(doc.components.schemas, name).toHaveProperty([name!])
    }
  })

  it('describes the recipe write body with the canonical recipe schema', () => {
    type Post = {
      requestBody: { content: Record<string, { schema: { $ref: string } }> }
      responses: Record<string, unknown>
    }
    const post = (doc.paths['/api/v1/recipes'] as { post: Post }).post
    const ref = post.requestBody.content['application/json']!.schema.$ref
    expect(ref).toBe('#/components/schemas/RecipeWriteBody')
    const schema = doc.components.schemas.RecipeWriteBody as { required: string[] }
    expect(schema.required).toContain('recipe')
    expect(JSON.stringify(schema)).toContain('ingredients')
    expect(Object.keys(post.responses)).toEqual(
      expect.arrayContaining(['200', '201', '401', '409', '422']),
    )
  })
})
