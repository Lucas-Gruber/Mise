import { and, asc, desc, eq, inArray, isNull, or, sql, type SQL } from 'drizzle-orm'
import { generateKeyBetween } from 'fractional-indexing'
import { semanticValidate } from '#shared/recipe'
import {
  RecipeDocumentInput as RecipeDocumentInputSchema,
  type RecipeDocument,
  type RecipeDocumentInput,
  type RecipePatch,
  type RecipeWriteOptions,
} from '#shared/schemas/recipe'
import { useDb, withTx, type DbOrTx, type Tx } from '../../db/client'
import {
  categories,
  cookbookRecipes,
  cookbooks,
  mediaObjects,
  recipeCategories,
  recipeMedia,
  recipeRevisions,
  recipes,
  recipeUserData,
  type ProvenanceMap,
} from '../../db/schema'
import { requireScope, type ActorContext } from '../../permissions/actor'
import { canEditCookbook, canViewCookbook, loadCookbookAccess } from '../../permissions/cookbook'
import {
  canDeleteRecipe,
  canEditRecipe,
  canViewRecipe,
  canWriteRecipeUserData,
  loadRecipeAccess,
  recipePermissions,
  visibleRecipesSql,
  type RecipeAccess,
} from '../../permissions/recipe'
import { recordAudit } from '../audit/audit'
import {
  conflict,
  DomainError,
  forbidden,
  notFound,
  validationError,
  type DomainIssue,
} from '../errors'
import { withIdempotency } from '../idempotency/idempotency'
import { importMediaFromUrl } from '../media/media.service'
import { existingChildIds, loadRecipeDocument } from './recipe.read'
import {
  IdMapper,
  recipeColumns,
  recomputeRecipeSearch,
  replaceRecipeContent,
  derivedColumns,
} from './recipe.write'

export type Channel = 'web' | 'rest' | 'mcp'

export interface RecipeWriteResult {
  recipe: RecipeDocument & { permissions: ReturnType<typeof recipePermissions> }
  revision: number
  warnings: DomainIssue[]
  duplicates: { id: string; title: string }[]
  skipped?: boolean
}

const MAX_REVISIONS = 20
/** Recipe-level provenance key holding the default status of an import. */
const DEFAULT_KEY = '_default'

async function requireRecipe(
  db: DbOrTx,
  actor: ActorContext,
  recipeId: string,
  check?: (a: RecipeAccess) => boolean,
): Promise<RecipeAccess> {
  const access = await loadRecipeAccess(db, actor, recipeId)
  if (!access || !canViewRecipe(access)) throw notFound('Recipe')
  if (check && !check(access)) throw forbidden()
  return access
}

// ---------------------------------------------------------------- provenance

function hasUnconfirmed(map: ProvenanceMap | null | undefined): boolean {
  return Object.values(map ?? {}).some((e) => e.status === 'agent_added' || e.status === 'unknown')
}

function documentNeedsReview(doc: RecipeDocumentInput): boolean {
  if (hasUnconfirmed(doc.provenance)) return true
  const nested = [
    ...(doc.variants ?? []),
    ...(doc.phases ?? []),
    ...(doc.ingredientGroups ?? []).flatMap((g) => g.ingredients),
    ...(doc.steps ?? []),
    ...(doc.phases ?? []).flatMap((p) => p.steps),
  ]
  return nested.some((n) => hasUnconfirmed(n.provenance))
}

/**
 * Applies `provenanceDefault` and the review flag. Imports from agents default to
 * "agent_added" so missing information is never presented as confirmed.
 */
function prepareProvenance(
  doc: RecipeDocumentInput,
  channel: Channel,
  markReviewed: boolean | undefined,
) {
  const def = doc.provenanceDefault ?? (channel === 'mcp' ? 'agent_added' : undefined)
  let provenance: ProvenanceMap = { ...(doc.provenance ?? {}) }
  if (def && def !== 'confirmed') provenance[DEFAULT_KEY] = { status: def }
  if (markReviewed) {
    provenance = Object.fromEntries(
      Object.entries(provenance).filter(
        ([k, v]) => k !== DEFAULT_KEY && v.status !== 'agent_added',
      ),
    )
  }
  const normalized = { ...doc, provenance }
  return {
    provenance: Object.keys(provenance).length ? provenance : null,
    needsReview: markReviewed ? false : documentNeedsReview(normalized),
  }
}

// ------------------------------------------------------------------ helpers

function assertValid(doc: RecipeDocumentInput): DomainIssue[] {
  const { errors, warnings } = semanticValidate(doc as never)
  if (errors.length) {
    throw validationError(
      errors.map((e) => ({ path: e.path, code: e.code, message: e.message })),
      'The recipe document is inconsistent',
    )
  }
  return warnings.map((w) => ({ path: w.path, code: w.code, message: w.message }))
}

