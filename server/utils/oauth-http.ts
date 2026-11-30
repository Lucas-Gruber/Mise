import type { H3Event } from 'h3'
import { OAuthError } from '../domain/oauth/oauth.service'

/** Reads form-encoded (standard) or JSON token-endpoint bodies plus HTTP Basic client auth. */
export async function readOAuthParams(event: H3Event): Promise<Record<string, string | undefined>> {
  const type = getRequestHeader(event, 'content-type') ?? ''
  let body: Record<string, unknown> = {}
  if (type.includes('application/x-www-form-urlencoded')) {
    body = Object.fromEntries(new URLSearchParams((await readRawBody(event)) ?? ''))
  } else if (type.includes('application/json')) {
    body = ((await readBody(event).catch(() => ({}))) ?? {}) as Record<string, unknown>
  }
  const params: Record<string, string | undefined> = {}
  for (const [k, v] of Object.entries(body)) if (typeof v === 'string') params[k] = v
  const auth = getRequestHeader(event, 'authorization')
  if (auth?.toLowerCase().startsWith('basic ')) {
    const [id, secret] = Buffer.from(auth.slice(6), 'base64').toString().split(':')
    params.client_id ??= decodeURIComponent(id ?? '')
    params.client_secret ??= decodeURIComponent(secret ?? '')
  }
  return params
}

export function sendOAuthError(event: H3Event, error: unknown) {
  if (error instanceof OAuthError) {
    setResponseStatus(event, error.status)
    if (error.status === 401) setResponseHeader(event, 'WWW-Authenticate', 'Basic')
    return { error: error.error, error_description: error.description }
  }
  throw error
}
