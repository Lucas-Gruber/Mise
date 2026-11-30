import { z } from 'zod'
import { MEDIA_RENDITIONS } from '#shared/schemas/media'
import { getMediaRendition } from '../../../../domain/media/media.service'

const Rendition = z.enum(MEDIA_RENDITIONS)

/** Permission-checked image bytes. Private caching only: access depends on the viewer. */
export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const id = uuidParam(event, 'id')
  const rendition = parseValidated(getRouterParam(event, 'rendition'), Rendition)
  const result = await getMediaRendition(actor, id, rendition)
  setResponseHeader(event, 'Cache-Control', 'private, max-age=86400')
  setResponseHeader(event, 'X-Content-Type-Options', 'nosniff')
  if (result.type === 'redirect') return sendRedirect(event, result.url, 302)
  if (getRequestHeader(event, 'if-none-match') === result.etag) {
    result.object.body.destroy()
    setResponseStatus(event, 304)
    return null
  }
  setResponseHeader(event, 'Content-Type', 'image/webp')
  setResponseHeader(event, 'ETag', result.etag)
  setResponseHeader(event, 'Content-Disposition', 'inline')
  if (result.object.size) setResponseHeader(event, 'Content-Length', result.object.size)
  return sendStream(event, result.object.body)
})
