import { and, asc, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import type {
  AddMemberInput,
  CookbookDetail,
  CookbookInput,
  CookbookMember,
  CookbookPatch,
  CookbookSummary,
} from '#shared/schemas/cookbook'
import { useDb, withTx } from '../../db/client'
import { cookbookMembers, cookbookRecipes, cookbooks, users } from '../../db/schema'
import { requireScope, type ActorContext } from '../../permissions/actor'
import {
  canChangeCookbookVisibility,
  canDeleteCookbook,
  canEditCookbook,
  canLeaveCookbook,
  canManageCookbookMembers,
  canViewCookbook,
  cookbookPermissions,
  loadCookbookAccess,
  type CookbookAccess,
} from '../../permissions/cookbook'
import { recordAudit } from '../audit/audit'
import { conflict, DomainError, forbidden, notFound, validationError } from '../errors'
import { canAttachMedia } from '../media/media.service'

const coverNotAccessible = () =>
  validationError([
    {
      path: ['coverMediaId'],
      code: 'media_not_accessible',
      message: 'Upload the cover image first (POST /api/v1/media, kind cookbook_cover)',
    },
  ])

/** Not visible → 404 (no existence leak). Visible but not permitted → 403. */
async function requireCookbook(
  actor: ActorContext,
  cookbookId: string,
  check?: (a: CookbookAccess) => boolean,
): Promise<CookbookAccess> {
  const access = await loadCookbookAccess(useDb(), actor, cookbookId)
  if (!access || !canViewCookbook(access)) throw notFound('Cookbook')
  if (check && !check(access)) throw forbidden()
  return access
}

const memberCount = sql<number>`(select count(*)::int from ${cookbookMembers} m where m.cookbook_id = ${cookbooks.id})`
const recipeCount = sql<number>`(select count(*)::int from ${cookbookRecipes} cr where cr.cookbook_id = ${cookbooks.id})`

function toSummary(row: {
  id: string
  title: string
  subtitle: string | null
  coverMediaId: string | null
  coverStyle: CookbookSummary['coverStyle']
  visibility: 'members' | 'instance'
  role: CookbookSummary['role']
  memberCount: number
  recipeCount: number
  updatedAt: Date
}): CookbookSummary {
  return {
    ...row,
    coverStyle: row.coverStyle ?? null,
    shared: row.memberCount > 1 || row.visibility === 'instance',
    updatedAt: row.updatedAt.toISOString(),
  }
}

/** Cookbooks the actor is a member of (owned and shared). */
export async function listCookbooks(actor: ActorContext): Promise<CookbookSummary[]> {
  requireScope(actor, 'cookbooks:read')
  const rows = await useDb()
    .select({
      id: cookbooks.id,
      title: cookbooks.title,
      subtitle: cookbooks.subtitle,
      coverMediaId: cookbooks.coverMediaId,
      coverStyle: cookbooks.coverStyle,
      visibility: cookbooks.visibility,
      role: cookbookMembers.role,
      memberCount,
      recipeCount,
      updatedAt: cookbooks.updatedAt,
    })
    .from(cookbooks)
    .innerJoin(
      cookbookMembers,
      and(eq(cookbookMembers.cookbookId, cookbooks.id), eq(cookbookMembers.userId, actor.userId)),
    )
    .where(isNull(cookbooks.deletedAt))
    .orderBy(desc(cookbooks.updatedAt))
  return rows.map(toSummary)
}

export async function getCookbook(
  actor: ActorContext,
  cookbookId: string,
): Promise<CookbookDetail> {
  requireScope(actor, 'cookbooks:read')
  const access = await requireCookbook(actor, cookbookId)
  const [row] = await useDb()
    .select({
      id: cookbooks.id,
      title: cookbooks.title,
      subtitle: cookbooks.subtitle,
      description: cookbooks.description,
      language: cookbooks.language,
      ownerId: cookbooks.ownerId,
      coverMediaId: cookbooks.coverMediaId,
      coverStyle: cookbooks.coverStyle,
      visibility: cookbooks.visibility,
      memberCount,
      recipeCount,
      createdAt: cookbooks.createdAt,
      updatedAt: cookbooks.updatedAt,
    })
    .from(cookbooks)
    .where(eq(cookbooks.id, cookbookId))
  if (!row) throw notFound('Cookbook')
  return {
    ...toSummary({ ...row, role: access.role }),
    description: row.description,
    language: row.language,
    ownerId: row.ownerId,
    createdAt: row.createdAt.toISOString(),
    permissions: cookbookPermissions(access),
  }
}

export async function createCookbook(
  actor: ActorContext,
  input: CookbookInput,
): Promise<CookbookDetail> {
  requireScope(actor, 'cookbooks:write')
  const id = await withTx(async (tx) => {
    if (input.coverMediaId && !(await canAttachMedia(tx, actor, input.coverMediaId))) {
      throw coverNotAccessible()
    }
    const [created] = await tx
      .insert(cookbooks)
      .values({
        ownerId: actor.userId,
        title: input.title,
        subtitle: input.subtitle ?? null,
        description: input.description ?? null,
        coverStyle: input.coverStyle ?? null,
        coverMediaId: input.coverMediaId ?? null,
        language: input.language ?? null,
      })
      .returning({ id: cookbooks.id })
    await tx.insert(cookbookMembers).values({
      cookbookId: created!.id,
      userId: actor.userId,
      role: 'owner',
      addedBy: actor.userId,
    })
    return created!.id
  })
  await recordAudit({
    action: 'cookbook.create',
    result: 'success',
    actorUserId: actor.userId,
    targetType: 'cookbook',
    targetId: id,
    cookbookId: id,
    requestId: actor.requestId,
  })
  return getCookbook(actor, id)
}

export async function updateCookbook(
  actor: ActorContext,
  cookbookId: string,
  patch: CookbookPatch,
): Promise<CookbookDetail> {
  requireScope(actor, 'cookbooks:write')
  const access = await requireCookbook(actor, cookbookId, canEditCookbook)
  if (patch.visibility !== undefined && !canChangeCookbookVisibility(access)) {
    throw forbidden('Only the owner can change the visibility')
  }
  const values: Partial<typeof cookbooks.$inferInsert> = {}
  if (patch.title !== undefined) values.title = patch.title
  if (patch.subtitle !== undefined) values.subtitle = patch.subtitle ?? null
  if (patch.description !== undefined) values.description = patch.description ?? null
  if (patch.coverStyle !== undefined) values.coverStyle = patch.coverStyle ?? null
  if (patch.language !== undefined) values.language = patch.language ?? null
  if (patch.coverMediaId !== undefined) {
    if (patch.coverMediaId) {
      const [current] = await useDb()
        .select({ coverMediaId: cookbooks.coverMediaId })
        .from(cookbooks)
        .where(eq(cookbooks.id, cookbookId))
      if (!(await canAttachMedia(useDb(), actor, patch.coverMediaId, current?.coverMediaId))) {
        throw coverNotAccessible()
      }
    }
    values.coverMediaId = patch.coverMediaId ?? null
  }
  if (patch.visibility !== undefined) values.visibility = patch.visibility
  if (Object.keys(values).length) {
    await useDb()
      .update(cookbooks)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(cookbooks.id, cookbookId))
  }
  return getCookbook(actor, cookbookId)
}

