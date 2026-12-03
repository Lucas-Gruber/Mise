import { randomUUID } from 'node:crypto'
import { text } from 'node:stream/consumers'
import { AwsClient } from 'aws4fetch'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDb } from '../../server/db/client'
import {
  collectUnreferencedMedia,
  getMediaRendition,
  uploadMedia,
} from '../../server/domain/media/media.service'
import { mediaKey, setStorageForTests, useStorage } from '../../server/storage'
import { createS3Storage } from '../../server/storage/s3'
import { resetRateLimits } from '../../server/utils/rate-limit'
import { setupTestDatabase } from './helpers/app'
import { createActor } from './helpers/users'

/**
 * Runs the S3 driver against a real S3-compatible server that verifies SigV4 signatures
 * (CI: Versity S3 Gateway). Needs TEST_S3_ENDPOINT, TEST_S3_ACCESS_KEY_ID and
 * TEST_S3_SECRET_ACCESS_KEY; the test creates and removes its own bucket.
 */
const endpoint = process.env.TEST_S3_ENDPOINT
const accessKeyId = process.env.TEST_S3_ACCESS_KEY_ID ?? ''
const secretAccessKey = process.env.TEST_S3_SECRET_ACCESS_KEY ?? ''
const region = process.env.TEST_S3_REGION ?? 'us-east-1'

describe.skipIf(!endpoint)('S3 storage against a real server', () => {
  const bucket = `mise-test-${randomUUID().slice(0, 8)}`
  const admin = new AwsClient({ accessKeyId, secretAccessKey, region, service: 's3' })
  const bucketUrl = () => `${endpoint!.replace(/\/$/, '')}/${bucket}`
  const options = {
    endpoint,
    region,
    bucket,
    prefix: 'mise/',
    accessKeyId,
    secretAccessKey,
    forcePathStyle: true,
  }
  const key = () => mediaKey(randomUUID(), 'w320')

  async function listKeys(): Promise<string[]> {
    const res = await admin.fetch(`${bucketUrl()}?list-type=2`)
    expect(res.status).toBe(200)
    return [...(await res.text()).matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1]!)
  }

  beforeAll(async () => {
    const res = await admin.fetch(bucketUrl(), { method: 'PUT' })
    expect(res.status, await res.text()).toBe(200)
    await setupTestDatabase({
      MISE_STORAGE: 's3',
      MISE_S3_ENDPOINT: endpoint!,
      MISE_S3_REGION: region,
      MISE_S3_BUCKET: bucket,
      MISE_S3_PREFIX: 'mise',
      MISE_S3_ACCESS_KEY_ID: accessKeyId,
      MISE_S3_SECRET_ACCESS_KEY: secretAccessKey,
      MISE_S3_FORCE_PATH_STYLE: 'true',
    })
    setStorageForTests(undefined)
    resetRateLimits()
  })

  afterAll(async () => {
    for (const k of await listKeys().catch(() => [])) {
      await admin.fetch(`${bucketUrl()}/${k}`, { method: 'DELETE' })
    }
    await admin.fetch(bucketUrl(), { method: 'DELETE' })
    for (const name of Object.keys(process.env)) {
      if (name.startsWith('MISE_S3_') || name === 'MISE_STORAGE') {
        Reflect.deleteProperty(process.env, name)
      }
    }
    setStorageForTests(undefined)
    await closeDb()
  })

  it('stores, reads and deletes objects below the prefix', async () => {
    const s3 = createS3Storage(options)
    const k = key()
    const body = Buffer.from('RIFF-not-really-webp-but-bytes-are-bytes')
    await s3.put(k, body, 'image/webp')
    expect(await listKeys()).toContain(`mise/${k}`)

    const object = await s3.get(k)
    expect(object).not.toBeNull()
    expect(object!.contentType).toBe('image/webp')
    expect(object!.size).toBe(body.length)
    expect(await text(object!.body)).toBe(body.toString())

    await s3.delete(k)
    expect(await s3.get(k)).toBeNull()
    // Deleting a missing object is not an error.
    await s3.delete(k)
  })

  it('creates presigned URLs that work without credentials and expire', async () => {
    const s3 = createS3Storage(options)
    const k = key()
    await s3.put(k, Buffer.from('presigned'), 'image/webp')
    const url = await s3.presignGet!(k, 60)
    const res = await fetch(url)
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('presigned')

    // Tampering with the signed URL is rejected by the server.
    const tampered = new URL(url)
    tampered.searchParams.set('X-Amz-Expires', '3600')
    expect((await fetch(tampered)).status).toBe(403)
    // Unsigned access is rejected too (the bucket is private).
    expect((await fetch(url.split('?')[0]!)).status).toBe(403)
  })

  it('fails loudly with wrong credentials', async () => {
    const s3 = createS3Storage({ ...options, secretAccessKey: `${secretAccessKey}x` })
    await expect(s3.put(key(), Buffer.from('x'), 'image/webp')).rejects.toThrow(/HTTP 403/)
  })

  it('serves uploaded media through the configured S3 storage', async () => {
    expect(useStorage().name).toBe('s3')
    const owner = await createActor('Sina')
    const data = await sharp({
      create: { width: 800, height: 500, channels: 3, background: '#7a9e7e' },
    })
      .jpeg()
      .toBuffer()
    const info = await uploadMedia(owner, { kind: 'recipe_image', data })
    const keys = await listKeys()
    for (const r of ['w320', 'w640', 'full']) {
      expect(keys).toContain(`mise/${mediaKey(info.id, r)}`)
    }

    const download = await getMediaRendition(owner, info.id, 'w640')
    expect(download.type).toBe('stream')
    if (download.type !== 'stream') return
    const webp = Buffer.from(await download.object.body.toArray().then((c) => Buffer.concat(c)))
    expect((await sharp(webp).metadata()).format).toBe('webp')

    // Unreferenced uploads are removed from the bucket by the clean-up job.
    expect(await collectUnreferencedMedia(0)).toBeGreaterThanOrEqual(1)
    expect((await listKeys()).filter((k) => k.includes(info.id))).toEqual([])
  })
})
