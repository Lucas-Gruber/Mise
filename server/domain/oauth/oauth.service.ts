import { createHash } from 'node:crypto'
import { and, desc, eq, gt, isNull } from 'drizzle-orm'
import { useDb, withTx } from '../../db/client'
import {
  oauthAuthorizationCodes,
  oauthClients,
  oauthGrants,
  oauthTokens,
  users,
} from '../../db/schema'
import { SCOPES, type ActorContext, type Scope } from '../../permissions/actor'
import { recordAudit } from '../audit/audit'
import { generateToken, hashToken, safeEqual } from '../auth/tokens'

/**
 * Built-in OAuth 2.1 authorization server for MCP clients (e.g. ChatGPT connectors).
 * Independent of OIDC login. PKCE (S256) is mandatory, tokens are bound to the MCP resource,
 * refresh tokens rotate and reuse of a rotated refresh token revokes the whole grant.
 */
export class OAuthError extends Error {
  constructor(
    readonly error:
      | 'invalid_request'
      | 'invalid_client'
      | 'invalid_grant'
      | 'unauthorized_client'
      | 'unsupported_grant_type'
      | 'invalid_scope'
      | 'invalid_client_metadata'
      | 'invalid_redirect_uri'
      | 'access_denied'
      | 'invalid_target',
    readonly description: string,
    readonly status = 400,
  ) {
    super(description)
  }
}

export const ACCESS_TOKEN_PREFIX = 'mise_oat_'
const REFRESH_TOKEN_PREFIX = 'mise_ort_'
const ACCESS_TTL_S = 60 * 60
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000
const CODE_TTL_MS = 60 * 1000

/** Scopes granted when a client does not ask for specific ones. */
export const DEFAULT_SCOPES: Scope[] = [
  'recipes:read',
  'recipes:write',
  'cookbooks:read',
  'cookbooks:write',
  'shopping:write',
  'profile:read',
]

export function parseScopes(scope: string | undefined | null): Scope[] {
  if (!scope?.trim()) return DEFAULT_SCOPES
  const requested = [...new Set(scope.split(/\s+/).filter(Boolean))]
  const invalid = requested.filter((s) => !SCOPES.includes(s as Scope))
  if (invalid.length) throw new OAuthError('invalid_scope', `Unknown scope: ${invalid.join(' ')}`)
  return requested as Scope[]
}

// ------------------------------------------------------------- clients

function isAllowedRedirectUri(uri: string): boolean {
  try {
    const u = new URL(uri)
    if (u.hash) return false
    if (u.protocol === 'https:') return true
    // Loopback redirects for native/desktop clients (RFC 8252).
    return u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)
  } catch {
    return false
  }
}

/** Dynamic Client Registration (RFC 7591). */
export async function registerClient(metadata: Record<string, unknown>) {
  const redirectUris = metadata.redirect_uris
  if (
    !Array.isArray(redirectUris) ||
    !redirectUris.length ||
    redirectUris.length > 10 ||
    !redirectUris.every((u) => typeof u === 'string' && u.length <= 2048 && isAllowedRedirectUri(u))
  ) {
    throw new OAuthError('invalid_redirect_uri', 'redirect_uris must be https (or loopback) URLs')
  }
  const authMethod =
    typeof metadata.token_endpoint_auth_method === 'string'
      ? metadata.token_endpoint_auth_method
      : 'none'
  if (!['none', 'client_secret_post', 'client_secret_basic'].includes(authMethod)) {
    throw new OAuthError('invalid_client_metadata', 'Unsupported token_endpoint_auth_method')
  }
  const clientName =
    typeof metadata.client_name === 'string' && metadata.client_name.trim()
      ? metadata.client_name.trim().slice(0, 120)
      : 'MCP client'
  const clientId = `mise_client_${generateToken(18)}`
  const secret = authMethod === 'none' ? null : `mise_cs_${generateToken(32)}`

  const safeMeta: Record<string, unknown> = {}
  for (const key of ['client_uri', 'logo_uri', 'software_id', 'software_version']) {
    if (typeof metadata[key] === 'string') safeMeta[key] = (metadata[key] as string).slice(0, 500)
  }

  await useDb()
    .insert(oauthClients)
    .values({
      clientId,
      clientName,
      redirectUris: redirectUris as string[],
      clientType: secret ? 'confidential' : 'public',
      clientSecretHash: secret ? hashToken(secret) : null,
      tokenEndpointAuthMethod: authMethod,
      metadata: safeMeta,
      registeredVia: 'dcr',
    })
  await recordAudit({
    action: 'oauth.client.register',
    result: 'success',
    actorType: 'system',
    metadata: { clientName },
  })
  return {
    client_id: clientId,
    ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}),
    client_id_issued_at: Math.floor(Date.now() / 1000),
    client_name: clientName,
    redirect_uris: redirectUris,
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: authMethod,
  }
}

