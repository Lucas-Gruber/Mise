import { deleteChapter } from '../../../../../domain/cookbooks/chapters.service'

/** The chapter's recipes stay in the cookbook without a chapter. */
export default defineApiHandler(async (event) => {
  await deleteChapter(useActor(event), uuidParam(event, 'id'), uuidParam(event, 'chapterId'))
  setResponseStatus(event, 204)
  return null
})
