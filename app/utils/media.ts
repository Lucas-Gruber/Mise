import {
  MEDIA_ACCEPTED_TYPES,
  MEDIA_MAX_BYTES,
  MEDIA_RENDITIONS,
  type MediaRendition,
} from '#shared/schemas/media'

/**
 * Pure helpers for client-side image handling (validation, downscale math, srcset). Kept free of
 * DOM and Nuxt APIs so they can be unit-tested directly.
 */

/** An image reference as stored in recipe documents. */
export interface MediaImageRef {
  mediaId: string
  alt?: string | null
  caption?: string | null
}

/** Longest edge for the optional client-side downscale before upload. */
export const MEDIA_DOWNSCALE_MAX_EDGE = 2560
/** Files smaller than this are uploaded unchanged (the server re-encodes anyway). */
export const MEDIA_DOWNSCALE_MIN_BYTES = 1.5 * 1024 * 1024

/** Nominal width of each rendition; `full` is capped at 2048 px by the server. */
export const MEDIA_RENDITION_WIDTHS: Record<MediaRendition, number> = {
  w320: 320,
  w640: 640,
  w1280: 1280,
  full: 2048,
}

export type MediaFileProblem = 'type' | 'size' | 'empty'

/** Types iOS/Android may hand over that the browser or server converts (HEIC → JPEG). */
const CONVERTIBLE_TYPES = ['image/heic', 'image/heif']

/**
 * Checks a picked file before upload. Returns the problem or null. An empty or generic
 * `image/*` type is accepted (some platforms report none); the server validates the bytes.
 */
export function validateMediaFile(
  file: { type: string; size: number },
  maxBytes: number = MEDIA_MAX_BYTES,
): MediaFileProblem | null {
  if (file.size <= 0) return 'empty'
  const type = file.type.toLowerCase()
  const known =
    (MEDIA_ACCEPTED_TYPES as readonly string[]).includes(type) || CONVERTIBLE_TYPES.includes(type)
  if (type && !known && !type.startsWith('image/')) return 'type'
  if (type === 'image/svg+xml') return 'type'
  if (file.size > maxBytes) return 'size'
  return null
}

/** Human-readable size in MB for messages, e.g. 15728640 → "15". */
export function formatMegabytes(bytes: number, locale = 'de'): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(bytes / 1024 / 1024)
}

/**
 * Target size for a downscale so that the longest edge is at most `maxEdge`, keeping the aspect
 * ratio. Returns null when no downscale is needed (or the input is invalid).
 */
export function fitWithin(
  width: number,
  height: number,
  maxEdge: number = MEDIA_DOWNSCALE_MAX_EDGE,
): { width: number; height: number } | null {
  if (!(width > 0) || !(height > 0) || !(maxEdge > 0)) return null
  const longest = Math.max(width, height)
  if (longest <= maxEdge) return null
  const scale = maxEdge / longest
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

/**
 * HEIC/HEIF photos must always be converted on the device: the server's image library decodes
 * AVIF but not HEIC (HEVC). Browsers that can display HEIC (Safari) can re-encode it.
 */
export function mustConvertBeforeUpload(file: { type: string; name?: string }): boolean {
  const type = file.type.toLowerCase()
  return CONVERTIBLE_TYPES.includes(type) || (!type && /\.hei[cf]$/i.test(file.name ?? ''))
}

/** Whether a picked file is worth decoding for a client-side downscale. */
export function shouldTryDownscale(file: { type: string; size: number; name?: string }): boolean {
  if (mustConvertBeforeUpload(file)) return true
  // Never touch animations or images that may carry transparency.
  const type = file.type.toLowerCase()
  if (!['image/jpeg', 'image/webp'].includes(type)) return false
  return file.size >= MEDIA_DOWNSCALE_MIN_BYTES
}

/** URL of one rendition of a media object. */
export function mediaRenditionUrl(mediaId: string, rendition: MediaRendition): string {
  return `/api/v1/media/${encodeURIComponent(mediaId)}/${rendition}`
}

/**
 * `srcset` for a media object. With a known original width, descriptors are clamped to it and
 * duplicates dropped, so the browser never fetches a rendition that is not actually larger.
 */
export function mediaSrcset(mediaId: string, originalWidth?: number | null): string {
  const seen = new Set<number>()
  const parts: string[] = []
  for (const rendition of MEDIA_RENDITIONS) {
    let width = MEDIA_RENDITION_WIDTHS[rendition]
    if (originalWidth && originalWidth > 0) width = Math.min(width, Math.round(originalWidth))
    if (seen.has(width)) continue
    seen.add(width)
    parts.push(`${mediaRenditionUrl(mediaId, rendition)} ${width}w`)
  }
  return parts.join(', ')
}

/** Moves an item within a list, returning a new array (no-op for out-of-range targets). */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const out = [...list]
  if (from < 0 || from >= out.length || to < 0 || to >= out.length || from === to) return out
  const [item] = out.splice(from, 1)
  out.splice(to, 0, item as T)
  return out
}

/** A recipe or step image as held by the editor; unknown fields are preserved. */
export type EditorImage = Record<string, unknown> & {
  mediaId?: string
  url?: string
  role?: 'cover' | 'gallery'
  alt?: string
  caption?: string
}

export const isCoverImage = (image: EditorImage) => image.role === 'cover'

/** Sets or replaces the cover image (keeps its alt text and caption). */
export function withCoverImage(images: readonly EditorImage[], mediaId: string): EditorImage[] {
  const index = images.findIndex(isCoverImage)
  if (index === -1) return [{ mediaId, role: 'cover' }, ...images]
  const { url: _url, ...rest } = images[index]!
  const out = [...images]
  out[index] = { ...rest, mediaId, role: 'cover' }
  return out
}

/** Makes the image at `index` the cover; a previous cover becomes a gallery image. */
export function promoteToCover(images: readonly EditorImage[], index: number): EditorImage[] {
  if (!images[index] || isCoverImage(images[index])) return [...images]
  const others = images
    .map((image, i) =>
      i !== index && isCoverImage(image) ? { ...image, role: 'gallery' as const } : image,
    )
    .filter((_, i) => i !== index)
  return [{ ...images[index], role: 'cover' }, ...others]
}

/** Sets an optional text field, removing it when blank so documents stay minimal. */
export function withImageText<T extends EditorImage>(
  image: T,
  field: 'alt' | 'caption',
  value: string,
): T {
  const out: EditorImage = Object.fromEntries(Object.entries(image).filter(([k]) => k !== field))
  if (value.trim()) out[field] = value
  return out as T
}
