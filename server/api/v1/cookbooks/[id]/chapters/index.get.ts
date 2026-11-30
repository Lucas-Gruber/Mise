import { listChapters } from '../../../../../domain/cookbooks/chapters.service'

export default defineApiHandler(async (event) => ({
  items: await listChapters(useActor(event), uuidParam(event, 'id')),
}))
