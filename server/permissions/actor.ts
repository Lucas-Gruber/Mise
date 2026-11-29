import { DomainError, unauthenticated } from '../domain/errors'

export const SCOPES = [
  'recipes:read',
  'recipes:write',
  'cookbooks:read',
  'cookbooks:write',
  'shopping:write',
  'profile:read',
] as const
export type Scope = (typeof SCOPES)[number]

/** Who performs an operation. Every domain service receives this as its first argument. */
export interface ActorContext {
  userId: string
  role: 'admin' | 'user'
  via: 'session' | 'api_token' | 'oauth' | 'system'
  /** '*' grants all scopes (browser sessions). */
  scopes: ReadonlySet<Scope | '*'>
  credentialId?: string
  oauthClientId?: string
  requestId: string
}

export function requireActor(actor: ActorContext | undefined | null): ActorContext {
  if (!actor) throw unauthenticated()
  return actor
}

export function hasScope(actor: ActorContext, scope: Scope): boolean {
  return actor.scopes.has('*') || actor.scopes.has(scope)
}

/** Checked at the start of every service function, before any data access. */
export function requireScope(actor: ActorContext, scope: Scope) {
  if (!hasScope(actor, scope)) {
    throw new DomainError('FORBIDDEN', `This credential lacks the "${scope}" scope`)
  }
}

export function isAdmin(actor: ActorContext) {
  return actor.role === 'admin'
}
