import { CategoryInput } from '#shared/schemas/recipe-api'
import { createCategory } from '../../../domain/recipes/categories.service'

export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const input = await readValidated(event, CategoryInput)
  setResponseStatus(event, 201)
  return createCategory(actor, input)
})
