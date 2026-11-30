import { and, eq, inArray, isNull, lt, sql } from 'drizzle-orm'
import { uuidv7 } from 'uuidv7'
import {
  MEDIA_MAX_BYTES,
  MEDIA_RENDITIONS,
  type MediaInfo,
  type MediaKind,
  type MediaRendition,
} from '#shared/schemas/media'
import { useMiseConfig } from '../../config'
import { useDb, type DbOrTx } from '../../db/client'
import { mediaObjects } from '../../db/schema'
import { hasScope, requireScope, type ActorContext, type Scope } from '../../permissions/actor'
import { visibleRecipesSql } from '../../permissions/recipe'
import { mediaKey, useStorage } from '../../storage'
import type { StoredObject } from '../../storage/driver'
import { checkRateLimit } from '../../utils/rate-limit'
import { recordAudit } from '../audit/audit'
import { forbidden, notFound, validationError } from '../errors'
import { processImage } from './image'
import { fetchRemoteImage } from './remote-fetch'

const KIND_SCOPE: Record<MediaKind, Scope | '*'> = {
  recipe_image: 'recipes:write',
  step_image: 'recipes:write',
  cookbook_cover: 'cookbooks:write',
  // Profile changes are only possible in the web app.
  avatar: '*',
}

const UPLOADS_PER_HOUR = 120
const IMPORTS_PER_HOUR = 60

export function mediaInfo(row: {
  id: string
  kind: string
  width: number | null
  height: number | null
}): MediaInfo {
  return {
    id: row.id,
    kind: row.kind as MediaKind,
    width: row.width ?? 0,
    height: row.height ?? 0,
    mimeType: 'image/webp',
    urls: Object.fromEntries(
      MEDIA_RENDITIONS.map((r) => [r, `/api/v1/media/${row.id}/${r}`]),
    ) as MediaInfo['urls'],
  }
}

function requireKindScope(actor: ActorContext, kind: MediaKind) {
  const scope = KIND_SCOPE[kind]
  if (scope === '*') {
    if (!actor.scopes.has('*')) throw forbidden('Avatars can only be changed in the web app')
  } else requireScope(actor, scope)
}

/** Stores an image uploaded by the actor (already read into memory, size-limited by the caller). */
export async function uploadMedia(
  actor: ActorContext,
  input: { kind: MediaKind; data: Buffer; sourceUrl?: string },
  meta: { skipRateLimit?: boolean } = {},
): Promise<MediaInfo> {
  requireKindScope(actor, input.kind)
  if (!meta.skipRateLimit)
    await checkRateLimit(`media:upload:${actor.userId}`, UPLOADS_PER_HOUR, 3600_000)
  if (!input.data.length) {
    throw validationError([{ path: ['file'], code: 'empty', message: 'The file is empty' }])
  }
  if (input.data.length > MEDIA_MAX_BYTES) {
    throw validationError([
      { path: ['file'], code: 'too_large', message: 'The image is larger than 15 MB' },
    ])
  }
  const image = await processImage(input.data)
  const db = useDb()

  // Re-uploading the identical file returns the existing object.
  const [existing] = await db
    .select()
    .from(mediaObjects)
    .where(
      and(
        eq(mediaObjects.uploadedBy, actor.userId),
        eq(mediaObjects.sha256, image.sha256),
        eq(mediaObjects.kind, input.kind),
        eq(mediaObjects.status, 'ready'),
        isNull(mediaObjects.deletedAt),
      ),
    )
    .limit(1)
  if (existing) return mediaInfo(existing)

  const id = uuidv7()
  const storage = useStorage()
  const renditions = image.renditions.map((r) => ({
    name: r.name,
    key: mediaKey(id, r.name),
    mime: 'image/webp',
    width: r.width,
    height: r.height,
    bytes: r.data.length,
  }))
  try {
    for (const r of image.renditions) await storage.put(mediaKey(id, r.name), r.data, 'image/webp')
    const [row] = await db
      .insert(mediaObjects)
      .values({
        id,
        uploadedBy: actor.userId,
        kind: input.kind,
        status: 'ready',
        storageKey: mediaKey(id, 'full'),
        mimeType: 'image/webp',
        byteSize: renditions.reduce((sum, r) => sum + r.bytes, 0),
        width: image.width,
        height: image.height,
        sha256: image.sha256,
        renditions,
        sourceUrl: input.sourceUrl ?? null,
      })
      .returning()
    await recordAudit({
      action: input.sourceUrl ? 'media.import' : 'media.upload',
      result: 'success',
      actorUserId: actor.userId,
      credentialId: actor.credentialId,
      oauthClientId: actor.oauthClientId,
      targetType: 'media',
      targetId: id,
      requestId: actor.requestId,
      metadata: { kind: input.kind, bytes: input.data.length },
    })
    return mediaInfo(row!)
  } catch (error) {
    await Promise.allSettled(renditions.map((r) => storage.delete(r.key)))
    throw error
  }
}

/** Downloads a public image URL (SSRF-protected) and stores it like an upload. */
export async function importMediaFromUrl(
  actor: ActorContext,
  input: { url: string; kind: MediaKind },
): Promise<MediaInfo> {
  requireKindScope(actor, input.kind)
  await checkRateLimit(`media:import:${actor.userId}`, IMPORTS_PER_HOUR, 3600_000)
  const file = await fetchRemoteImage(input.url, {
    maxBytes: MEDIA_MAX_BYTES,
    timeoutMs: 15_000,
    maxRedirects: 3,
    allowPrivate: useMiseConfig().mediaImportAllowPrivate,
  })
  return uploadMedia(
    actor,
    { kind: input.kind, data: file.data, sourceUrl: input.url },
    { skipRateLimit: true },
  )
}

