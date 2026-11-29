import { rateLimited } from '../domain/errors'

/**
 * Fixed-window rate limiter kept in process memory.
 * NOTE: with several replicas each instance counts separately; a Valkey-backed implementation
 * will replace this for multi-replica deployments (see docs/ROADMAP.md).
 */
const windows = new Map<string, { count: number; resetAt: number }>()

export function checkRateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now()
  const entry = windows.get(key)
  if (!entry || entry.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs })
    if (windows.size > 10_000) {
      for (const [k, v] of windows) if (v.resetAt <= now) windows.delete(k)
    }
    return
  }
  entry.count++
  if (entry.count > limit) throw rateLimited(Math.ceil((entry.resetAt - now) / 1000))
}

export function resetRateLimits() {
  windows.clear()
}
