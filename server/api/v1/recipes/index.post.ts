import { RecipeWriteBody } from '#shared/schemas/recipe-api'
import { createRecipe } from '../../../domain/recipes/recipe.service'

export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const { recipe, options } = await readValidated(event, RecipeWriteBody)
  const idempotencyKey = getRequestHeader(event, 'idempotency-key') ?? options?.idempotencyKey
  const channel = actor.via === 'session' ? 'web' : 'rest'
  const result = await createRecipe(actor, recipe, { ...options, idempotencyKey }, channel)
  setResponseStatus(event, result.skipped ? 200 : 201)
  return result
})