/** Soft delete; recipes are not deleted – they belong to their owners. */
export async function deleteCookbook(actor: ActorContext, cookbookId: string) {
  requireScope(actor, 'cookbooks:write')
  await requireCookbook(actor, cookbookId, canDeleteCookbook)
  await useDb().update(cookbooks).set({ deletedAt: new Date() }).where(eq(cookbooks.id, cookbookId))
  await recordAudit({
    action: 'cookbook.delete',
    result: 'success',
    actorUserId: actor.userId,
    targetType: 'cookbook',
    targetId: cookbookId,
    cookbookId,
    requestId: actor.requestId,
  })
}

export async function listMembers(
  actor: ActorContext,
  cookbookId: string,
): Promise<CookbookMember[]> {
  requireScope(actor, 'cookbooks:read')
  const access = await requireCookbook(actor, cookbookId)
  if (!access.role) throw forbidden()
  const rows = await useDb()
    .select({
      userId: users.id,
      displayName: users.displayName,
      username: users.username,
      role: cookbookMembers.role,
      createdAt: cookbookMembers.createdAt,
    })
    .from(cookbookMembers)
    .innerJoin(users, eq(users.id, cookbookMembers.userId))
    .where(eq(cookbookMembers.cookbookId, cookbookId))
    .orderBy(
      sql`case ${cookbookMembers.role} when 'owner' then 0 when 'editor' then 1 else 2 end`,
      asc(users.displayName),
    )
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }))
}

