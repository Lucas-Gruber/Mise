import { ChapterInput } from '#shared/schemas/cookbook'
import { createChapter } from '../../../../../domain/cookbooks/chapters.service'

export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const input = await readValidated(event, ChapterInput)
  setResponseStatus(event, 201)
  return createChapter(actor, uuidParam(event, 'id'), input)
})
