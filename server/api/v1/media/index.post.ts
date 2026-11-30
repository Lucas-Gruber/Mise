import { MEDIA_MAX_BYTES, MediaKind } from '#shared/schemas/media'
import { validationError } from '../../../domain/errors'
import { uploadMedia } from '../../../domain/media/media.service'

/** multipart/form-data: file=<image>, kind=<MediaKind> → 201 MediaInfo */
export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const length = Number(getRequestHeader(event, 'content-length'))
  if (length > MEDIA_MAX_BYTES + 64 * 1024) {
    throw validationError([
      { path: ['file'], code: 'too_large', message: 'The image is larger than 15 MB' },
    ])
  }
  const parts = (await readMultipartFormData(event).catch(() => undefined)) ?? []
  const file = parts.find((p) => p.name === 'file' && p.filename !== undefined)
  const kind = parseValidated(
    parts.find((p) => p.name === 'kind')?.data.toString('utf8'),
    MediaKind,
  )
  if (!file) {
    throw validationError([
      { path: ['file'], code: 'required', message: 'An image file is required' },
    ])
  }
  const info = await uploadMedia(actor, { kind, data: file.data })
  setResponseStatus(event, 201)
  return info
})
