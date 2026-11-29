import { sql } from 'drizzle-orm'
import { index, jsonb, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { createdAt, id, tstz, updatedAt } from './_columns'
import { users } from './users'

/**
 * Built-in OAuth 2.1 authorization server for MCP clients – independent of OIDC login.
 * PKCE S256 is mandatory and tokens are audience-bound to the MCP resource URL.
 */
export const oauthClients = pgTable('oauth_clients', {
  id: id(),
  clientId: text('client_id').notNull().unique(),
  clientName: text('client_name').notNull(),
  redirectUris: text('redirect_uris').array().notNull(),
  clientType: text('client_type').notNull(), // public | confidential
  clientSecretHash: text('client_secret_hash'),
  tokenEndpointAuthMethod: text('token_endpoint_auth_method').notNull().default('none'),
  grantTypes: text('grant_types')
    .array()
    .notNull()
    .default(sql`'{authorization_code,refresh_token}'::text[]`),
  metadataUrl: text('metadata_url'),
  metadata: jsonb('metadata')
    .$type<Record<string, unknown>>()
    .notNull()
    .default(sql`'{}'::jsonb`),
  registeredVia: text('registered_via').notNull(), // dcr | cimd | admin
  createdAt: createdAt(),
  lastUsedAt: tstz('last_used_at'),
  disabledAt: tstz('disabled_at'),
})

/** User consent per client – the basis of "authorized clients" and revocation in settings. */
export const oauthGrants = pgTable(
  'oauth_grants',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    clientId: uuid('client_id')
      .notNull()
      .references(() => oauthClients.id, { onDelete: 'cascade' }),
    scopes: text('scopes').array().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    revokedAt: tstz('revoked_at'),
  },
  (t) => [
    uniqueIndex('oauth_grants_active_uq')
      .on(t.userId, t.clientId)
      .where(sql`${t.revokedAt} is null`),
  ],
)

export const oauthAuthorizationCodes = pgTable('oauth_authorization_codes', {
  codeHash: text('code_hash').primaryKey(),
  grantId: uuid('grant_id')
    .notNull()
    .references(() => oauthGrants.id, { onDelete: 'cascade' }),
  redirectUri: text('redirect_uri').notNull(),
  codeChallenge: text('code_challenge').notNull(),
  scopes: text('scopes').array().notNull(),
  resource: text('resource').notNull(),
  expiresAt: tstz('expires_at').notNull(),
  consumedAt: tstz('consumed_at'),
})

export const oauthTokens = pgTable(
  'oauth_tokens',
  {
    id: id(),
    grantId: uuid('grant_id')
      .notNull()
      .references(() => oauthGrants.id, { onDelete: 'cascade' }),
    accessTokenHash: text('access_token_hash').notNull().unique(),
    refreshTokenHash: text('refresh_token_hash').unique(),
    scopes: text('scopes').array().notNull(),
    resource: text('resource').notNull(),
    accessExpiresAt: tstz('access_expires_at').notNull(),
    refreshExpiresAt: tstz('refresh_expires_at'),
    rotatedFromId: uuid('rotated_from_id'),
    revokedAt: tstz('revoked_at'),
    lastUsedAt: tstz('last_used_at'),
    createdAt: createdAt(),
  },
  (t) => [index('oauth_tokens_grant_idx').on(t.grantId)],
)
