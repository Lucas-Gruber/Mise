#!/usr/bin/env node
/**
 * Minimal OpenID Connect provider for end-to-end tests only (never used in production).
 * Accounts: any login name; "*-admin" logins are in the group "mise-admins".
 */
import Provider from 'oidc-provider'

const port = Number(process.env.OIDC_PORT ?? 3190)
const app = process.env.MISE_URL ?? 'http://localhost:3100'
const issuer = `http://localhost:${port}`

const provider = new Provider(issuer, {
  clients: [
    {
      client_id: 'mise-e2e',
      client_secret: 'mise-e2e-secret',
      redirect_uris: [`${app}/api/v1/auth/oidc/callback`],
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'client_secret_post',
    },
  ],
  pkce: { required: () => true },
  claims: {
    openid: ['sub'],
    email: ['email', 'email_verified'],
    profile: ['name', 'preferred_username', 'groups'],
  },
  features: { devInteractions: { enabled: true } },
  async findAccount(_ctx, id) {
    return {
      accountId: id,
      async claims() {
        return {
          sub: id,
          email: `${id}@sso.test`,
          email_verified: true,
          name: `SSO ${id}`,
          preferred_username: id,
          groups: id.endsWith('-admin') ? ['family', 'mise-admins'] : ['family'],
        }
      },
    }
  },
  ttl: { Session: 60, Grant: 60 },
})
provider.proxy = true
provider.listen(port, () => console.log(`[e2e-oidc] issuer ${issuer}`))
