import { z } from 'zod'
import { RecipeDocumentInput } from '#shared/schemas/recipe'

let cached: unknown
/** JSON Schema of the recipe document accepted by POST/PUT /api/v1/recipes and MCP. */
export default defineApiHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'public, max-age=3600')
  cached ??= z.toJSONSchema(RecipeDocumentInput, { io: 'input', reused: 'ref' })
  return cached
})