async function loadClient(clientId: string) {
  const [client] = await useDb()
    .select()
    .from(oauthClients)
    .where(and(eq(oauthClients.clientId, clientId), isNull(oauthClients.disabledAt)))
  return client ?? null
}

// ------------------------------------------------------------ authorize

export interface AuthorizeParams {
  responseType?: string
  clientId?: string
  redirectUri?: string
  codeChallenge?: string
  codeChallengeMethod?: string
  scope?: string
  state?: string
  resource?: string
}

/**
 * Validates an authorization request. Errors that concern the client or redirect URI must be
 * shown to the user (never redirected to an unverified URI).
 */
export async function validateAuthorizeRequest(p: AuthorizeParams, mcpResource: string) {
  if (!p.clientId) throw new OAuthError('invalid_request', 'client_id is required')
  const client = await loadClient(p.clientId)
  if (!client) throw new OAuthError('invalid_client', 'Unknown client')
  if (!p.redirectUri || !client.redirectUris.includes(p.redirectUri)) {
    throw new OAuthError('invalid_redirect_uri', 'redirect_uri is not registered for this client')
  }
  if (p.responseType !== 'code') {
    throw new OAuthError('invalid_request', 'response_type must be "code"')
  }
  if (
    !p.codeChallenge ||
    p.codeChallengeMethod !== 'S256' ||
    !/^[A-Za-z0-9_-]{43,128}$/.test(p.codeChallenge)
  ) {
    throw new OAuthError('invalid_request', 'PKCE with code_challenge_method S256 is required')
  }
  const resource = p.resource ?? mcpResource
  if (resource.replace(/\/$/, '') !== mcpResource) {
    throw new OAuthError('invalid_target', 'Unknown resource')
  }
  const scopes = parseScopes(p.scope)
  return {
    client: {
      id: client.id,
      clientId: client.clientId,
      name: client.clientName,
      uri: (client.metadata as Record<string, string>).client_uri ?? null,
    },
    redirectUri: p.redirectUri,
    codeChallenge: p.codeChallenge,
    scopes,
    state: p.state ?? null,
    resource: mcpResource,
  }
}

/** The user approved: store consent and issue a one-time authorization code. */
export async function approveAuthorization(
  actor: ActorContext,
  request: Awaited<ReturnType<typeof validateAuthorizeRequest>>,
) {
  const code = generateToken(32)
  await withTx(async (tx) => {
    const [existing] = await tx
      .select({ id: oauthGrants.id })
      .from(oauthGrants)
      .where(
        and(
          eq(oauthGrants.userId, actor.userId),
          eq(oauthGrants.clientId, request.client.id),
          isNull(oauthGrants.revokedAt),
        ),
      )
    let grantId = existing?.id
    if (grantId) {
      await tx
        .update(oauthGrants)
        .set({ scopes: request.scopes, updatedAt: new Date() })
        .where(eq(oauthGrants.id, grantId))
    } else {
      const [created] = await tx
        .insert(oauthGrants)
        .values({ userId: actor.userId, clientId: request.client.id, scopes: request.scopes })
        .returning({ id: oauthGrants.id })
      grantId = created!.id
    }
    await tx.insert(oauthAuthorizationCodes).values({
      codeHash: hashToken(code),
      grantId,
      redirectUri: request.redirectUri,
      codeChallenge: request.codeChallenge,
      scopes: request.scopes,
      resource: request.resource,
      expiresAt: new Date(Date.now() + CODE_TTL_MS),
    })
  })
  await recordAudit({
    action: 'oauth.authorize',
    result: 'success',
    actorUserId: actor.userId,
    oauthClientId: request.client.id,
    requestId: actor.requestId,
    metadata: { scopes: request.scopes.join(' ') },
  })
  const url = new URL(request.redirectUri)
  url.searchParams.set('code', code)
  if (request.state) url.searchParams.set('state', request.state)
  return url.toString()
}

export function denyRedirect(redirectUri: string, state: string | null) {
  const url = new URL(redirectUri)
  url.searchParams.set('error', 'access_denied')
  if (state) url.searchParams.set('state', state)
  return url.toString()
}

// ----------------------------------------------------------------- token

