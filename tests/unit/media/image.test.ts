import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { processImage } from '../../../server/domain/media/image'

async function jpegWithExif(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: '#c05621' } })
    .jpeg()
    .withMetadata({
      orientation: 6,
      exif: { IFD0: { Copyright: 'secret', Make: 'Camera' }, IFD3: { GPSLatitudeRef: 'N' } },
    })
    .toBuffer()
}

describe('processImage', () => {
  it('auto-rotates, strips metadata and creates WebP renditions', async () => {
    const input = await jpegWithExif(3000, 1000)
    const out = await processImage(input)
    // EXIF orientation 6 = rotated 90° → portrait after auto-rotation, capped at 2048.
    expect(out).toMatchObject({ width: 683, height: 2048 })
    expect(out.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(out.renditions.map((r) => [r.name, r.width])).toEqual([
      ['full', 683],
      ['w1280', 683],
      ['w640', 640],
      ['w320', 320],
    ])
    for (const r of out.renditions) {
      const meta = await sharp(r.data).metadata()
      expect(meta.format).toBe('webp')
      expect(meta.exif).toBeUndefined()
      expect(meta.icc).toBeUndefined()
      expect(meta.xmp).toBeUndefined()
    }
  })

  it('never upscales small images', async () => {
    const png = await sharp({
      create: { width: 200, height: 100, channels: 4, background: '#00000000' },
    })
      .png()
      .toBuffer()
    const out = await processImage(png)
    expect(out.renditions.every((r) => r.width === 200 && r.height === 100)).toBe(true)
  })

  it('rejects non-images and unsupported formats', async () => {
    await expect(
      processImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
    })
    await expect(processImage(Buffer.from('not an image'))).rejects.toMatchObject({
      code: 'VALIDATION',
    })
  })

  it('rejects decompression bombs', async () => {
    // 10000 × 10000 px = 100 MP, but tiny as PNG.
    const bomb = await sharp({
      create: { width: 10000, height: 10000, channels: 3, background: '#000' },
      limitInputPixels: false,
    })
      .png({ compressionLevel: 9 })
      .toBuffer()
    await expect(processImage(bomb)).rejects.toMatchObject({ code: 'VALIDATION' })
  })
})
