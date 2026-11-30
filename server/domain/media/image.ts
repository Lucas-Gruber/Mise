import { createHash } from 'node:crypto'
import sharp, { type Metadata } from 'sharp'
import type { MediaRendition } from '#shared/schemas/media'
import { validationError } from '../errors'

const WIDTHS: Record<MediaRendition, number> = { w320: 320, w640: 640, w1280: 1280, full: 2048 }
const ACCEPTED_FORMATS = new Set(['jpeg', 'png', 'webp', 'gif', 'avif', 'heif'])
/** Protects against decompression bombs (≈ 50 megapixels). */
const MAX_INPUT_PIXELS = 50_000_000

export interface ProcessedImage {
  width: number
  height: number
  sha256: string
  renditions: { name: MediaRendition; data: Buffer; width: number; height: number }[]
}

const invalid = (message: string) =>
  validationError([{ path: ['file'], code: 'invalid_image', message }], message)

/**
 * Decodes an untrusted image and re-encodes it as WebP renditions. Auto-rotates according to
 * EXIF orientation; sharp drops all metadata (EXIF, GPS, XMP, ICC) unless asked to keep it.
 * Animated images are flattened to their first frame.
 */
export async function processImage(input: Buffer): Promise<ProcessedImage> {
  const sha256 = createHash('sha256').update(input).digest('hex')
  let meta: Metadata
  try {
    meta = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).metadata()
  } catch {
    throw invalid('The file is not a supported image')
  }
  if (!meta.format || !ACCEPTED_FORMATS.has(meta.format)) {
    throw invalid('Unsupported image format (JPEG, PNG, WebP, GIF, AVIF or HEIC expected)')
  }
  if (!meta.width || !meta.height) throw invalid('The image has no dimensions')
  if (meta.width * meta.height > MAX_INPUT_PIXELS) throw invalid('The image is too large')

  try {
    const base = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' }).rotate()
    const full = await base
      .clone()
      .resize({ width: WIDTHS.full, height: WIDTHS.full, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true })
    const renditions: ProcessedImage['renditions'] = [
      { name: 'full', data: full.data, width: full.info.width, height: full.info.height },
    ]
    for (const name of ['w1280', 'w640', 'w320'] as const) {
      const out = await base
        .clone()
        .resize({
          width: WIDTHS[name],
          // Very tall images are bounded like the full rendition.
          height: WIDTHS.full,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: name === 'w320' ? 75 : 80 })
        .toBuffer({ resolveWithObject: true })
      renditions.push({ name, data: out.data, width: out.info.width, height: out.info.height })
    }
    return { width: full.info.width, height: full.info.height, sha256, renditions }
  } catch {
    throw invalid('The image could not be processed')
  }
}
