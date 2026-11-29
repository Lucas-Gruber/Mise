import { sql } from 'drizzle-orm'
import {
  bigint,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core'
import { createdAt, id, tstz } from './_columns'
import { mediaStatus } from './enums'
import { users } from './users'

export interface MediaRendition {
  name: string
  key: string
  mime: string
  width: number
  height: number
  bytes: number
}

/**
 * Storage-backend agnostic media objects. Only stable internal keys are stored – never public
 * URLs. Media is served through /api/v1/media/{id}/{rendition} with permission checks.
 */
export const mediaObjects = pgTable(
  'media_objects',
  {
    id: id(),
    uploadedBy: uuid('uploaded_by').references((): AnyPgColumn => users.id, {
      onDelete: 'set null',
    }),
    kind: text('kind').notNull(), // recipe_image | step_image | cookbook_cover | avatar | attachment
    status: mediaStatus('status').notNull().default('pending'),
    storageKey: text('storage_key').notNull().unique(),
    mimeType: text('mime_type').notNull(),
    byteSize: bigint('byte_size', { mode: 'number' }).notNull(),
    width: integer('width'),
    height: integer('height'),
    sha256: text('sha256').notNull(),
    thumbhash: text('thumbhash'),
    renditions: jsonb('renditions')
      .$type<MediaRendition[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    sourceUrl: text('source_url'),
    createdAt: createdAt(),
    attachedAt: tstz('attached_at'),
    deletedAt: tstz('deleted_at'),
  },
  (t) => [
    index('media_objects_uploaded_by_idx').on(t.uploadedBy, t.createdAt),
    index('media_objects_status_idx').on(t.status, t.createdAt),
  ],
)