/** Resolves category ids/names to categories the actor may use; unknown names become tags. */
async function resolveCategories(
  tx: Tx,
  actor: ActorContext,
  refs: RecipeDocumentInput['categories'],
  warnings: DomainIssue[],
) {
  const ids = new Set<string>()
  const extraTags: string[] = []
  for (const [index, ref] of (refs ?? []).entries()) {
    const usable = or(isNull(categories.ownerId), eq(categories.ownerId, actor.userId))
    const where =
      typeof ref === 'string'
        ? and(usable, eq(sql`lower(${categories.name})`, ref.trim().toLowerCase()))
        : and(usable, eq(categories.id, ref.id))
    const [row] = await tx.select({ id: categories.id }).from(categories).where(where).limit(1)
    if (row) ids.add(row.id)
    else if (typeof ref === 'string') {
      extraTags.push(ref)
      warnings.push({
        path: ['categories', index],
        code: 'unknown_category',
        message: `Unknown category "${ref}" was stored as a tag`,
      })
    } else {
      warnings.push({
        path: ['categories', index],
        code: 'unknown_category',
        message: 'Unknown category ignored',
      })
    }
  }
  return { ids: [...ids], extraTags }
}

/** At most this many image URLs are downloaded per write (each counts against the rate limit). */
const MAX_URL_IMPORTS = 20

/**
 * Downloads images given as `url` (typical for imports via MCP/REST) and replaces them by
 * `mediaId`. Runs before the transaction; failed downloads are dropped with a warning.
 */
async function importImageUrls(
  actor: ActorContext,
  doc: RecipeDocumentInput,
  warnings: DomainIssue[],
): Promise<RecipeDocumentInput> {
  const imported = new Map<string, string | null>()
  let budget = MAX_URL_IMPORTS
  async function resolve<T extends { mediaId?: string; url?: string }>(
    img: T,
    kind: 'recipe_image' | 'step_image',
    path: (string | number)[],
  ): Promise<T | null> {
    if (img.mediaId || !img.url) return img
    if (!imported.has(img.url)) {
      if (budget-- <= 0) {
        imported.set(img.url, null)
      } else {
        try {
          imported.set(img.url, (await importMediaFromUrl(actor, { url: img.url, kind })).id)
        } catch (error) {
          imported.set(img.url, null)
          warnings.push({
            path,
            code: 'image_url_not_imported',
            message: `Image could not be imported: ${error instanceof Error ? error.message : 'unknown error'}`,
          })
          return null
        }
      }
    }
    const mediaId = imported.get(img.url)
    if (!mediaId) {
      warnings.push({ path, code: 'image_url_not_imported', message: 'Image was not imported' })
      return null
    }
    return { ...img, mediaId, url: undefined }
  }
  const keep = <T>(xs: (T | null)[]) => xs.filter((x): x is T => x !== null)
  const stepImages = async (step: Step, base: (string | number)[]): Promise<Step> =>
    step.images
      ? {
          ...step,
          images: keep(
            await Promise.all(
              step.images.map((img, j) => resolve(img, 'step_image', [...base, 'images', j])),
            ),
          ),
        }
      : step
  const needsImport = (imgs?: { mediaId?: string; url?: string }[]) =>
    imgs?.some((i) => !i.mediaId && i.url)
  if (!needsImport(doc.images) && !stepsOf(doc).some(({ step }) => needsImport(step.images))) {
    return doc
  }

  const images = doc.images
    ? keep(
        await Promise.all(doc.images.map((img, i) => resolve(img, 'recipe_image', ['images', i]))),
      )
    : undefined
  const steps = doc.steps
    ? await Promise.all(doc.steps.map((st, i) => stepImages(st, ['steps', i])))
    : undefined
  const phases = doc.phases
    ? await Promise.all(
        doc.phases.map(async (ph, p) => ({
          ...ph,
          steps: await Promise.all(
            ph.steps.map((st, i) => stepImages(st, ['phases', p, 'steps', i])),
          ),
        })),
      )
    : undefined
  return { ...doc, images, steps, phases }
}

