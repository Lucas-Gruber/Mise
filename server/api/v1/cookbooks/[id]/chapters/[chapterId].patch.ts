import { ChapterPatch } from '#shared/schemas/cookbook'
import { updateChapter } from '../../../../../domain/cookbooks/chapters.service'

/** Rename and/or move (`before` / `after` = sibling chapter id; `after: null` = first). */
export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const patch = await readValidated(event, ChapterPatch)
  return updateChapter(actor, uuidParam(event, 'id'), uuidParam(event, 'chapterId'), patch)
})
