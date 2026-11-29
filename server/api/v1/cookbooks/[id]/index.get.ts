import { getCookbook } from '../../../../domain/cookbooks/cookbook.service'

export default defineApiHandler(async (event) =>
  getCookbook(useActor(event), uuidParam(event, 'id')),
)
