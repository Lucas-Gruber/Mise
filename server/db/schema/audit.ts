import { sql } from 'drizzle-orm'
import { index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { createdAt, id, tstz } from './_columns'
import { actorType } from './enums'
import { users } from './users'

/** Security-relevant events. Metadata contains whitelisted keys only – never secrets or bodies. */
export const auditEvents = pgTable(
  'audit_events',
  {
    id: id(),
    occurredAt: tstz('occurred_at').notNull().defaultNow(),
    actorType: actorType('actor_type').notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    credentialId: text('credential_id'),
    oauthClientId: uuid('oauth_client_id'),
    action: text('action').notNull(),
    targetType: text('target_type'),
    targetId: uuid('target_id'),
    cookbookId: uuid('cookbook_id'),
    result: text('result').notNull(), // success | denied | error
    requestId: text('request_id'),
    ipPrefix: text('ip_prefix'),
    userAgent: text('user_agent'),
    metadata: jsonb('metadata')
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
  },
  (t) => [
    index('audit_events_occurred_idx').on(t.occurredAt),
    index('audit_events_actor_idx').on(t.actorUserId, t.occurredAt.desc()),
    index('audit_events_target_idx').on(t.targetType, t.targetId),
  ],
)

/** Idempotency keys for REST and MCP writes (e.g. repeated `create_recipe` calls). */
export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    credentialId: text('credential_id'),
    scope: text('scope').notNull(),
    key: text('key').notNull(),
    requestHash: text('request_hash').notNull(),
    state: text('state').notNull(), // in_progress | completed
    responseStatus: integer('response_status'),
    responseBody: jsonb('response_body'),
    resourceType: text('resource_type'),
    resourceId: uuid('resource_id'),
    createdAt: createdAt(),
    expiresAt: tstz('expires_at').notNull(),
  },
  (t) => [
    uniqueIndex('idempotency_keys_uq').on(t.userId, t.scope, t.key),
    index('idempotency_keys_expires_idx').on(t.expiresAt),
  ],
)
