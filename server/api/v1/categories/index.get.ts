import { listCategories } from '../../../domain/recipes/categories.service'

export default defineApiHandler(async (event) => ({ items: await listCategories(useActor(event)) }))