async function authenticateClient(clientId: string | undefined, clientSecret: string | undefined) {
  if (!clientId) throw new OAuthError('invalid_client', 'client_id is required', 401)
  const client = await loadClient(clientId)
  if (!client) throw new OAuthError('invalid_client', 'Unknown client', 401)
  if (client.clientType === 'confidential') {
    if (
      !clientSecret ||
      !client.clientSecretHash ||
      !safeEqual(hashToken(clientSecret), client.clientSecretHash)
    ) {
      throw new OAuthError('invalid_client', 'Client authentication failed', 401)
    }
  }
  return client
}

async function issueTokens(
  grantId: string,
  scopes: string[],
  resource: string,
  rotatedFromId?: string,
) {
  const access = `${ACCESS_TOKEN_PREFIX}${generateToken(32)}`
  const refresh = `${REFRESH_TOKEN_PREFIX}${generateToken(32)}`
  await useDb()
    .insert(oauthTokens)
    .values({
      grantId,
      accessTokenHash: hashToken(access),
      refreshTokenHash: hashToken(refresh),
      scopes,
      resource,
      accessExpiresAt: new Date(Date.now() + ACCESS_TTL_S * 1000),
      refreshExpiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      rotatedFromId: rotatedFromId ?? null,
    })
  return {
    access_token: access,
    token_type: 'Bearer',
    expires_in: ACCESS_TTL_S,
    refresh_token: refresh,
    scope: scopes.join(' '),
  }
}

const pkceS256 = (verifier: string) => createHash('sha256').update(verifier).digest('base64url')

export async function exchangeToken(
  params: Record<string, string | undefined>,
  mcpResource: string,
) {
  const client = await authenticateClient(params.client_id, params.client_secret)

  if (params.grant_type === 'authorization_code') {
    if (!params.code || !params.code_verifier || !params.redirect_uri) {
      throw new OAuthError('invalid_request', 'code, code_verifier and redirect_uri are required')
    }
    const consumed = await useDb()
      .update(oauthAuthorizationCodes)
      .set({ consumedAt: new Date() })
      .where(
        and(
          eq(oauthAuthorizationCodes.codeHash, hashToken(params.code)),
          isNull(oauthAuthorizationCodes.consumedAt),
          gt(oauthAuthorizationCodes.expiresAt, new Date()),
        ),
      )
      .returning()
    const code = consumed[0]
    if (!code) throw new OAuthError('invalid_grant', 'Authorization code is invalid or expired')
    const [grant] = await useDb().select().from(oauthGrants).where(eq(oauthGrants.id, code.grantId))
    if (!grant || grant.revokedAt || grant.clientId !== client.id) {
      throw new OAuthError('invalid_grant', 'Authorization code was not issued to this client')
    }
    if (code.redirectUri !== params.redirect_uri) {
      throw new OAuthError('invalid_grant', 'redirect_uri does not match')
    }
    if (
      !/^[A-Za-z0-9._~-]{43,128}$/.test(params.code_verifier) ||
      !safeEqual(pkceS256(params.code_verifier), code.codeChallenge)
    ) {
      throw new OAuthError('invalid_grant', 'PKCE verification failed')
    }
    if (params.resource && params.resource.replace(/\/$/, '') !== code.resource) {
      throw new OAuthError('invalid_target', 'resource does not match the authorization')
    }
    await useDb()
      .update(oauthClients)
      .set({ lastUsedAt: new Date() })
      .where(eq(oauthClients.id, client.id))
    return issueTokens(grant.id, code.scopes, code.resource)
  }

  if (params.grant_type === 'refresh_token') {
    if (!params.refresh_token) throw new OAuthError('invalid_request', 'refresh_token is required')
    const [token] = await useDb()
      .select({ token: oauthTokens, grant: oauthGrants })
      .from(oauthTokens)
      .innerJoin(oauthGrants, eq(oauthGrants.id, oauthTokens.grantId))
      .where(eq(oauthTokens.refreshTokenHash, hashToken(params.refresh_token)))
    if (!token || token.grant.clientId !== client.id || token.grant.revokedAt) {
      throw new OAuthError('invalid_grant', 'Refresh token is invalid')
    }
    if (token.token.revokedAt) {
      // A rotated refresh token was used again: assume theft and revoke the whole grant.
      await revokeGrantById(token.grant.id)
      await recordAudit({
        action: 'oauth.refresh.reuse',
        result: 'denied',
        actorUserId: token.grant.userId,
        oauthClientId: client.id,
      })
      throw new OAuthError('invalid_grant', 'Refresh token was already used')
    }
    if (!token.token.refreshExpiresAt || token.token.refreshExpiresAt < new Date()) {
      throw new OAuthError('invalid_grant', 'Refresh token expired')
    }
    await useDb()
      .update(oauthTokens)
      .set({ revokedAt: new Date() })
      .where(eq(oauthTokens.id, token.token.id))
    // Narrow to the current grant scopes in case consent was reduced.
    const scopes = token.token.scopes.filter((s) => token.grant.scopes.includes(s))
    return issueTokens(token.grant.id, scopes, token.token.resource || mcpResource, token.token.id)
  }

  throw new OAuthError(
    'unsupported_grant_type',
    'Only authorization_code and refresh_token are supported',
  )
}

