import { createHash } from 'node:crypto'
import { useMiseConfig } from '../config'
import { rateLimited } from '../domain/errors'
import { useValkey } from './valkey'

/**
 * Fixed-window rate limiter. With Valkey configured (MISE_VALKEY_URL) the counters are shared by
 * all replicas; otherwise – and as a fallback while Valkey is unreachable – they live in process
 * memory and count per instance.
 */
const windows = new Map<string, { count: number; resetAt: number }>()

function countInMemory(key: string, windowMs: number) {
  const now = Date.now()
  const entry = windows.get(key)
  if (!entry || entry.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs })
    if (windows.size > 10_000) {
      for (const [k, v] of windows) if (v.resetAt <= now) windows.delete(k)
    }
    return { count: 1, resetInMs: windowMs }
  }
  entry.count++
  return { count: entry.count, resetInMs: entry.resetAt - now }
}

// Atomic: increment, start the window on the first hit, return count and remaining time.
const SCRIPT = `
local c = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if c == 1 or ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {c, ttl}`

let lastFallbackLog = 0

export async function checkRateLimit(key: string, limit: number, windowMs: number) {
  let result: { count: number; resetInMs: number } | undefined
  const valkey = useValkey()
  if (valkey) {
    // Keys contain e-mail addresses or IPs: store only a hash.
    const hashed = createHash('sha256').update(key).digest('base64url').slice(0, 32)
    try {
      const [count, ttl] = (await valkey.eval(
        SCRIPT,
        1,
        `${useMiseConfig().valkeyPrefix}rl:${hashed}`,
        String(windowMs),
      )) as [number, number]
      result = { count, resetInMs: ttl }
    } catch (error) {
      if (Date.now() - lastFallbackLog > 60_000) {
        lastFallbackLog = Date.now()
        console.warn(
          '[mise:rate-limit] Valkey unavailable, counting per instance:',
          (error as Error).message,
        )
      }
    }
  }
  result ??= countInMemory(key, windowMs)
  if (result.count > limit * useMiseConfig().rateLimitMultiplier)
    throw rateLimited(Math.max(1, Math.ceil(result.resetInMs / 1000)))
}

export function resetRateLimits() {
  windows.clear()
}