/** Only media uploaded by the actor or already attached to this recipe may be referenced. */
async function resolveImages(
  tx: Tx,
  actor: ActorContext,
  recipeId: string | null,
  doc: RecipeDocumentInput,
  warnings: DomainIssue[],
) {
  const requested = new Set<string>()
  for (const img of doc.images ?? []) if (img.mediaId) requested.add(img.mediaId)
  for (const { step } of stepsOf(doc))
    for (const img of step.images ?? []) if (img.mediaId) requested.add(img.mediaId)

  const allowed = new Set<string>()
  if (requested.size) {
    const rows = await tx
      .select({ id: mediaObjects.id })
      .from(mediaObjects)
      .where(
        and(
          inArray(mediaObjects.id, [...requested]),
          isNull(mediaObjects.deletedAt),
          or(
            eq(mediaObjects.uploadedBy, actor.userId),
            recipeId
              ? sql`exists(select 1 from recipe_media rm where rm.media_id = "media_objects"."id" and rm.recipe_id = ${recipeId})`
              : sql`false`,
          ),
        ),
      )
    for (const r of rows) allowed.add(r.id)
  }

  const recipeImages: {
    mediaId: string
    role: 'cover' | 'gallery'
    caption?: string
    alt?: string
  }[] = []
  for (const [index, img] of (doc.images ?? []).entries()) {
    if (img.mediaId && allowed.has(img.mediaId)) {
      recipeImages.push({
        mediaId: img.mediaId,
        role: img.role,
        caption: img.caption,
        alt: img.alt,
      })
    } else {
      warnings.push({
        path: ['images', index],
        code: img.mediaId ? 'media_not_accessible' : 'image_url_not_imported',
        message: img.mediaId
          ? 'Image is not accessible and was skipped'
          : 'The image URL could not be imported and was skipped',
      })
    }
  }
  const filteredDoc: RecipeDocumentInput = {
    ...doc,
    steps: doc.steps?.map((s) => filterStepImages(s, allowed)),
    phases: doc.phases?.map((p) => ({
      ...p,
      steps: p.steps.map((s) => filterStepImages(s, allowed)),
    })),
  }
  return { recipeImages, doc: filteredDoc }
}

type Step = NonNullable<RecipeDocumentInput['steps']>[number]
function filterStepImages(step: Step, allowed: Set<string>): Step {
  return step.images
    ? { ...step, images: step.images.filter((i) => i.mediaId && allowed.has(i.mediaId)) }
    : step
}
function stepsOf(doc: RecipeDocumentInput) {
  return doc.phases?.length
    ? doc.phases.flatMap((p) => p.steps.map((step) => ({ step })))
    : (doc.steps ?? []).map((step) => ({ step }))
}

async function findDuplicates(
  db: DbOrTx,
  actor: ActorContext,
  doc: RecipeDocumentInput,
  exclude?: string,
) {
  const { contentFingerprint, sourceUrlNormalized } = derivedColumns(doc)
  const match = sourceUrlNormalized
    ? or(
        eq(recipes.contentFingerprint, contentFingerprint),
        eq(recipes.sourceUrlNormalized, sourceUrlNormalized),
      )
    : eq(recipes.contentFingerprint, contentFingerprint)
  return db
    .select({ id: recipes.id, title: recipes.title })
    .from(recipes)
    .where(
      and(
        eq(recipes.ownerId, actor.userId),
        isNull(recipes.deletedAt),
        match,
        exclude ? sql`${recipes.id} <> ${exclude}` : undefined,
      ),
    )
    .limit(5)
}

async function addToCookbookTx(
  tx: Tx,
  actor: ActorContext,
  recipeId: string,
  cookbookId: string,
  chapterId?: string | null,
) {
  const access = await loadCookbookAccess(tx, actor, cookbookId)
  if (!access || !canViewCookbook(access)) throw notFound('Cookbook')
  if (!canEditCookbook(access)) throw forbidden('You cannot add recipes to this cookbook')
  const [last] = await tx
    .select({ sortKey: cookbookRecipes.sortKey })
    .from(cookbookRecipes)
    .where(eq(cookbookRecipes.cookbookId, cookbookId))
    .orderBy(desc(sql`${cookbookRecipes.sortKey} collate "C"`))
    .limit(1)
  await tx
    .insert(cookbookRecipes)
    .values({
      cookbookId,
      recipeId,
      chapterId: chapterId ?? null,
      sortKey: generateKeyBetween(last?.sortKey ?? null, null),
      addedBy: actor.userId,
    })
    .onConflictDoNothing()
  await tx.update(cookbooks).set({ updatedAt: new Date() }).where(eq(cookbooks.id, cookbookId))
}

async function saveRevision(
  tx: Tx,
  actor: ActorContext,
  recipeId: string,
  revision: number,
  channel: Channel,
) {
  const doc = await loadRecipeDocument(tx, recipeId)
  await tx
    .insert(recipeRevisions)
    .values({ recipeId, revision, document: doc as never, savedBy: actor.userId, channel })
  await tx.execute(sql`
    delete from ${recipeRevisions}
    where ${recipeRevisions.recipeId} = ${recipeId} and ${recipeRevisions.revision} <= ${revision - MAX_REVISIONS}`)
}

async function result(
  actor: ActorContext,
  recipeId: string,
  warnings: DomainIssue[],
  duplicates: { id: string; title: string }[],
): Promise<RecipeWriteResult> {
  const recipe = await getRecipe(actor, recipeId)
  return { recipe, revision: recipe.revision, warnings, duplicates }
}

