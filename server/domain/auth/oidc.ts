import { and, eq, isNull, lt, ne, sql } from 'drizzle-orm'
import * as client from 'openid-client'
import { useMiseConfig, type MiseConfig } from '../../config'
import { useDb, withTx } from '../../db/client'
import {
  authIdentities,
  oidcLoginStates,
  passwordCredentials,
  userPreferences,
  users,
} from '../../db/schema'
import { recordAudit } from '../audit/audit'
import { DomainError } from '../errors'
import { SETUP_LOCK, type RequestMeta } from './auth.service'
import { createSession } from './sessions'
import { hashToken } from './tokens'

/**
 * OpenID Connect sign-in (Authentik, Keycloak, Zitadel, Authelia …): authorization code flow
 * with PKCE, state and nonce. Identities are linked by the stable (issuer, subject) pair – never
 * by an unverified e-mail address. Separate from Mise's own OAuth server for MCP clients.
 */
type OidcConfig = MiseConfig['oidc']

const STATE_TTL_MS = 10 * 60 * 1000
const DISCOVERY_TTL_MS = 60 * 60 * 1000

/** Failures shown to the user on the login page (`/login?error=oidc_<code>`). */
export class OidcLoginError extends Error {
  constructor(
    readonly code:
      | 'unavailable'
      | 'invalid_state'
      | 'failed'
      | 'not_allowed'
      | 'no_account'
      | 'account_disabled'
      | 'already_linked',
    message: string,
  ) {
    super(message)
  }
}

let discovered: { at: number; key: string; config: client.Configuration } | undefined

function isLoopback(url: URL) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
}

/** Discovery via <issuer>/.well-known/openid-configuration, cached for an hour. */
export async function oidcClientConfig(): Promise<client.Configuration> {
  const o = useMiseConfig().oidc
  if (!o.enabled || !o.issuerUrl || !o.clientId) {
    throw new OidcLoginError('unavailable', 'OIDC is not configured')
  }
  const key = `${o.issuerUrl}|${o.clientId}`
  if (discovered && discovered.key === key && Date.now() - discovered.at < DISCOVERY_TTL_MS) {
    return discovered.config
  }
  const issuer = new URL(o.issuerUrl)
  // Plain HTTP only for local test identity providers.
  const insecure = issuer.protocol === 'http:' && isLoopback(issuer)
  try {
    const config = await client.discovery(
      issuer,
      o.clientId,
      o.clientSecret || undefined,
      o.clientSecret ? undefined : client.None(),
      insecure ? { execute: [client.allowInsecureRequests] } : undefined,
    )
    discovered = { at: Date.now(), key, config }
    return config
  } catch (error) {
    console.error('[mise:oidc] discovery failed:', (error as Error).message)
    throw new OidcLoginError('unavailable', 'The identity provider is not reachable')
  }
}

export function resetOidcDiscoveryForTests() {
  discovered = undefined
}

const safeNext = (next: unknown) =>
  typeof next === 'string' && /^\/(?![/\\])/.test(next) && next.length < 500 ? next : '/'

/** Starts a sign-in (or account linking) and returns the provider's authorization URL. */
export async function startOidcLogin(options: {
  redirectUri: string
  next?: unknown
  linkUserId?: string
}): Promise<{ url: string; state: string }> {
  const config = await oidcClientConfig()
  const o = useMiseConfig().oidc
  const state = client.randomState()
  const nonce = client.randomNonce()
  const codeVerifier = client.randomPKCECodeVerifier()
  const db = useDb()
  await db.delete(oidcLoginStates).where(lt(oidcLoginStates.expiresAt, new Date()))
  await db.insert(oidcLoginStates).values({
    stateHash: hashToken(state),
    nonce,
    codeVerifier,
    mode: options.linkUserId ? 'link' : 'login',
    userId: options.linkUserId ?? null,
    redirectAfter: safeNext(options.next),
    expiresAt: new Date(Date.now() + STATE_TTL_MS),
  })
  const url = client.buildAuthorizationUrl(config, {
    redirect_uri: options.redirectUri,
    scope: o.scopes,
    state,
    nonce,
    code_challenge: await client.calculatePKCECodeChallenge(codeVerifier),
    code_challenge_method: 'S256',
  })
  return { url: url.href, state }
}

// ------------------------------------------------------------ claims → profile

export interface OidcProfile {
  subject: string
  email: string | null
  emailVerified: boolean
  username: string | null
  displayName: string
  groups: string[]
}

function claim(claims: Record<string, unknown>, path: string): unknown {
  // Supports nested claims such as "realm_access.roles" (Keycloak).
  return path
    .split('.')
    .reduce<unknown>(
      (v, k) => (v && typeof v === 'object' ? (v as Record<string, unknown>)[k] : undefined),
      claims,
    )
}

