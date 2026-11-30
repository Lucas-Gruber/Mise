import { describe, expect, it } from 'vitest'
import { loadConfig } from '../../server/config'
import { groupPolicy, profileFromClaims } from '../../server/domain/auth/oidc'

const base = { DATABASE_URL: 'postgres://x@localhost/x' }
const oidcEnv = {
  ...base,
  MISE_OIDC_ENABLED: 'true',
  MISE_OIDC_ISSUER_URL: 'https://auth.example.org/application/o/mise/',
  MISE_OIDC_CLIENT_ID: 'mise',
}

describe('OIDC configuration', () => {
  it('is disabled by default and validates required settings', () => {
    expect(loadConfig(base).oidc.enabled).toBe(false)
    expect(() => loadConfig({ ...base, MISE_OIDC_ENABLED: 'true' })).toThrow(/ISSUER_URL/)
    expect(() => loadConfig({ ...oidcEnv, MISE_OIDC_SCOPES: 'profile email' })).toThrow(/openid/)
    const c = loadConfig({
      ...oidcEnv,
      MISE_OIDC_ADMIN_GROUPS: 'mise-admins, ops',
      MISE_OIDC_ALLOWED_GROUPS: 'family',
    })
    expect(c.oidc).toMatchObject({
      enabled: true,
      providerName: 'Single Sign-On',
      adminGroups: ['mise-admins', 'ops'],
      allowedGroups: ['family'],
      autoProvision: false,
      linkVerifiedEmail: false,
    })
  })

  it('refuses to start without any way to sign in (lockout protection)', () => {
    expect(() => loadConfig({ ...base, MISE_AUTH_LOCAL_ENABLED: 'false' })).toThrow(
      /requires MISE_OIDC_ENABLED/,
    )
    expect(loadConfig({ ...oidcEnv, MISE_AUTH_LOCAL_ENABLED: 'false' }).localAuthEnabled).toBe(
      false,
    )
  })
})

describe('OIDC claim mapping', () => {
  const o = loadConfig(oidcEnv).oidc

  it('maps standard claims', () => {
    expect(
      profileFromClaims(
        {
          sub: 'abc',
          email: 'Ada@Example.org',
          email_verified: true,
          preferred_username: 'ada',
          name: 'Ada Lovelace',
          groups: ['family', 1],
        },
        o,
      ),
    ).toEqual({
      subject: 'abc',
      email: 'ada@example.org',
      emailVerified: true,
      username: 'ada',
      displayName: 'Ada Lovelace',
      groups: ['family'],
    })
  })

  it('supports custom and nested claims (e.g. Keycloak realm roles)', () => {
    const custom = loadConfig({
      ...oidcEnv,
      MISE_OIDC_CLAIM_GROUPS: 'realm_access.roles',
      MISE_OIDC_CLAIM_NAME: 'given_name',
    }).oidc
    const p = profileFromClaims(
      { sub: 'k1', given_name: 'Kim', realm_access: { roles: ['mise-admin'] } },
      custom,
    )
    expect(p).toMatchObject({ displayName: 'Kim', groups: ['mise-admin'], emailVerified: false })
  })

  it('treats unverified e-mail as unverified and ignores unusable usernames', () => {
    const p = profileFromClaims(
      { sub: 'x', email: 'eve@example.org', email_verified: false, preferred_username: 'a b' },
      o,
    )
    expect(p).toMatchObject({
      emailVerified: false,
      username: null,
      displayName: 'a b',
    })
  })

  it('applies allowed and admin groups', () => {
    const c = loadConfig({
      ...oidcEnv,
      MISE_OIDC_ALLOWED_GROUPS: 'family',
      MISE_OIDC_ADMIN_GROUPS: 'admins',
    }).oidc
    const profile = (groups: string[]) => profileFromClaims({ sub: 's', groups }, c)
    expect(groupPolicy(profile(['family']), c)).toEqual({ allowed: true, role: 'user' })
    expect(groupPolicy(profile(['family', 'admins']), c)).toEqual({ allowed: true, role: 'admin' })
    expect(groupPolicy(profile(['guests']), c)).toMatchObject({ allowed: false })
    // Without configured admin groups roles are not managed by the provider.
    expect(groupPolicy(profile([]), o)).toEqual({ allowed: true, role: null })
  })
})
