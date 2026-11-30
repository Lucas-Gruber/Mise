import { z } from 'zod'

/**
 * Media API contract (shared by server and app).
 *
 *   POST /api/v1/media            multipart/form-data: file=<image>, kind=<MediaKind>
 *                                 → 201 MediaInfo
 *   POST /api/v1/media/import     JSON { url, kind } (server fetches the image, SSRF-protected)
 *                                 → 201 MediaInfo
 *   GET  /api/v1/media/:id/:rendition   image bytes (permission-checked, Cache-Control private)
 *
 * Images are re-encoded (WebP), auto-rotated, stripped of all metadata (EXIF/GPS) and stored
 * in several widths. Use the returned `id` as `mediaId` in recipe documents (`images[]`,
 * `steps[].images[]`) or as `coverMediaId` of a cookbook.
 */
export const MEDIA_KINDS = ['recipe_image', 'step_image', 'cookbook_cover', 'avatar'] as const
export const MediaKind = z.enum(MEDIA_KINDS)
export type MediaKind = z.infer<typeof MediaKind>

/** Rendition names by maximum width; `full` is capped at 2048 px. */
export const MEDIA_RENDITIONS = ['w320', 'w640', 'w1280', 'full'] as const
export type MediaRendition = (typeof MEDIA_RENDITIONS)[number]

export const MEDIA_MAX_BYTES = 15 * 1024 * 1024
export const MEDIA_ACCEPTED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
] as const

export const MediaImportInput = z.object({
  url: z.url({ protocol: /^https?$/ }).max(2048),
  kind: MediaKind,
})

export interface MediaInfo {
  id: string
  kind: MediaKind
  width: number
  height: number
  mimeType: string
  /** Relative URLs per rendition, e.g. { w640: '/api/v1/media/<id>/w640', … }. */
  urls: Record<MediaRendition, string>
}
