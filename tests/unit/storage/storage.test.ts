import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { text } from 'node:stream/consumers'
import { afterEach, describe, expect, it } from 'vitest'
import { loadConfig } from '../../../server/config'
import { assertValidKey, mediaKey } from '../../../server/storage/driver'
import { createLocalStorage } from '../../../server/storage/local'
import { createS3Storage } from '../../../server/storage/s3'

const ID = '0190a3c4-1111-7aaa-8bbb-123456789abc'
const base = { DATABASE_URL: 'postgres://x@localhost/x' }

describe('storage keys', () => {
  it('accepts only generated keys', () => {
    expect(() => assertValidKey(mediaKey(ID, 'w640'))).not.toThrow()
    for (const bad of ['../etc/passwd', `media/${ID}/../../x.webp`, `media/${ID}/w999.webp`, ''])
      expect(() => assertValidKey(bad)).toThrow()
  })
})

describe('local storage', () => {
  let dir: string
  afterEach(() => rm(dir, { recursive: true, force: true }))

  it('writes atomically, reads and deletes', async () => {
    dir = await mkdtemp(join(tmpdir(), 'mise-media-'))
    const s = createLocalStorage(dir)
    const key = mediaKey(ID, 'full')
    await s.put(key, Buffer.from('hello'), 'image/webp')
    expect(await readdir(join(dir, 'media', ID))).toEqual(['full.webp'])
    const obj = await s.get(key)
    expect(obj?.size).toBe(5)
    expect(await text(obj!.body)).toBe('hello')
    await s.delete(key)
    expect(await s.get(key)).toBeNull()
    await expect(s.delete(key)).resolves.toBeUndefined()
  })
})

describe('s3 storage', () => {
  const opts = {
    region: 'eu-central-1',
    bucket: 'mise',
    prefix: '/prod/',
    accessKeyId: 'AKIDEXAMPLE',
    secretAccessKey: 'secret',
  }
  it('builds virtual-hosted and path-style presigned URLs', async () => {
    const vh = await createS3Storage({ ...opts, forcePathStyle: false }).presignGet!(
      mediaKey(ID, 'w320'),
      300,
    )
    expect(vh).toMatch(
      new RegExp(
        `^https://mise\\.s3\\.eu-central-1\\.amazonaws\\.com/prod/media/${ID}/w320\\.webp\\?`,
      ),
    )
    expect(vh).toContain('X-Amz-Signature=')
    expect(vh).toContain('X-Amz-Expires=300')
    const ps = await createS3Storage({
      ...opts,
      endpoint: 'http://minio:9000',
      forcePathStyle: true,
    }).presignGet!(mediaKey(ID, 'w320'), 60)
    expect(ps.startsWith(`http://minio:9000/mise/prod/media/${ID}/w320.webp?`)).toBe(true)
  })
})

describe('storage config', () => {
  it('defaults to local storage', () => {
    const c = loadConfig(base)
    expect(c.storage).toBe('local')
    expect(c.mediaPath).toBe('.data/media')
  })
  it('requires bucket and credentials for s3', () => {
    expect(() => loadConfig({ ...base, MISE_STORAGE: 's3' })).toThrow(/MISE_S3_BUCKET/)
    const c = loadConfig({
      ...base,
      MISE_STORAGE: 's3',
      MISE_S3_BUCKET: 'b',
      MISE_S3_ACCESS_KEY_ID: 'k',
      MISE_S3_SECRET_ACCESS_KEY: 's',
      MISE_S3_FORCE_PATH_STYLE: 'true',
    })
    expect(c.s3ForcePathStyle).toBe(true)
  })
})