// ------------------------------------------------------------------ public API

export async function getRecipe(actor: ActorContext, recipeId: string) {
  requireScope(actor, 'recipes:read')
  const db = useDb()
  const access = await requireRecipe(db, actor, recipeId)
  const doc = await loadRecipeDocument(db, recipeId)
  if (!doc) throw notFound('Recipe')
  return { ...doc, permissions: recipePermissions(access) }
}

export async function createRecipe(
  actor: ActorContext,
  input: RecipeDocumentInput,
  options: Partial<RecipeWriteOptions> = {},
  channel: Channel = 'web',
): Promise<RecipeWriteResult> {
  requireScope(actor, 'recipes:write')
  if (options.cookbookId) requireScope(actor, 'cookbooks:write')
  const warnings = assertValid(input)

  return withIdempotency(
    actor,
    `recipe.create`,
    options.idempotencyKey,
    { input, options },
    async () => {
      const duplicates = await findDuplicates(useDb(), actor, input)
      if (duplicates.length && options.duplicatePolicy === 'skip') {
        const first = await result(actor, duplicates[0]!.id, warnings, duplicates)
        return { ...first, skipped: true }
      }
      if (duplicates.length && options.duplicatePolicy !== 'create') {
        warnings.push({
          path: [],
          code: 'possible_duplicate',
          message: 'A similar recipe already exists',
        })
      }

      const prepared = await importImageUrls(actor, input, warnings)
      const recipeId = await withTx(async (tx) => {
        const cats = await resolveCategories(tx, actor, input.categories, warnings)
        const { recipeImages, doc } = await resolveImages(tx, actor, null, prepared, warnings)
        const withTags = { ...doc, tags: [...(doc.tags ?? []), ...cats.extraTags] }
        const prov = prepareProvenance(withTags, channel, options.markReviewed)
        const [row] = await tx
          .insert(recipes)
          .values({
            ...recipeColumns(withTags),
            ownerId: actor.userId,
            status: doc.status ?? (channel === 'web' ? 'published' : 'draft'),
            provenance: prov.provenance,
            needsReview: prov.needsReview,
            importMeta:
              channel === 'web'
                ? null
                : {
                    channel,
                    clientId: actor.oauthClientId,
                    importedAt: new Date().toISOString(),
                    idempotencyKey: options.idempotencyKey,
                  },
            createdBy: actor.userId,
            updatedBy: actor.userId,
          })
          .returning({ id: recipes.id })
        const id = row!.id
        await replaceRecipeContent(tx, id, withTags, new IdMapper(new Set()), {
          recipe: recipeImages,
        })
        if (cats.ids.length)
          await tx
            .insert(recipeCategories)
            .values(cats.ids.map((categoryId) => ({ recipeId: id, categoryId })))
        await recomputeRecipeSearch(tx, id, withTags.language ?? 'de')
        if (options.cookbookId)
          await addToCookbookTx(tx, actor, id, options.cookbookId, options.chapterId)
        await saveRevision(tx, actor, id, 1, channel)
        return id
      })

      await recordAudit({
        action: 'recipe.create',
        result: 'success',
        actorUserId: actor.userId,
        actorType:
          actor.via === 'oauth' ? 'oauth_client' : actor.via === 'api_token' ? 'api_token' : 'user',
        oauthClientId: actor.oauthClientId,
        targetType: 'recipe',
        targetId: recipeId,
        cookbookId: options.cookbookId,
        requestId: actor.requestId,
        metadata: { channel },
      })
      return result(actor, recipeId, warnings, duplicates)
    },
  )
}

