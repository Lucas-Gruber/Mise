import { Redis } from 'ioredis'
import { useMiseConfig } from '../config'

let client: Redis | null | undefined

/**
 * Shared Valkey connection, or null when MISE_VALKEY_URL is not configured. Commands fail fast
 * while the server is unreachable (no offline queue) so callers can fall back immediately.
 */
export function useValkey(): Redis | null {
  if (client !== undefined) return client
  const url = useMiseConfig().valkeyUrl
  if (!url) return (client = null)
  client = new Redis(url, {
    lazyConnect: false,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 3000,
    commandTimeout: 1000,
    // Reconnect with backoff, capped at 5 s.
    retryStrategy: (times) => Math.min(times * 200, 5000),
  })
  let lastError = 0
  client.on('error', (error: Error) => {
    if (Date.now() - lastError > 60_000) {
      lastError = Date.now()
      console.warn('[mise:valkey]', error.message)
    }
  })
  return client
}

export async function closeValkey() {
  if (client) await client.quit().catch(() => client?.disconnect())
  client = undefined
}

/** For tests: forget the connection so the next call reads the configuration again. */
export function resetValkeyForTests() {
  client?.disconnect()
  client = undefined
}
