import type { MediaInfo, MediaKind } from '#shared/schemas/media'
import { MEDIA_MAX_BYTES } from '#shared/schemas/media'
import {
  fitWithin,
  formatMegabytes,
  mustConvertBeforeUpload,
  shouldTryDownscale,
  validateMediaFile,
} from '~/utils/media'

export type MediaUploadStatus = 'idle' | 'preparing' | 'uploading' | 'done' | 'error'

/** Error raised by {@link uploadMediaFile}; `status` is 0 for network failures. */
export class MediaUploadError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message)
  }
}

/**
 * Optional client-side downscale of large photos before upload (saves mobile bandwidth). Applies
 * the EXIF orientation, caps the longest edge and re-encodes as JPEG. Any failure – unsupported
 * format such as HEIC in some browsers, missing APIs, a larger result – returns the original file.
 */
export async function prepareImageForUpload(file: File): Promise<File> {
  if (!import.meta.client || !shouldTryDownscale(file)) return file
  if (typeof createImageBitmap !== 'function') return file
  let bitmap: ImageBitmap | null = null
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const convert = mustConvertBeforeUpload(file)
    const target =
      fitWithin(bitmap.width, bitmap.height) ??
      (convert ? { width: bitmap.width, height: bitmap.height } : null)
    if (!target) return file
    const canvas = document.createElement('canvas')
    canvas.width = target.width
    canvas.height = target.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, target.width, target.height)
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.88),
    )
    if (!blob || blob.size === 0 || (!convert && blob.size >= file.size)) return file
    const name = `${file.name.replace(/\.[^.]+$/, '') || 'image'}.jpg`
    return new File([blob], name, { type: 'image/jpeg', lastModified: file.lastModified })
  } catch {
    return file
  } finally {
    bitmap?.close()
  }
}

function parseError(xhr: XMLHttpRequest): { message?: string; code?: string } {
  try {
    const body = JSON.parse(xhr.responseText) as {
      message?: string
      data?: { error?: { message?: string; code?: string } }
      error?: { message?: string; code?: string }
    }
    const error = body.data?.error ?? body.error
    return { message: error?.message ?? body.message, code: error?.code }
  } catch {
    return {}
  }
}

/**
 * Uploads one image via `POST /api/v1/media` with upload progress. Same-origin XHR sends the
 * session cookie and the Origin header the CSRF check expects.
 */
export function uploadMediaFile(
  file: Blob,
  kind: MediaKind,
  options: { filename?: string; onProgress?: (ratio: number) => void; signal?: AbortSignal } = {},
): Promise<MediaInfo> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const body = new FormData()
    body.append('kind', kind)
    body.append('file', file, options.filename ?? (file instanceof File ? file.name : 'image'))

    xhr.open('POST', '/api/v1/media')
    xhr.responseType = 'text'
    xhr.setRequestHeader('Accept', 'application/json')
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0)
        options.onProgress?.(event.loaded / event.total)
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as MediaInfo)
        } catch {
          reject(new MediaUploadError('Invalid response', xhr.status))
        }
        return
      }
      const { message, code } = parseError(xhr)
      reject(new MediaUploadError(message ?? xhr.statusText, xhr.status, code))
    }
    xhr.onerror = () => reject(new MediaUploadError('Network error', 0))
    xhr.ontimeout = () => reject(new MediaUploadError('Timeout', 0))
    xhr.onabort = () => reject(new DOMException('Aborted', 'AbortError'))
    options.signal?.addEventListener('abort', () => xhr.abort(), { once: true })
    xhr.send(body)
  })
}

/**
 * Upload state for one image slot: validation, optional downscale, progress, errors and retry.
 * Messages are localized and suitable for an aria-live region.
 */
export function useMediaUpload(kind: MaybeRefOrGetter<MediaKind>) {
  const { t, locale } = useI18n()
  const status = ref<MediaUploadStatus>('idle')
  const progress = ref(0)
  const error = ref<string | null>(null)
  /** Object URL of the file being uploaded, for an instant local preview. */
  const previewUrl = ref<string | null>(null)
  const canRetry = ref(false)
  let lastFile: File | null = null
  let controller: AbortController | null = null

  function setPreview(file: File | null) {
    if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = file && import.meta.client ? URL.createObjectURL(file) : null
  }

  function messageFor(e: unknown): string {
    if (e instanceof MediaUploadError) {
      if (e.status === 0) return t('media.errors.network')
      if (e.status === 413) {
        return t('media.errors.tooLarge', { max: formatMegabytes(MEDIA_MAX_BYTES, locale.value) })
      }
      if (e.status === 415 || e.code === 'UNSUPPORTED_MEDIA_TYPE') return t('media.errors.type')
      if (e.status === 401) return t('media.errors.session')
      // Server messages are English; show localized texts instead.
      if (e.status === 422 || e.status === 400) return t('media.errors.processing')
      if (e.status === 429) return t('media.errors.rateLimited')
      return t('media.errors.generic')
    }
    return t('media.errors.generic')
  }

  /** Validates and uploads `file`; resolves with the stored media or null on failure. */
  async function upload(file: File): Promise<MediaInfo | null> {
    controller?.abort()
    error.value = null
    canRetry.value = false
    progress.value = 0

    const problem = validateMediaFile(file)
    if (problem) {
      status.value = 'error'
      error.value =
        problem === 'size'
          ? t('media.errors.tooLarge', { max: formatMegabytes(MEDIA_MAX_BYTES, locale.value) })
          : problem === 'empty'
            ? t('media.errors.empty')
            : t('media.errors.type')
      return null
    }

    lastFile = file
    setPreview(file)
    status.value = 'preparing'
    const prepared = await prepareImageForUpload(file)
    status.value = 'uploading'
    const ctrl = new AbortController()
    controller = ctrl
    try {
      const info = await uploadMediaFile(prepared, toValue(kind), {
        onProgress: (ratio) => (progress.value = ratio),
        signal: ctrl.signal,
      })
      if (controller !== ctrl) return null
      progress.value = 1
      status.value = 'done'
      lastFile = null
      return info
    } catch (e) {
      if (controller !== ctrl || (e instanceof DOMException && e.name === 'AbortError')) return null
      status.value = 'error'
      error.value = messageFor(e)
      canRetry.value = true
      return null
    } finally {
      if (controller === ctrl) controller = null
    }
  }

  function retry(): Promise<MediaInfo | null> {
    return lastFile ? upload(lastFile) : Promise.resolve(null)
  }

  /** Cancels a running upload and clears errors and the local preview. */
  function reset() {
    controller?.abort()
    controller = null
    lastFile = null
    status.value = 'idle'
    progress.value = 0
    error.value = null
    canRetry.value = false
    setPreview(null)
  }

  onScopeDispose(reset)

  const busy = computed(() => status.value === 'preparing' || status.value === 'uploading')
  return { status, progress, error, previewUrl, canRetry, busy, upload, retry, reset }
}
