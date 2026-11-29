import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDb } from '../../server/db/client'
import {
  addMember,
  createCookbook,
  deleteCookbook,
  getCookbook,
  listCookbooks,
  listMembers,
  removeMember,
  updateCookbook,
  updateMemberRole,
} from '../../server/domain/cookbooks/cookbook.service'
import { setupTestDatabase } from './helpers/app'
import { createActor } from './helpers/users'

type Actor = Awaited<ReturnType<typeof createActor>>

describe('cookbooks and sharing', () => {
  let owner: Actor, editor: Actor, viewer: Actor, stranger: Actor, admin: Actor
  let cookbookId: string

  beforeAll(async () => {
    await setupTestDatabase()
    owner = await createActor('Olivia')
    editor = await createActor('Emil')
    viewer = await createActor('Vera')
    stranger = await createActor('Stan')
    admin = await createActor('Admin', { role: 'admin' })
  })
  afterAll(async () => {
    await closeDb()
  })

  it('creates a personal cookbook owned by the creator', async () => {
    const cb = await createCookbook(owner, { title: 'Familienrezepte', subtitle: 'seit 1987' })
    cookbookId = cb.id
    expect(cb).toMatchObject({
      title: 'Familienrezepte',
      subtitle: 'seit 1987',
      role: 'owner',
      shared: false,
      memberCount: 1,
      recipeCount: 0,
      permissions: { edit: true, manageMembers: true, delete: true, leave: false },
    })
    expect((await listCookbooks(owner)).map((c) => c.id)).toContain(cookbookId)
  })

  it('hides private cookbooks from strangers and admins (404, not 403)', async () => {
    for (const actor of [stranger, admin]) {
      await expect(getCookbook(actor, cookbookId)).rejects.toMatchObject({ code: 'NOT_FOUND' })
      await expect(updateCookbook(actor, cookbookId, { title: 'x' })).rejects.toMatchObject({
        code: 'NOT_FOUND',
      })
      expect(await listCookbooks(actor)).toEqual([])
    }
  })

  it('shares the cookbook with an editor and a viewer', async () => {
    await addMember(owner, cookbookId, { identifier: editor.email.toUpperCase(), role: 'editor' })
    const members = await addMember(owner, cookbookId, { identifier: viewer.email, role: 'viewer' })
    expect(members.map((m) => [m.displayName, m.role])).toEqual([
      ['Olivia', 'owner'],
      ['Emil', 'editor'],
      ['Vera', 'viewer'],
    ])
    const asEditor = await getCookbook(editor, cookbookId)
    expect(asEditor).toMatchObject({ role: 'editor', shared: true, memberCount: 3 })
    expect(asEditor.permissions).toEqual({
      edit: true,
      manageMembers: false,
      delete: false,
      leave: true,
    })
  })

  it('rejects duplicate members and unknown users', async () => {
    await expect(
      addMember(owner, cookbookId, { identifier: editor.email, role: 'viewer' }),
    ).rejects.toMatchObject({ code: 'CONFLICT' })
    await expect(
      addMember(owner, cookbookId, { identifier: 'nobody@mise.test', role: 'viewer' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('enforces roles for editing, members and visibility', async () => {
    await expect(updateCookbook(editor, cookbookId, { subtitle: 'neu' })).resolves.toMatchObject({
      subtitle: 'neu',
    })
    await expect(updateCookbook(viewer, cookbookId, { title: 'x' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(
      updateCookbook(editor, cookbookId, { visibility: 'instance' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      addMember(editor, cookbookId, { identifier: stranger.email, role: 'viewer' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(deleteCookbook(editor, cookbookId)).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('lets the owner change roles and members leave', async () => {
    await updateMemberRole(owner, cookbookId, viewer.userId, 'editor')
    expect((await getCookbook(viewer, cookbookId)).role).toBe('editor')
    await removeMember(viewer, cookbookId, viewer.userId)
    await expect(getCookbook(viewer, cookbookId)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(removeMember(owner, cookbookId, owner.userId)).rejects.toMatchObject({
      code: 'CONFLICT',
    })
    expect((await listMembers(owner, cookbookId)).length).toBe(2)
  })

  it('requires the right scopes for token-based actors', async () => {
    const readOnly = { ...owner, scopes: new Set(['cookbooks:read'] as const) }
    await expect(getCookbook(readOnly, cookbookId)).resolves.toBeDefined()
    await expect(createCookbook(readOnly, { title: 'Nope' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })

  it('soft-deletes for everyone', async () => {
    await deleteCookbook(owner, cookbookId)
    await expect(getCookbook(owner, cookbookId)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(getCookbook(editor, cookbookId)).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })
})
