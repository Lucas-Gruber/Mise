import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'
import { createdAt, id, tstz } from './_columns'
import { cookbookRole, userRole } from './enums'
import { users } from './users'
import { cookbooks } from './cookbooks'

export const passwordCredentials = pgTable('password_credentials', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  passwordHash: text('password_hash').notNull(), // argon2id PHC string
  mustChange: boolean('must_change').notNull().default(false),
  changedAt: tstz('changed_at').notNull().defaultNow(),
})

/** OIDC identities. Accounts are linked by the stable (provider, subject) pair only. */
export const authIdentities = pgTable(
  'auth_identities',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    subject: text('subject').notNull(),
    emailAtLink: text('email_at_link'),
    claims: jsonb('claims').$type<Record<string, unknown>>(), // last seen claims, never tokens
    createdAt: createdAt(),
    lastUsedAt: tstz('last_used_at'),
  },
  (t) => [
    unique('auth_identities_provider_subject_uq').on(t.provider, t.subject),
    index('auth_identities_user_idx').on(t.userId),
  ],
)

/**
 * Pending OIDC sign-ins (authorization code + PKCE). Stored server-side so any replica can
 * finish the flow; single use and short-lived. Keyed by the SHA-256 of the `state` value.
 */
export const oidcLoginStates = pgTable(
  'oidc_login_states',
  {
    stateHash: text('state_hash').primaryKey(),
    nonce: text('nonce').notNull(),
    codeVerifier: text('code_verifier').notNull(),
    /** login | link (link an identity to the signed-in user). */
    mode: text('mode').notNull(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    redirectAfter: text('redirect_after'),
    createdAt: createdAt(),
    expiresAt: tstz('expires_at').notNull(),
  },
  (t) => [index('oidc_login_states_expires_idx').on(t.expiresAt)],
)

/** Server-side sessions. `id` is the SHA-256 of the session token; the raw token lives only in the cookie. */
export const sessions = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    authMethod: text('auth_method').notNull(), // password | oidc
    createdAt: createdAt(),
    lastSeenAt: tstz('last_seen_at').notNull().defaultNow(),
    expiresAt: tstz('expires_at').notNull(),
    idleExpiresAt: tstz('idle_expires_at').notNull(),
    userAgent: text('user_agent'),
    ipPrefix: text('ip_prefix'),
    revokedAt: tstz('revoked_at'),
  },
  (t) => [index('sessions_user_idx').on(t.userId), index('sessions_expires_idx').on(t.expiresAt)],
)

export const invitations = pgTable(
  'invitations',
  {
    id: id(),
    tokenHash: text('token_hash').notNull().unique(),
    type: text('type').notNull(), // server | cookbook
    email: text('email'),
    serverRole: userRole('server_role').notNull().default('user'),
    cookbookId: uuid('cookbook_id').references(() => cookbooks.id, { onDelete: 'cascade' }),
    cookbookRole: cookbookRole('cookbook_role'),
    invitedBy: uuid('invited_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    maxUses: integer('max_uses').notNull().default(1),
    useCount: integer('use_count').notNull().default(0),
    expiresAt: tstz('expires_at').notNull(),
    revokedAt: tstz('revoked_at'),
    createdAt: createdAt(),
  },
  (t) => [
    index('invitations_cookbook_idx').on(t.cookbookId),
    check(
      'invitations_cookbook_ck',
      sql`${t.type} <> 'cookbook' or (${t.cookbookId} is not null and ${t.cookbookRole} is not null and ${t.cookbookRole} <> 'owner')`,
    ),
  ],
)

export const invitationRedemptions = pgTable(
  'invitation_redemptions',
  {
    invitationId: uuid('invitation_id')
      .notNull()
      .references(() => invitations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    redeemedAt: tstz('redeemed_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.invitationId, t.userId] })],
)

/** Personal access tokens (`mise_pat_…`) for REST and MCP. Stored as SHA-256 only. */
export const apiTokens = pgTable(
  'api_tokens',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    tokenPrefix: text('token_prefix').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    scopes: text('scopes').array().notNull(),
    expiresAt: tstz('expires_at'),
    lastUsedAt: tstz('last_used_at'),
    revokedAt: tstz('revoked_at'),
    createdAt: createdAt(),
  },
  (t) => [index('api_tokens_user_idx').on(t.userId)],
)