/**
 * SQL predicate: media the actor may view – own uploads, images of visible recipes, covers of
 * visible cookbooks and avatars of users who share a cookbook with the actor.
 */
function viewableMediaSql(actor: ActorContext) {
  return sql`(
    ${mediaObjects.uploadedBy} = ${actor.userId}
    or exists(
      select 1 from recipe_media rm join recipes on recipes.id = rm.recipe_id
      where rm.media_id = ${mediaObjects.id} and ${visibleRecipesSql(actor)}
    )
    or exists(
      select 1 from cookbooks c
      left join cookbook_members cm on cm.cookbook_id = c.id and cm.user_id = ${actor.userId}
      where c.cover_media_id = ${mediaObjects.id} and c.deleted_at is null
        and (cm.user_id is not null or c.visibility = 'instance')
    )
    or exists(
      select 1 from users u
      where u.avatar_media_id = ${mediaObjects.id}
        and (u.id = ${actor.userId} or exists(
          select 1 from cookbook_members a join cookbook_members b on a.cookbook_id = b.cookbook_id
          where a.user_id = u.id and b.user_id = ${actor.userId}
        ))
    )
  )`
}

export type MediaDownload =
  { type: 'redirect'; url: string } | { type: 'stream'; object: StoredObject; etag: string }

export async function getMediaRendition(
  actor: ActorContext,
  mediaId: string,
  rendition: MediaRendition,
): Promise<MediaDownload> {
  if (!hasScope(actor, 'recipes:read') && !hasScope(actor, 'cookbooks:read')) {
    throw forbidden('This credential lacks the "recipes:read" scope')
  }
  const [row] = await useDb()
    .select({ id: mediaObjects.id, renditions: mediaObjects.renditions, sha: mediaObjects.sha256 })
    .from(mediaObjects)
    .where(
      and(
        eq(mediaObjects.id, mediaId),
        eq(mediaObjects.status, 'ready'),
        isNull(mediaObjects.deletedAt),
        viewableMediaSql(actor),
      ),
    )
    .limit(1)
  // Not visible and not existing look the same (no existence leak).
  if (!row) throw notFound('Media')
  const r = row.renditions.find((x) => x.name === rendition)
  if (!r) throw notFound('Media')
  const storage = useStorage()
  const config = useMiseConfig()
  if (config.storage === 's3' && config.s3Redirect && storage.presignGet) {
    return { type: 'redirect', url: await storage.presignGet(r.key, 300) }
  }
  const object = await storage.get(r.key)
  if (!object) throw notFound('Media')
  return { type: 'stream', object, etag: `"${row.sha.slice(0, 16)}-${rendition}"` }
}

/**
 * Checks that the actor may reference the media object as `kind`: it must be their own upload
 * or already be in use at that place (`currentId`). Returns false otherwise.
 */
export async function canAttachMedia(
  db: DbOrTx,
  actor: ActorContext,
  mediaId: string,
  currentId?: string | null,
): Promise<boolean> {
  if (mediaId === currentId) return true
  const [row] = await db
    .select({ id: mediaObjects.id })
    .from(mediaObjects)
    .where(
      and(
        eq(mediaObjects.id, mediaId),
        eq(mediaObjects.uploadedBy, actor.userId),
        eq(mediaObjects.status, 'ready'),
        isNull(mediaObjects.deletedAt),
      ),
    )
    .limit(1)
  return !!row
}

/**
 * Deletes media objects that are not referenced anywhere (recipe images, cookbook covers,
 * avatars) and are older than the grace period, so abandoned uploads do not pile up.
 * Idempotent and safe to run on several replicas concurrently.
 */
export async function collectUnreferencedMedia(graceHours = 24): Promise<number> {
  const db = useDb()
  const cutoff = new Date(Date.now() - graceHours * 3600_000)
  const orphans = await db
    .select({ id: mediaObjects.id, renditions: mediaObjects.renditions })
    .from(mediaObjects)
    .where(
      and(
        lt(mediaObjects.createdAt, cutoff),
        sql`not exists(select 1 from recipe_media rm where rm.media_id = ${mediaObjects.id})`,
        sql`not exists(select 1 from cookbooks c where c.cover_media_id = ${mediaObjects.id})`,
        sql`not exists(select 1 from users u where u.avatar_media_id = ${mediaObjects.id})`,
      ),
    )
    .limit(500)
  if (!orphans.length) return 0
  // Delete rows first (re-checking references atomically), then only the files of rows that
  // were actually removed – a concurrent reference never ends up pointing to missing files.
  const deleted = await db
    .delete(mediaObjects)
    .where(
      and(
        inArray(
          mediaObjects.id,
          orphans.map((o) => o.id),
        ),
        sql`not exists(select 1 from recipe_media rm where rm.media_id = ${mediaObjects.id})`,
        sql`not exists(select 1 from cookbooks c where c.cover_media_id = ${mediaObjects.id})`,
        sql`not exists(select 1 from users u where u.avatar_media_id = ${mediaObjects.id})`,
      ),
    )
    .returning({ id: mediaObjects.id, renditions: mediaObjects.renditions })
  const storage = useStorage()
  for (const o of deleted) {
    await Promise.allSettled(o.renditions.map((r) => storage.delete(r.key)))
  }
  return deleted.length
}