/** RFC 7009: always succeeds for unknown tokens. */
export async function revokeToken(token: string | undefined) {
  if (!token) return
  const hash = hashToken(token)
  await useDb()
    .update(oauthTokens)
    .set({ revokedAt: new Date() })
    .where(eq(oauthTokens.accessTokenHash, hash))
  await useDb()
    .update(oauthTokens)
    .set({ revokedAt: new Date() })
    .where(eq(oauthTokens.refreshTokenHash, hash))
}

async function revokeGrantById(grantId: string) {
  await useDb()
    .update(oauthGrants)
    .set({ revokedAt: new Date() })
    .where(eq(oauthGrants.id, grantId))
  await useDb()
    .update(oauthTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(oauthTokens.grantId, grantId), isNull(oauthTokens.revokedAt)))
}

// --------------------------------------------------- resource server side

/** Resolves an OAuth access token for the MCP resource to an actor. */
export async function authenticateOAuthToken(
  token: string,
  resource: string,
  requestId: string,
): Promise<ActorContext | null> {
  if (!token.startsWith(ACCESS_TOKEN_PREFIX) || token.length > 200) return null
  const now = new Date()
  const [row] = await useDb()
    .select({
      tokenId: oauthTokens.id,
      scopes: oauthTokens.scopes,
      resource: oauthTokens.resource,
      lastUsedAt: oauthTokens.lastUsedAt,
      userId: oauthGrants.userId,
      clientId: oauthGrants.clientId,
      grantScopes: oauthGrants.scopes,
      role: users.role,
    })
    .from(oauthTokens)
    .innerJoin(oauthGrants, eq(oauthGrants.id, oauthTokens.grantId))
    .innerJoin(users, eq(users.id, oauthGrants.userId))
    .where(
      and(
        eq(oauthTokens.accessTokenHash, hashToken(token)),
        isNull(oauthTokens.revokedAt),
        gt(oauthTokens.accessExpiresAt, now),
        isNull(oauthGrants.revokedAt),
        eq(users.status, 'active'),
        isNull(users.deletedAt),
      ),
    )
    .limit(1)
  // Audience binding: tokens are only valid for the resource they were issued for.
  if (!row || row.resource !== resource) return null
  if (!row.lastUsedAt || now.getTime() - row.lastUsedAt.getTime() > 5 * 60 * 1000) {
    await useDb()
      .update(oauthTokens)
      .set({ lastUsedAt: now })
      .where(eq(oauthTokens.id, row.tokenId))
  }
  return {
    userId: row.userId,
    role: row.role,
    via: 'oauth',
    scopes: new Set(row.scopes.filter((s) => row.grantScopes.includes(s)) as Scope[]),
    credentialId: row.tokenId,
    oauthClientId: row.clientId,
    requestId,
  }
}

// ------------------------------------------------ settings: authorized apps

export async function listAuthorizedClients(actor: ActorContext) {
  const rows = await useDb()
    .select({
      grantId: oauthGrants.id,
      scopes: oauthGrants.scopes,
      createdAt: oauthGrants.createdAt,
      clientName: oauthClients.clientName,
      lastUsedAt: oauthClients.lastUsedAt,
    })
    .from(oauthGrants)
    .innerJoin(oauthClients, eq(oauthClients.id, oauthGrants.clientId))
    .where(and(eq(oauthGrants.userId, actor.userId), isNull(oauthGrants.revokedAt)))
    .orderBy(desc(oauthGrants.createdAt))
  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
    lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
  }))
}

export async function revokeAuthorizedClient(actor: ActorContext, grantId: string) {
  const [grant] = await useDb()
    .select({ id: oauthGrants.id })
    .from(oauthGrants)
    .where(and(eq(oauthGrants.id, grantId), eq(oauthGrants.userId, actor.userId)))
  if (!grant) return false
  await revokeGrantById(grant.id)
  await recordAudit({
    action: 'oauth.grant.revoke',
    result: 'success',
    actorUserId: actor.userId,
    targetType: 'oauth_grant',
    targetId: grantId,
    requestId: actor.requestId,
  })
  return true
}