/** Replaces the complete content. `expectedRevision` guards against lost updates. */
export async function updateRecipe(
  actor: ActorContext,
  recipeId: string,
  input: RecipeDocumentInput,
  options: Partial<RecipeWriteOptions> = {},
  channel: Channel = 'web',
): Promise<RecipeWriteResult> {
  requireScope(actor, 'recipes:write')
  const warnings = assertValid(input)

  return withIdempotency(
    actor,
    `recipe.update:${recipeId}`,
    options.idempotencyKey,
    { input, options },
    async () => {
      await requireRecipe(useDb(), actor, recipeId, canEditRecipe)
      const prepared = await importImageUrls(actor, input, warnings)
      const revision = await withTx(async (tx) => {
        await requireRecipe(tx, actor, recipeId, canEditRecipe)
        const [current] = await tx
          .select({ revision: recipes.revision, status: recipes.status })
          .from(recipes)
          .where(eq(recipes.id, recipeId))
          .for('update')
        if (!current) throw notFound('Recipe')
        if (
          options.expectedRevision !== undefined &&
          options.expectedRevision !== current.revision
        ) {
          throw new DomainError('CONFLICT', 'The recipe was changed in the meantime', {
            reason: 'revision_mismatch',
          })
        }
        const cats = await resolveCategories(tx, actor, input.categories, warnings)
        const { recipeImages, doc } = await resolveImages(tx, actor, recipeId, prepared, warnings)
        const withTags = { ...doc, tags: [...(doc.tags ?? []), ...cats.extraTags] }
        const prov = prepareProvenance(withTags, channel, options.markReviewed)
        const next = current.revision + 1
        await tx
          .update(recipes)
          .set({
            ...recipeColumns(withTags),
            status: doc.status ?? current.status,
            provenance: prov.provenance,
            needsReview: prov.needsReview,
            revision: next,
            updatedBy: actor.userId,
            updatedAt: new Date(),
          })
          .where(eq(recipes.id, recipeId))
        const keep = await existingChildIds(tx, recipeId)
        await replaceRecipeContent(tx, recipeId, withTags, new IdMapper(keep), {
          recipe: recipeImages,
        })
        // Keep categories other people assigned that the actor cannot see; replace the actor's own.
        await tx.execute(sql`
        delete from ${recipeCategories} rc using ${categories} c
        where rc.recipe_id = ${recipeId} and c.id = rc.category_id
          and (c.owner_id is null or c.owner_id = ${actor.userId})`)
        if (cats.ids.length) {
          await tx
            .insert(recipeCategories)
            .values(cats.ids.map((categoryId) => ({ recipeId, categoryId })))
            .onConflictDoNothing()
        }
        await recomputeRecipeSearch(tx, recipeId, withTags.language ?? 'de')
        await saveRevision(tx, actor, recipeId, next, channel)
        return next
      })
      await recordAudit({
        action: 'recipe.update',
        result: 'success',
        actorUserId: actor.userId,
        targetType: 'recipe',
        targetId: recipeId,
        requestId: actor.requestId,
        metadata: { channel, revision },
      })
      return result(actor, recipeId, warnings, [])
    },
  )
}

/** Partial update: loads the current document, replaces the given top-level keys and saves. */
export async function patchRecipe(
  actor: ActorContext,
  recipeId: string,
  patch: RecipePatch,
  options: Partial<RecipeWriteOptions> = {},
  channel: Channel = 'web',
) {
  requireScope(actor, 'recipes:write')
  const current = await getRecipe(actor, recipeId)
  const {
    permissions: _p,
    id: _id,
    ownerId: _o,
    revision,
    needsReview: _n,
    totalTimeMinutes: _t,
    createdAt: _c,
    updatedAt: _u,
    duplicatedFromRecipeId: _d,
    ...content
  } = current
  const merged = {
    ...content,
    ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)),
  }
  const parsed = RecipeDocumentInputSchema.safeParse(merged)
  if (!parsed.success) {
    throw validationError(
      parsed.error.issues.map((i) => ({
        path: i.path.map((p) => (typeof p === 'number' ? p : String(p))),
        code: i.code,
        message: i.message,
      })),
    )
  }
  return updateRecipe(
    actor,
    recipeId,
    parsed.data,
    { ...options, expectedRevision: options.expectedRevision ?? revision },
    channel,
  )
}

/** Soft delete (purged later). Only the owner may delete. */
export async function deleteRecipe(actor: ActorContext, recipeId: string) {
  requireScope(actor, 'recipes:write')
  await requireRecipe(useDb(), actor, recipeId, canDeleteRecipe)
  await useDb().update(recipes).set({ deletedAt: new Date() }).where(eq(recipes.id, recipeId))
  await recordAudit({
    action: 'recipe.delete',
    result: 'success',
    actorUserId: actor.userId,
    targetType: 'recipe',
    targetId: recipeId,
    requestId: actor.requestId,
  })
}

/** Creates an independent copy owned by the actor (media blobs are shared, not copied). */
export async function duplicateRecipe(actor: ActorContext, recipeId: string) {
  requireScope(actor, 'recipes:write')
  const source = await getRecipe(actor, recipeId)
  const {
    permissions: _p,
    id: _id,
    ownerId: _o,
    revision: _r,
    needsReview: _n,
    totalTimeMinutes: _t,
    createdAt: _c,
    updatedAt: _u,
    duplicatedFromRecipeId: _d,
    categories: cats,
    ...content
  } = source
  const input = RecipeDocumentInputSchema.parse({
    ...content,
    categories: cats.map((c) => ({ id: c.id })),
    status: 'draft',
  })
  const created = await withTx(async (tx) => {
    const { recipeImages, doc } = await resolveImagesForCopy(tx, recipeId, input)
    const [row] = await tx
      .insert(recipes)
      .values({
        ...recipeColumns(doc),
        title: doc.title,
        ownerId: actor.userId,
        status: 'draft',
        duplicatedFromRecipeId: recipeId,
        provenance: content.provenance ?? null,
        createdBy: actor.userId,
        updatedBy: actor.userId,
      })
      .returning({ id: recipes.id })
    await replaceRecipeContent(tx, row!.id, doc, new IdMapper(new Set()), { recipe: recipeImages })
    await recomputeRecipeSearch(tx, row!.id, doc.language ?? 'de')
    await saveRevision(tx, actor, row!.id, 1, 'web')
    return row!.id
  })
  return getRecipe(actor, created)
}