/** Maps provider claims to a profile using the configured claim names. Pure; unit tested. */
export function profileFromClaims(claims: Record<string, unknown>, o: OidcConfig): OidcProfile {
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
  const email = str(claim(claims, o.claimEmail))?.toLowerCase() ?? null
  const username = str(claim(claims, o.claimUsername))
  const rawGroups = claim(claims, o.claimGroups)
  const groups = Array.isArray(rawGroups)
    ? rawGroups.filter((g): g is string => typeof g === 'string')
    : typeof rawGroups === 'string'
      ? [rawGroups]
      : []
  return {
    subject: String(claims.sub),
    email,
    emailVerified: claims.email_verified === true || claims.email_verified === 'true',
    username: username && /^[a-zA-Z0-9._-]{3,40}$/.test(username) ? username : null,
    displayName: (str(claim(claims, o.claimName)) ?? username ?? email ?? 'Mise').slice(0, 80),
    groups,
  }
}

/** Group policy: allowed groups gate sign-in; admin groups decide the role (null = unmanaged). */
export function groupPolicy(profile: OidcProfile, o: OidcConfig) {
  const allowed = !o.allowedGroups.length || profile.groups.some((g) => o.allowedGroups.includes(g))
  const role: 'admin' | 'user' | null = o.adminGroups.length
    ? profile.groups.some((g) => o.adminGroups.includes(g))
      ? 'admin'
      : 'user'
    : null
  return { allowed, role }
}

// ------------------------------------------------------------ callback

export interface OidcCallbackResult {
  userId: string
  session: { token: string; expiresAt: Date } | null
  redirectTo: string
  mode: 'login' | 'link'
}

/**
 * Finishes the flow: validates state (also against the browser cookie – login CSRF), code,
 * PKCE, nonce and ID token, then signs in, links or provisions the account.
 */
