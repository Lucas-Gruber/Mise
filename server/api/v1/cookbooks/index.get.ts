import { listCookbooks } from '../../../domain/cookbooks/cookbook.service'

export default defineApiHandler(async (event) => ({ items: await listCookbooks(useActor(event)) }))
