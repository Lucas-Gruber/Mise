import { listMembers } from '../../../../../domain/cookbooks/cookbook.service'

export default defineApiHandler(async (event) => ({
  items: await listMembers(useActor(event), uuidParam(event, 'id')),
}))