export async function finishOidcLogin(options: {
  currentUrl: URL
  cookieState: string | undefined
  sessionUserId: string | undefined
  meta: RequestMeta
}): Promise<OidcCallbackResult> {
  const state = options.currentUrl.searchParams.get('state')
  if (!state || !options.cookieState || state !== options.cookieState) {
    throw new OidcLoginError('invalid_state', 'The sign-in could not be verified')
  }
  // Single use: the row is consumed even when the remaining checks fail.
  const [pending] = await useDb()
    .delete(oidcLoginStates)
    .where(eq(oidcLoginStates.stateHash, hashToken(state)))
    .returning()
  if (!pending || pending.expiresAt < new Date()) {
    throw new OidcLoginError('invalid_state', 'The sign-in has expired, please try again')
  }
  if (options.currentUrl.searchParams.get('error')) {
    throw new OidcLoginError('failed', 'The identity provider denied the sign-in')
  }

  const config = await oidcClientConfig()
  const o = useMiseConfig().oidc
  let claims: Record<string, unknown>
  try {
    const tokens = await client.authorizationCodeGrant(config, options.currentUrl, {
      pkceCodeVerifier: pending.codeVerifier,
      expectedState: state,
      expectedNonce: pending.nonce,
      idTokenExpected: true,
    })
    claims = { ...(tokens.claims() as Record<string, unknown>) }
    // Groups and e-mail are often only in the userinfo response.
    if (config.serverMetadata().userinfo_endpoint && tokens.access_token) {
      const info = await client.fetchUserInfo(config, tokens.access_token, String(claims.sub))
      claims = { ...info, ...claims }
    }
  } catch (error) {
    console.error('[mise:oidc] token exchange failed:', (error as Error).message)
    throw new OidcLoginError('failed', 'The sign-in could not be completed')
  }

  const issuer = config.serverMetadata().issuer
  const profile = profileFromClaims(claims, o)
  const policy = groupPolicy(profile, o)
  if (!policy.allowed) {
    await audit('auth.oidc.denied', null, options.meta, { reason: 'group' })
    throw new OidcLoginError('not_allowed', 'Your account may not use Mise')
  }
  const storedClaims = {
    sub: profile.subject,
    email: profile.email,
    email_verified: profile.emailVerified,
    name: profile.displayName,
    groups: profile.groups,
  }

  const result = await withTx(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${SETUP_LOCK})`)
    const [linked] = await tx
      .select({ userId: authIdentities.userId, id: authIdentities.id })
      .from(authIdentities)
      .where(and(eq(authIdentities.provider, issuer), eq(authIdentities.subject, profile.subject)))

    // --- link the identity to the signed-in account (from the profile)
    if (pending.mode === 'link') {
      if (!pending.userId || pending.userId !== options.sessionUserId) {
        throw new OidcLoginError('invalid_state', 'Please sign in again to link your account')
      }
      if (linked && linked.userId !== pending.userId) {
        throw new OidcLoginError('already_linked', 'This identity belongs to another account')
      }
      if (!linked) {
        await tx.insert(authIdentities).values({
          userId: pending.userId,
          provider: issuer,
          subject: profile.subject,
          emailAtLink: profile.email,
          claims: storedClaims,
          lastUsedAt: new Date(),
        })
      }
      return { userId: pending.userId, mode: 'link' as const, created: false }
    }

    // --- sign in
    let userId = linked?.userId ?? null
    let created = false
    if (!userId && o.linkVerifiedEmail && profile.email && profile.emailVerified) {
      const [byEmail] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(sql`lower(${users.email})`, profile.email), isNull(users.deletedAt)))
      if (byEmail) userId = byEmail.id
    }
    if (!userId) {
      const [anyUser] = await tx.select({ id: users.id }).from(users).limit(1)
      const firstUser = !anyUser
      if (!o.autoProvision && !firstUser) {
        throw new OidcLoginError('no_account', 'No Mise account is linked to this identity')
      }
      // Only take over e-mail / username if they are free (never steal another account's).
      const email =
        profile.email &&
        !(
          await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(sql`lower(${users.email})`, profile.email))
        ).length
          ? profile.email
          : null
      const username =
        profile.username &&
        !(
          await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(sql`lower(${users.username})`, profile.username.toLowerCase()))
        ).length
          ? profile.username
          : null
      const [user] = await tx
        .insert(users)
        .values({
          email,
          emailVerifiedAt: email && profile.emailVerified ? new Date() : null,
          username,
          displayName: profile.displayName,
          role: firstUser ? 'admin' : (policy.role ?? 'user'),
        })
        .returning({ id: users.id })
      await tx.insert(userPreferences).values({ userId: user!.id })
      userId = user!.id
      created = true
    }
    if (!linked) {
      await tx.insert(authIdentities).values({
        userId,
        provider: issuer,
        subject: profile.subject,
        emailAtLink: profile.email,
        claims: storedClaims,
        lastUsedAt: new Date(),
      })
    } else {
      await tx
        .update(authIdentities)
        .set({ claims: storedClaims, lastUsedAt: new Date() })
        .where(eq(authIdentities.id, linked.id))
    }

    const [user] = await tx
      .select({ status: users.status, role: users.role, deletedAt: users.deletedAt })
      .from(users)
      .where(eq(users.id, userId))
    if (!user || user.deletedAt || user.status !== 'active') {
      throw new OidcLoginError('account_disabled', 'This account is disabled')
    }
    // Role from groups, but never demote the last active administrator.
    if (policy.role && policy.role !== user.role) {
      const demotingLastAdmin =
        policy.role === 'user' &&
        !(
          await tx
            .select({ id: users.id })
            .from(users)
            .where(
              and(
                eq(users.role, 'admin'),
                eq(users.status, 'active'),
                isNull(users.deletedAt),
                ne(users.id, userId),
              ),
            )
            .limit(1)
        ).length
      if (!demotingLastAdmin) {
        await tx.update(users).set({ role: policy.role }).where(eq(users.id, userId))
      }
    }
    await tx.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, userId))
    return { userId, mode: 'login' as const, created }
  })

  if (result.mode === 'link') {
    await audit('auth.oidc.link', result.userId, options.meta)
    return { userId: result.userId, session: null, redirectTo: '/profile', mode: 'link' }
  }
  await audit(
    result.created ? 'auth.oidc.provision' : 'auth.oidc.login',
    result.userId,
    options.meta,
  )
  const session = await createSession(result.userId, { authMethod: 'oidc', ...options.meta })
  return {
    userId: result.userId,
    session,
    redirectTo: pending.redirectAfter ?? '/',
    mode: 'login',
  }
}

async function audit(
  action: string,
  userId: string | null,
  meta: RequestMeta,
  metadata: Record<string, string> = {},
) {
  await recordAudit({
    action,
    result: action.endsWith('denied') ? 'denied' : 'success',
    actorUserId: userId,
    targetType: 'user',
    targetId: userId ?? undefined,
    requestId: meta.requestId,
    ipPrefix: meta.ipPrefix,
    userAgent: meta.userAgent,
    metadata,
  })
}

// ------------------------------------------------------------ linked identities

export async function listIdentities(userId: string) {
  const rows = await useDb()
    .select({
      id: authIdentities.id,
      provider: authIdentities.provider,
      email: authIdentities.emailAtLink,
      createdAt: authIdentities.createdAt,
      lastUsedAt: authIdentities.lastUsedAt,
    })
    .from(authIdentities)
    .where(eq(authIdentities.userId, userId))
  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
    lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
  }))
}

/** Unlinks an identity unless it is the account's only way to sign in (lockout protection). */
export async function unlinkIdentity(userId: string, identityId: string, meta: RequestMeta) {
  await withTx(async (tx) => {
    const identities = await tx
      .select({ id: authIdentities.id })
      .from(authIdentities)
      .where(eq(authIdentities.userId, userId))
    if (!identities.some((i) => i.id === identityId)) {
      throw new DomainError('NOT_FOUND', 'Linked sign-in not found')
    }
    const [password] = await tx
      .select({ userId: passwordCredentials.userId })
      .from(passwordCredentials)
      .where(eq(passwordCredentials.userId, userId))
    const localUsable = Boolean(password) && useMiseConfig().localAuthEnabled
    if (identities.length === 1 && !localUsable) {
      throw new DomainError('CONFLICT', 'This is your only way to sign in', {
        reason: 'last_sign_in_method',
      })
    }
    await tx.delete(authIdentities).where(eq(authIdentities.id, identityId))
  })
  await audit('auth.oidc.unlink', userId, meta)
}
