import pkg from '../../../package.json'
import { buildOpenApiDocument } from '../../openapi/document'

const cache = new Map<string, unknown>()

/** Public OpenAPI 3.1 description of the REST API (contains no instance data). */
export default defineApiHandler(async (event) => {
  const serverUrl = publicBaseUrl(event)
  let doc = cache.get(serverUrl)
  if (!doc) {
    doc = buildOpenApiDocument({ serverUrl, version: pkg.version })
    if (cache.size < 10) cache.set(serverUrl, doc)
  }
  setResponseHeader(event, 'Cache-Control', 'public, max-age=300')
  setResponseHeader(event, 'Access-Control-Allow-Origin', '*')
  return doc
})