async function resolveImagesForCopy(tx: Tx, sourceId: string, doc: RecipeDocumentInput) {
  const rows = await tx
    .select({ mediaId: recipeMedia.mediaId })
    .from(recipeMedia)
    .where(eq(recipeMedia.recipeId, sourceId))
  const allowed = new Set(rows.map((r) => r.mediaId))
  return {
    recipeImages: (doc.images ?? [])
      .filter((i) => i.mediaId && allowed.has(i.mediaId))
      .map((i) => ({ mediaId: i.mediaId!, role: i.role, caption: i.caption, alt: i.alt })),
    doc,
  }
}

export interface RecipeListQuery {
  category?: string
  q?: string
  cookbookId?: string
  favorites?: boolean
  /** Only recipes the actor has opened before. */
  opened?: boolean
  tags?: string[]
  equipment?: string[]
  maxTotalMinutes?: number
  minRating?: number
  status?: 'draft' | 'published'
  needsReview?: boolean
  sort?: 'updated' | 'title' | 'created' | 'opened'
  limit?: number
  cursor?: string
}

export interface RecipeSummary {
  id: string
  title: string
  description: string | null
  status: 'draft' | 'published'
  needsReview: boolean
  totalTimeMinutes: number | null
  yieldAmount: number | null
  yieldUnit: string | null
  difficulty: string | null
  tags: string[]
  coverMediaId: string | null
  ownerId: string
  favorite: boolean
  rating: number | null
  updatedAt: string
}

const decodeCursor = (c?: string) => {
  const n = c ? Number.parseInt(Buffer.from(c, 'base64url').toString(), 10) : 0
  return Number.isFinite(n) && n >= 0 ? n : 0
}
const encodeCursor = (n: number) => Buffer.from(String(n)).toString('base64url')

/** Lists and searches recipes visible to the actor. Always scoped by `visibleRecipesSql`. */
export async function listRecipes(actor: ActorContext, query: RecipeListQuery = {}) {
  requireScope(actor, 'recipes:read')
  const db = useDb()
  const limit = Math.min(Math.max(query.limit ?? 25, 1), 100)
  const offset = decodeCursor(query.cursor)
  const filters: (SQL | undefined)[] = [visibleRecipesSql(actor)]

  const q = query.q?.trim().slice(0, 200)
  let rank: SQL | undefined
  if (q) {
    const norm = q.toLowerCase()
    const tsq = sql`(websearch_to_tsquery('simple', ${q}) || websearch_to_tsquery('german', ${q}) || websearch_to_tsquery('english', ${q}))`
    filters.push(
      sql`(${recipes.searchVector} @@ ${tsq} or ${recipes.searchText} ilike ${'%' + norm.replace(/[%_\\]/g, '\\$&') + '%'} or ${recipes.searchText} % ${norm})`,
    )
    rank = sql`ts_rank_cd(${recipes.searchVector}, ${tsq}) * 2 + similarity(${recipes.searchText}, ${norm})`
  }
  if (query.cookbookId) {
    filters.push(
      sql`exists(select 1 from cookbook_recipes cr where cr.recipe_id = "recipes"."id" and cr.cookbook_id = ${query.cookbookId})`,
    )
  }
  if (query.category)
    filters.push(
      sql`exists(select 1 from recipe_categories rc where rc.recipe_id = "recipes"."id" and rc.category_id = ${query.category})`,
    )
  if (query.tags?.length)
    filters.push(sql`${recipes.tags} @> ${query.tags.map((t) => t.toLowerCase())}::text[]`)
  if (query.equipment?.length)
    filters.push(sql`${recipes.equipmentKeys} && ${query.equipment}::text[]`)
  if (query.maxTotalMinutes)
    filters.push(sql`${recipes.totalTimeMinutes} <= ${query.maxTotalMinutes}`)
  if (query.status) filters.push(eq(recipes.status, query.status))
  if (query.needsReview !== undefined) filters.push(eq(recipes.needsReview, query.needsReview))
  if (query.favorites) filters.push(eq(recipeUserData.favorite, true))
  if (query.opened) filters.push(sql`${recipeUserData.lastOpenedAt} is not null`)
  if (query.minRating) filters.push(sql`${recipeUserData.rating} >= ${query.minRating}`)

  const order =
    rank && (!query.sort || query.sort === 'updated')
      ? [desc(rank), desc(recipes.updatedAt)]
      : query.sort === 'title'
        ? [asc(sql`lower(${recipes.title})`), asc(recipes.id)]
        : query.sort === 'created'
          ? [desc(recipes.createdAt), desc(recipes.id)]
          : query.sort === 'opened'
            ? [sql`${recipeUserData.lastOpenedAt} desc nulls last`, desc(recipes.updatedAt)]
            : [desc(recipes.updatedAt), desc(recipes.id)]

  const rows = await db
    .select({
      id: recipes.id,
      title: recipes.title,
      description: recipes.description,
      status: recipes.status,
      needsReview: recipes.needsReview,
      totalTimeMinutes: recipes.totalTimeMinutes,
      yieldAmount: recipes.yieldAmount,
      yieldUnit: recipes.yieldUnit,
      difficulty: recipes.difficulty,
      tags: recipes.tags,
      ownerId: recipes.ownerId,
      updatedAt: recipes.updatedAt,
      favorite: sql<boolean>`coalesce(${recipeUserData.favorite}, false)`,
      rating: recipeUserData.rating,
      coverMediaId: sql<
        string | null
      >`(select rm.media_id from recipe_media rm where rm.recipe_id = "recipes"."id" and rm.role = 'cover' limit 1)`,
    })
    .from(recipes)
    .leftJoin(
      recipeUserData,
      and(eq(recipeUserData.recipeId, recipes.id), eq(recipeUserData.userId, actor.userId)),
    )
    .where(and(...filters))
    .orderBy(...order)
    .limit(limit + 1)
    .offset(offset)

  const items: RecipeSummary[] = rows
    .slice(0, limit)
    .map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() }))
  return { items, nextCursor: rows.length > limit ? encodeCursor(offset + limit) : null }
}

