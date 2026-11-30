import type { Readable } from 'node:stream'

/** Storage backends are interchangeable; application code only sees this interface. */
export interface StoredObject {
  body: Readable
  size?: number
  contentType: string
}

export interface StorageDriver {
  readonly name: 'local' | 's3'
  put(key: string, body: Buffer, contentType: string): Promise<void>
  get(key: string): Promise<StoredObject | null>
  delete(key: string): Promise<void>
  /** Short-lived URL for direct download (S3 only). */
  presignGet?(key: string, ttlSeconds: number): Promise<string>
}

/** Keys are generated internally only; anything else is rejected (no path traversal). */
const KEY_RE = /^media\/[0-9a-f-]{36}\/(w320|w640|w1280|full)\.webp$/

export function assertValidKey(key: string) {
  if (!KEY_RE.test(key)) throw new Error(`Invalid storage key: ${key}`)
}

export const mediaKey = (mediaId: string, rendition: string) => `media/${mediaId}/${rendition}.webp`
