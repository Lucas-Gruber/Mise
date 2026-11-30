import { useMiseConfig } from '../config'
import type { StorageDriver } from './driver'
import { createLocalStorage } from './local'
import { createS3Storage } from './s3'

let driver: StorageDriver | undefined

/** The configured storage backend (MISE_STORAGE=local|s3). */
export function useStorage(): StorageDriver {
  if (!driver) {
    const c = useMiseConfig()
    driver =
      c.storage === 's3'
        ? createS3Storage({
            endpoint: c.s3Endpoint,
            region: c.s3Region,
            bucket: c.s3Bucket!,
            prefix: c.s3Prefix,
            accessKeyId: c.s3AccessKeyId!,
            secretAccessKey: c.s3SecretAccessKey!,
            forcePathStyle: c.s3ForcePathStyle,
          })
        : createLocalStorage(c.mediaPath)
  }
  return driver
}

/** Tests only. */
export function setStorageForTests(d: StorageDriver | undefined) {
  driver = d
}

export { mediaKey } from './driver'