// -------------------------------------------------------- private user data

export interface RecipeUserDataPatch {
  favorite?: boolean
  rating?: number | null
  personalNote?: string | null
  opened?: boolean
  cooked?: boolean
  preferredServings?: number | null
  preferredVariantId?: string | null
}

/** Favorites, ratings and notes are private to the actor, even in shared cookbooks. */
export async function updateRecipeUserData(
  actor: ActorContext,
  recipeId: string,
  patch: RecipeUserDataPatch,
) {
  requireScope(actor, 'recipes:read')
  await requireRecipe(useDb(), actor, recipeId, canWriteRecipeUserData)
  const now = new Date()
  const set: Partial<typeof recipeUserData.$inferInsert> = { updatedAt: now }
  if (patch.favorite !== undefined) {
    set.favorite = patch.favorite
    set.favoritedAt = patch.favorite ? now : null
  }
  if (patch.rating !== undefined) set.rating = patch.rating
  if (patch.personalNote !== undefined) set.personalNote = patch.personalNote
  if (patch.opened) set.lastOpenedAt = now
  if (patch.cooked) set.lastCookedAt = now
  if (patch.preferredServings !== undefined) set.preferredServings = patch.preferredServings
  if (patch.preferredVariantId !== undefined) set.preferredVariantId = patch.preferredVariantId
  const [row] = await useDb()
    .insert(recipeUserData)
    .values({ userId: actor.userId, recipeId, ...set, cookCount: patch.cooked ? 1 : 0 })
    .onConflictDoUpdate({
      target: [recipeUserData.userId, recipeUserData.recipeId],
      set: { ...set, ...(patch.cooked ? { cookCount: sql`${recipeUserData.cookCount} + 1` } : {}) },
    })
    .returning()
  return toUserData(row!)
}

export async function getRecipeUserData(actor: ActorContext, recipeId: string) {
  requireScope(actor, 'recipes:read')
  await requireRecipe(useDb(), actor, recipeId)
  const [row] = await useDb()
    .select()
    .from(recipeUserData)
    .where(and(eq(recipeUserData.userId, actor.userId), eq(recipeUserData.recipeId, recipeId)))
  return row
    ? toUserData(row)
    : {
        favorite: false,
        rating: null,
        personalNote: null,
        lastOpenedAt: null,
        lastCookedAt: null,
        cookCount: 0,
        preferredServings: null,
        preferredVariantId: null,
      }
}

function toUserData(r: typeof recipeUserData.$inferSelect) {
  return {
    favorite: r.favorite,
    rating: r.rating,
    personalNote: r.personalNote,
    lastOpenedAt: r.lastOpenedAt?.toISOString() ?? null,
    lastCookedAt: r.lastCookedAt?.toISOString() ?? null,
    cookCount: r.cookCount,
    preferredServings: r.preferredServings,
    preferredVariantId: r.preferredVariantId,
  }
}

// ---------------------------------------------------------- cookbook links

