import type { H3Event } from 'h3'
import { SCOPES } from '../permissions/actor'
import { mcpResourceUrl, publicBaseUrl } from './url'

export function protectedResourceMetadata(event: H3Event) {
  const base = publicBaseUrl(event)
  return {
    resource: mcpResourceUrl(event),
    authorization_servers: [base],
    scopes_supported: SCOPES,
    bearer_methods_supported: ['header'],
    resource_name: 'Mise',
  }
}

export function authorizationServerMetadata(event: H3Event) {
  const base = publicBaseUrl(event)
  return {
    issuer: base,
    authorization_endpoint: `${base}/oauth/authorize`,
    token_endpoint: `${base}/oauth/token`,
    registration_endpoint: `${base}/oauth/register`,
    revocation_endpoint: `${base}/oauth/revoke`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'],
    revocation_endpoint_auth_methods_supported: [
      'none',
      'client_secret_post',
      'client_secret_basic',
    ],
    scopes_supported: SCOPES,
  }
}