export async function addMember(actor: ActorContext, cookbookId: string, input: AddMemberInput) {
  requireScope(actor, 'cookbooks:write')
  await requireCookbook(actor, cookbookId, canManageCookbookMembers)
  const identifier = input.identifier.trim().toLowerCase()
  const [target] = await useDb()
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        isNull(users.deletedAt),
        eq(users.status, 'active'),
        or(
          eq(sql`lower(${users.email})`, identifier),
          eq(sql`lower(${users.username})`, identifier),
        ),
      ),
    )
    .limit(1)
  if (!target) throw notFound('User')
  if (target.id === actor.userId) throw conflict('You are already the owner', 'self')

  const inserted = await useDb()
    .insert(cookbookMembers)
    .values({ cookbookId, userId: target.id, role: input.role, addedBy: actor.userId })
    .onConflictDoNothing()
    .returning({ userId: cookbookMembers.userId })
  if (!inserted.length) throw conflict('This person is already a member', 'already_member')

  await recordAudit({
    action: 'cookbook.member.add',
    result: 'success',
    actorUserId: actor.userId,
    targetType: 'user',
    targetId: target.id,
    cookbookId,
    requestId: actor.requestId,
    metadata: { role: input.role },
  })
  return listMembers(actor, cookbookId)
}

export async function updateMemberRole(
  actor: ActorContext,
  cookbookId: string,
  userId: string,
  role: 'editor' | 'viewer',
) {
  requireScope(actor, 'cookbooks:write')
  await requireCookbook(actor, cookbookId, canManageCookbookMembers)
  const updated = await useDb()
    .update(cookbookMembers)
    .set({ role })
    .where(
      and(
        eq(cookbookMembers.cookbookId, cookbookId),
        eq(cookbookMembers.userId, userId),
        inArray(cookbookMembers.role, ['editor', 'viewer']),
      ),
    )
    .returning({ userId: cookbookMembers.userId })
  if (!updated.length) throw notFound('Member')
  await recordAudit({
    action: 'cookbook.member.role',
    result: 'success',
    actorUserId: actor.userId,
    targetType: 'user',
    targetId: userId,
    cookbookId,
    requestId: actor.requestId,
    metadata: { role },
  })
  return listMembers(actor, cookbookId)
}

/** Owners remove members; members may remove themselves (leave). The owner cannot be removed. */
export async function removeMember(actor: ActorContext, cookbookId: string, userId: string) {
  requireScope(actor, 'cookbooks:write')
  const access = await requireCookbook(actor, cookbookId)
  const self = userId === actor.userId
  if (self ? !canLeaveCookbook(access) : !canManageCookbookMembers(access)) {
    throw self
      ? new DomainError('CONFLICT', 'The owner cannot leave their own cookbook', {
          reason: 'owner_cannot_leave',
        })
      : forbidden()
  }
  const removed = await useDb()
    .delete(cookbookMembers)
    .where(
      and(
        eq(cookbookMembers.cookbookId, cookbookId),
        eq(cookbookMembers.userId, userId),
        inArray(cookbookMembers.role, ['editor', 'viewer']),
      ),
    )
    .returning({ userId: cookbookMembers.userId })
  if (!removed.length) throw notFound('Member')
  await recordAudit({
    action: self ? 'cookbook.member.leave' : 'cookbook.member.remove',
    result: 'success',
    actorUserId: actor.userId,
    targetType: 'user',
    targetId: userId,
    cookbookId,
    requestId: actor.requestId,
  })
}
