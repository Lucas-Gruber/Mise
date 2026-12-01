import { deleteCategory } from '../../../domain/recipes/categories.service'

export default defineApiHandler(async (event) => {
  await deleteCategory(useActor(event), uuidParam(event, 'id'))
  setResponseStatus(event, 204)
  return null
})
