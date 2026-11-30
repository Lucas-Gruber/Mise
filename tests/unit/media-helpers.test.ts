import { describe, expect, it } from 'vitest'
import { MEDIA_MAX_BYTES } from '../../shared/schemas/media'
import {
  fitWithin,
  formatMegabytes,
  mediaRenditionUrl,
  mediaSrcset,
  moveItem,
  promoteToCover,
  shouldTryDownscale,
  validateMediaFile,
  withCoverImage,
  withImageText,
  type EditorImage,
} from '../../app/utils/media'

const id = '0b6b5c1e-3f1a-4c55-9d2c-7f1e2a3b4c5d'

describe('validateMediaFile', () => {
  it('accepts supported image types within the size limit', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']) {
      expect(validateMediaFile({ type, size: 1024 })).toBeNull()
    }
  })

  it('accepts HEIC, unknown image subtypes and an empty type (server validates bytes)', () => {
    expect(validateMediaFile({ type: 'image/heic', size: 1024 })).toBeNull()
    expect(validateMediaFile({ type: 'image/x-foo', size: 1024 })).toBeNull()
    expect(validateMediaFile({ type: '', size: 1024 })).toBeNull()
  })

  it('rejects non-images and SVG', () => {
    expect(validateMediaFile({ type: 'application/pdf', size: 1024 })).toBe('type')
    expect(validateMediaFile({ type: 'text/html', size: 1024 })).toBe('type')
    expect(validateMediaFile({ type: 'image/svg+xml', size: 1024 })).toBe('type')
  })

  it('rejects files that are too large or empty', () => {
    expect(validateMediaFile({ type: 'image/jpeg', size: MEDIA_MAX_BYTES })).toBeNull()
    expect(validateMediaFile({ type: 'image/jpeg', size: MEDIA_MAX_BYTES + 1 })).toBe('size')
    expect(validateMediaFile({ type: 'image/jpeg', size: 0 })).toBe('empty')
    expect(validateMediaFile({ type: 'image/jpeg', size: 2000 }, 1000)).toBe('size')
  })

  it('formats the limit for messages', () => {
    expect(formatMegabytes(MEDIA_MAX_BYTES, 'de')).toBe('15')
    expect(formatMegabytes(1.5 * 1024 * 1024, 'de')).toBe('1,5')
    expect(formatMegabytes(1.5 * 1024 * 1024, 'en')).toBe('1.5')
  })
})

describe('downscale math', () => {
  it('keeps images within the limit untouched', () => {
    expect(fitWithin(2560, 1440)).toBeNull()
    expect(fitWithin(800, 600)).toBeNull()
  })

  it('scales the longest edge down and keeps the aspect ratio', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 2560, height: 1920 })
    expect(fitWithin(3024, 4032)).toEqual({ width: 1920, height: 2560 })
    expect(fitWithin(10000, 10, 1000)).toEqual({ width: 1000, height: 1 })
  })

  it('handles invalid dimensions', () => {
    expect(fitWithin(0, 100)).toBeNull()
    expect(fitWithin(Number.NaN, 100)).toBeNull()
  })

  it('only tries large photos without transparency or animation', () => {
    const big = 5 * 1024 * 1024
    expect(shouldTryDownscale({ type: 'image/jpeg', size: big })).toBe(true)
    expect(shouldTryDownscale({ type: 'image/heic', size: big })).toBe(true)
    expect(shouldTryDownscale({ type: 'image/jpeg', size: 200_000 })).toBe(false)
    expect(shouldTryDownscale({ type: 'image/png', size: big })).toBe(false)
    expect(shouldTryDownscale({ type: 'image/gif', size: big })).toBe(false)
    // HEIC is always converted (the server cannot decode it), even when small.
    expect(shouldTryDownscale({ type: 'image/heic', size: 200_000 })).toBe(true)
    expect(shouldTryDownscale({ type: '', size: 200_000, name: 'IMG_0001.HEIC' })).toBe(true)
    expect(shouldTryDownscale({ type: '', size: 200_000, name: 'photo.jpg' })).toBe(false)
  })
})

describe('srcset', () => {
  it('builds rendition URLs', () => {
    expect(mediaRenditionUrl(id, 'w640')).toBe(`/api/v1/media/${id}/w640`)
  })

  it('lists all renditions with their nominal widths', () => {
    expect(mediaSrcset(id)).toBe(
      [
        `/api/v1/media/${id}/w320 320w`,
        `/api/v1/media/${id}/w640 640w`,
        `/api/v1/media/${id}/w1280 1280w`,
        `/api/v1/media/${id}/full 2048w`,
      ].join(', '),
    )
  })

  it('clamps descriptors to a known original width and drops duplicates', () => {
    expect(mediaSrcset(id, 900)).toBe(
      [
        `/api/v1/media/${id}/w320 320w`,
        `/api/v1/media/${id}/w640 640w`,
        `/api/v1/media/${id}/w1280 900w`,
      ].join(', '),
    )
  })
})

describe('editor image lists', () => {
  const gallery: EditorImage = { mediaId: 'g1', role: 'gallery', caption: 'Teig' }

  it('adds a cover in front or replaces the existing one, keeping its texts', () => {
    expect(withCoverImage([gallery], 'c1')).toEqual([{ mediaId: 'c1', role: 'cover' }, gallery])
    const withUrl: EditorImage = {
      url: 'https://x.test/a.jpg',
      role: 'cover',
      alt: 'Kuchen',
      extra: 1,
    }
    expect(withCoverImage([withUrl, gallery], 'c2')).toEqual([
      { role: 'cover', alt: 'Kuchen', extra: 1, mediaId: 'c2' },
      gallery,
    ])
  })

  it('promotes a gallery image to cover and demotes the old cover', () => {
    const cover: EditorImage = { mediaId: 'c1', role: 'cover', alt: 'A' }
    expect(promoteToCover([cover, gallery], 1)).toEqual([
      { ...gallery, role: 'cover' },
      { ...cover, role: 'gallery' },
    ])
    expect(promoteToCover([cover], 0)).toEqual([cover])
  })

  it('sets and clears optional text fields without dropping others', () => {
    expect(withImageText(gallery, 'alt', 'Rührteig')).toEqual({ ...gallery, alt: 'Rührteig' })
    expect(withImageText(gallery, 'caption', '  ')).toEqual({ mediaId: 'g1', role: 'gallery' })
  })

  it('moves items', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(['a', 'b'], 0, 5)).toEqual(['a', 'b'])
  })
})
