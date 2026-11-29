import type { DbOrTx } from '../../db/client'
import { useDb } from '../../db/client'
import { auditEvents } from '../../db/schema'

export interface AuditEvent {
  action: string
  result: 'success' | 'denied' | 'error'
  actorType?: 'user' | 'api_token' | 'oauth_client' | 'system'
  actorUserId?: string | null
  credentialId?: string | null
  oauthClientId?: string | null
  targetType?: string
  targetId?: string
  cookbookId?: string
  requestId?: string
  ipPrefix?: string | null
  userAgent?: string | null
  /** Whitelisted, non-sensitive details only. Never passwords, tokens or request bodies. */
  metadata?: Record<string, string | number | boolean | null>
}

/** Records an audit event. Failures are logged but never break the calling operation. */
export async function recordAudit(event: AuditEvent, db: DbOrTx = useDb()) {
  try {
    await db.insert(auditEvents).values({
      action: event.action,
      result: event.result,
      actorType: event.actorType ?? (event.actorUserId ? 'user' : 'system'),
      actorUserId: event.actorUserId ?? null,
      credentialId: event.credentialId ?? null,
      oauthClientId: event.oauthClientId ?? null,
      targetType: event.targetType,
      targetId: event.targetId,
      cookbookId: event.cookbookId,
      requestId: event.requestId,
      ipPrefix: event.ipPrefix ?? null,
      userAgent: event.userAgent?.slice(0, 300) ?? null,
      metadata: event.metadata ?? {},
    })
  } catch (error) {
    console.error('[mise:audit] failed to record event', event.action, (error as Error).message)
  }
}

/** Truncates IPs before storage: IPv4 → /24, IPv6 → /48. */
export function ipPrefix(ip: string | undefined | null): string | null {
  if (!ip) return null
  const v4 = ip.replace(/^::ffff:/, '')
  if (/^\d+\.\d+\.\d+\.\d+$/.test(v4)) return v4.split('.').slice(0, 3).join('.') + '.0/24'
  if (ip.includes(':')) return ip.split(':').slice(0, 3).join(':') + '::/48'
  return null
}
