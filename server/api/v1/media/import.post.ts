import { MediaImportInput } from '#shared/schemas/media'
import { importMediaFromUrl } from '../../../domain/media/media.service'

/** JSON { url, kind } – the server downloads the image (SSRF-protected) → 201 MediaInfo */
export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const input = await readValidated(event, MediaImportInput)
  const info = await importMediaFromUrl(actor, input)
  setResponseStatus(event, 201)
  return info
})
