import { CategoryInput } from '#shared/schemas/recipe-api'
import { updateCategory } from '../../../domain/recipes/categories.service'

export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const patch = await readValidated(event, CategoryInput.partial())
  return updateCategory(actor, uuidParam(event, 'id'), patch)
})