/** A recipe can live in many cookbooks without being duplicated. */
export async function addRecipeToCookbook(
  actor: ActorContext,
  recipeId: string,
  cookbookId: string,
  chapterId?: string | null,
) {
  requireScope(actor, 'cookbooks:write')
  await withTx(async (tx) => {
    const access = await requireRecipe(tx, actor, recipeId)
    // Re-sharing someone else's recipe requires edit rights on it (viewers duplicate first).
    if (!access.isOwner && !canEditRecipe(access))
      throw forbidden('Duplicate the recipe first to add it to your cookbooks')
    await addToCookbookTx(tx, actor, recipeId, cookbookId, chapterId)
  })
  await recordAudit({
    action: 'cookbook.recipe.add',
    result: 'success',
    actorUserId: actor.userId,
    targetType: 'recipe',
    targetId: recipeId,
    cookbookId,
    requestId: actor.requestId,
  })
}

export async function removeRecipeFromCookbook(
  actor: ActorContext,
  recipeId: string,
  cookbookId: string,
) {
  requireScope(actor, 'cookbooks:write')
  const db = useDb()
  const access = await loadCookbookAccess(db, actor, cookbookId)
  if (!access || !canViewCookbook(access)) throw notFound('Cookbook')
  const recipe = await loadRecipeAccess(db, actor, recipeId)
  const ownRecipeAsMember = recipe?.isOwner && access.role !== null
  if (!canEditCookbook(access) && !ownRecipeAsMember) throw forbidden()
  const removed = await db
    .delete(cookbookRecipes)
    .where(and(eq(cookbookRecipes.cookbookId, cookbookId), eq(cookbookRecipes.recipeId, recipeId)))
    .returning({ recipeId: cookbookRecipes.recipeId })
  if (!removed.length) throw notFound('Recipe')
  await db.update(cookbooks).set({ updatedAt: new Date() }).where(eq(cookbooks.id, cookbookId))
  await recordAudit({
    action: 'cookbook.recipe.remove',
    result: 'success',
    actorUserId: actor.userId,
    targetType: 'recipe',
    targetId: recipeId,
    cookbookId,
    requestId: actor.requestId,
  })
}

/** Recipes of a cookbook in their manual order (filtered by what the actor may see). */
export async function listCookbookRecipes(actor: ActorContext, cookbookId: string) {
  requireScope(actor, 'cookbooks:read')
  const db = useDb()
  const access = await loadCookbookAccess(db, actor, cookbookId)
  if (!access || !canViewCookbook(access)) throw notFound('Cookbook')
  const rows = await db
    .select({
      id: recipes.id,
      title: recipes.title,
      description: recipes.description,
      status: recipes.status,
      needsReview: recipes.needsReview,
      totalTimeMinutes: recipes.totalTimeMinutes,
      yieldAmount: recipes.yieldAmount,
      yieldUnit: recipes.yieldUnit,
      difficulty: recipes.difficulty,
      tags: recipes.tags,
      ownerId: recipes.ownerId,
      updatedAt: recipes.updatedAt,
      chapterId: cookbookRecipes.chapterId,
      sortKey: cookbookRecipes.sortKey,
      favorite: sql<boolean>`coalesce(${recipeUserData.favorite}, false)`,
      rating: recipeUserData.rating,
      coverMediaId: sql<
        string | null
      >`(select rm.media_id from recipe_media rm where rm.recipe_id = "recipes"."id" and rm.role = 'cover' limit 1)`,
    })
    .from(cookbookRecipes)
    .innerJoin(recipes, eq(recipes.id, cookbookRecipes.recipeId))
    .leftJoin(
      recipeUserData,
      and(eq(recipeUserData.recipeId, recipes.id), eq(recipeUserData.userId, actor.userId)),
    )
    .where(and(eq(cookbookRecipes.cookbookId, cookbookId), visibleRecipesSql(actor)))
    .orderBy(sql`${cookbookRecipes.sortKey} collate "C"`)
  return rows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() }))
}

/** Cookbooks (visible to the actor) that contain the recipe. */
export async function listRecipeCookbooks(actor: ActorContext, recipeId: string) {
  requireScope(actor, 'recipes:read')
  const db = useDb()
  await requireRecipe(db, actor, recipeId)
  const rows = await db
    .select({ id: cookbooks.id, title: cookbooks.title })
    .from(cookbookRecipes)
    .innerJoin(cookbooks, eq(cookbooks.id, cookbookRecipes.cookbookId))
    .where(and(eq(cookbookRecipes.recipeId, recipeId), isNull(cookbooks.deletedAt)))
  const visible = []
  for (const row of rows) {
    const access = await loadCookbookAccess(db, actor, row.id)
    if (access && canViewCookbook(access)) visible.push(row)
  }
  return visible
}

export { conflict }
