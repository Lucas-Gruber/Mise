import type { H3Event } from 'h3'
import type { ZodType } from 'zod'
import { ipPrefix } from '../domain/audit/audit'
import type { RequestMeta } from '../domain/auth/auth.service'
import {
  DomainError,
  HTTP_STATUS,
  notFound,
  validationError,
  type DomainIssue,
} from '../domain/errors'
import { requireActor, type ActorContext } from '../permissions/actor'
import { useMiseConfig } from '../config'

export const SESSION_COOKIE = 'mise_session'

/** Consistent error body: `{ error: { code, message, issues? } }`. */
export function toHttpError(error: unknown) {
  if (error instanceof DomainError) {
    return createError({
      statusCode: HTTP_STATUS[error.code],
      statusMessage: error.code,
      message: error.message,
      data: {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details.issues ? { issues: error.details.issues } : {}),
          ...(error.details.reason ? { reason: error.details.reason } : {}),
          ...(error.details.retryAfterSeconds
            ? { retryAfterSeconds: error.details.retryAfterSeconds }
            : {}),
        },
      },
    })
  }
  return error
}

/** Wraps a handler so DomainErrors become proper HTTP errors. */
export function defineApiHandler<T>(handler: (event: H3Event) => Promise<T>) {
  return defineEventHandler(async (event) => {
    try {
      return await handler(event)
    } catch (error) {
      if (error instanceof DomainError && error.details.retryAfterSeconds) {
        setResponseHeader(event, 'Retry-After', error.details.retryAfterSeconds)
      }
      throw toHttpError(error)
    }
  })
}

function zodIssues(
  issues: { path: PropertyKey[]; code: string; message: string }[],
): DomainIssue[] {
  return issues.map((i) => ({
    path: i.path.map((p) => (typeof p === 'number' ? p : String(p))),
    code: i.code,
    message: i.message,
  }))
}

export async function readValidated<T>(event: H3Event, schema: ZodType<T>): Promise<T> {
  const body = await readBody(event).catch(() => undefined)
  const parsed = schema.safeParse(body)
  if (!parsed.success) throw validationError(zodIssues(parsed.error.issues))
  return parsed.data
}

export function parseValidated<T>(value: unknown, schema: ZodType<T>): T {
  const parsed = schema.safeParse(value)
  if (!parsed.success) throw validationError(zodIssues(parsed.error.issues))
  return parsed.data
}

export function clientIp(event: H3Event): string | undefined {
  return getRequestIP(event, { xForwardedFor: useMiseConfig().trustProxy })
}

export function requestMeta(event: H3Event): RequestMeta {
  return {
    requestId: event.context.requestId as string,
    ipPrefix: ipPrefix(clientIp(event)),
    userAgent: getRequestHeader(event, 'user-agent') ?? null,
  }
}

export function useActor(event: H3Event): ActorContext {
  return requireActor(event.context.actor as ActorContext | undefined)
}

export function isSecureRequest(event: H3Event): boolean {
  const publicUrl = useMiseConfig().publicUrl
  if (publicUrl) return publicUrl.startsWith('https://')
  return getRequestProtocol(event, { xForwardedProto: useMiseConfig().trustProxy }) === 'https'
}

export function setSessionCookie(event: H3Event, token: string, expiresAt: Date) {
  setCookie(event, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isSecureRequest(event),
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  })
}

export function clearSessionCookie(event: H3Event) {
  deleteCookie(event, SESSION_COOKIE, { path: '/' })
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Route parameter that must be a UUID; anything else is treated as not found. */
export function uuidParam(event: H3Event, name: string): string {
  const value = getRouterParam(event, name)
  if (!value || !UUID_RE.test(value)) throw toHttpError(notFound())
  return value.toLowerCase()
}
