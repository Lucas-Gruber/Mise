import { createReadStream } from 'node:fs'
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { assertValidKey, type StorageDriver } from './driver'

/** Files below a configurable directory (Docker volume / Kubernetes PVC). */
export function createLocalStorage(root: string): StorageDriver {
  const base = resolve(root)
  const pathFor = (key: string) => {
    assertValidKey(key)
    const full = resolve(join(base, key))
    if (!full.startsWith(base + '/')) throw new Error('Path escapes storage root')
    return full
  }
  return {
    name: 'local',
    async put(key, body) {
      const file = pathFor(key)
      await mkdir(dirname(file), { recursive: true })
      // Atomic write: readers never see partially written files.
      const tmp = `${file}.${randomUUID()}.tmp`
      await writeFile(tmp, body)
      await rename(tmp, file)
    },
    async get(key) {
      const file = pathFor(key)
      try {
        const info = await stat(file)
        return { body: createReadStream(file), size: info.size, contentType: 'image/webp' }
      } catch {
        return null
      }
    },
    async delete(key) {
      await rm(pathFor(key), { force: true })
    },
  }
}
