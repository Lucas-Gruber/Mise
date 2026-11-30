import { Readable } from 'node:stream'
import { AwsClient } from 'aws4fetch'
import { assertValidKey, type StorageDriver } from './driver'

export interface S3Options {
  endpoint?: string
  region: string
  bucket: string
  prefix: string
  accessKeyId: string
  secretAccessKey: string
  forcePathStyle: boolean
}

/** Any S3-compatible object storage (AWS S3, MinIO, Garage, Ceph RGW …). */
export function createS3Storage(o: S3Options): StorageDriver {
  const client = new AwsClient({
    accessKeyId: o.accessKeyId,
    secretAccessKey: o.secretAccessKey,
    region: o.region,
    service: 's3',
  })
  const endpoint = new URL(o.endpoint ?? `https://s3.${o.region}.amazonaws.com`)
  const prefix = o.prefix.replace(/^\/+|\/+$/g, '')

  const urlFor = (key: string) => {
    assertValidKey(key)
    const objectKey = (prefix ? `${prefix}/${key}` : key)
      .split('/')
      .map(encodeURIComponent)
      .join('/')
    const url = new URL(endpoint)
    if (o.forcePathStyle) {
      url.pathname = `${url.pathname.replace(/\/$/, '')}/${o.bucket}/${objectKey}`
    } else {
      url.hostname = `${o.bucket}.${url.hostname}`
      url.pathname = `${url.pathname.replace(/\/$/, '')}/${objectKey}`
    }
    return url.toString()
  }

  async function check(res: Response, action: string) {
    if (!res.ok) {
      const text = (await res.text().catch(() => '')).slice(0, 300)
      throw new Error(`S3 ${action} failed: HTTP ${res.status} ${text}`)
    }
  }

  return {
    name: 's3',
    async put(key, body, contentType) {
      const res = await client.fetch(urlFor(key), {
        method: 'PUT',
        body: new Uint8Array(body),
        headers: { 'content-type': contentType, 'content-length': String(body.length) },
      })
      await check(res, 'PUT')
    },
    async get(key) {
      const res = await client.fetch(urlFor(key), { method: 'GET' })
      if (res.status === 404) return null
      await check(res, 'GET')
      return {
        body: Readable.fromWeb(res.body as never),
        size: Number(res.headers.get('content-length')) || undefined,
        contentType: res.headers.get('content-type') ?? 'image/webp',
      }
    },
    async delete(key) {
      const res = await client.fetch(urlFor(key), { method: 'DELETE' })
      if (res.status !== 404) await check(res, 'DELETE')
    },
    async presignGet(key, ttlSeconds) {
      const url = new URL(urlFor(key))
      url.searchParams.set('X-Amz-Expires', String(ttlSeconds))
      const signed = await client.sign(url.toString(), { method: 'GET', aws: { signQuery: true } })
      return signed.url
    },
  }
}
