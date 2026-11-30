import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDb } from '../../server/db/client'
import { register } from '../../server/domain/auth/auth.service'
import {
  checkInvitation,
  createInvitation,
  listInvitations,
  revokeInvitation,
} from '../../server/domain/auth/invitations'
import type { ActorContext } from '../../server/permissions/actor'
import { meta, setupTestDatabase } from './helpers/app'

const actor = (userId: string, role: 'admin' | 'user'): ActorContext => ({
  userId,
  role,
  via: 'session',
  scopes: new Set(['*']),
  requestId: 'r',
})
const pw = 'invitation test password'

describe('server invitations (registration mode "invite")', () => {
  let admin: ActorContext

  beforeAll(async () => {
    await setupTestDatabase({ MISE_REGISTRATION: 'invite' })
    const { user } = await register(
      { displayName: 'Admin', email: 'admin@mise.test', password: pw },
      meta,
    )
    admin = actor(user.id, 'admin')
  })
  afterAll(async () => {
    await closeDb()
  })

  it('lets invited people register exactly once', async () => {
    const { token } = await createInvitation(admin, {})
    expect(await checkInvitation(token)).toEqual({ valid: true, email: null })
    const { user } = await register(
      { displayName: 'Gast', email: 'gast@mise.test', password: pw, invitationToken: token },
      meta,
    )
    expect(user.role).toBe('user')
    expect(await checkInvitation(token)).toEqual({ valid: false })
    await expect(
      register(
        { displayName: 'Zweiter', email: 'zwei@mise.test', password: pw, invitationToken: token },
        meta,
      ),
    ).rejects.toMatchObject({ code: 'REGISTRATION_CLOSED' })
  })

  it('binds invitations to an e-mail address and role', async () => {
    const { token } = await createInvitation(admin, { email: 'Chef@Mise.test', role: 'admin' })
    await expect(
      register(
        { displayName: 'X', email: 'other@mise.test', password: pw, invitationToken: token },
        meta,
      ),
    ).rejects.toMatchObject({ code: 'REGISTRATION_CLOSED' })
    const { user } = await register(
      { displayName: 'Chef', email: 'chef@mise.test', password: pw, invitationToken: token },
      meta,
    )
    expect(user.role).toBe('admin')
  })

  it('does not consume the invitation when registration fails', async () => {
    const { token } = await createInvitation(admin, {})
    await expect(
      register(
        { displayName: 'Dup', email: 'gast@mise.test', password: pw, invitationToken: token },
        meta,
      ),
    ).rejects.toMatchObject({ code: 'CONFLICT' })
    expect((await checkInvitation(token)).valid).toBe(true)
  })

  it('can be revoked and is managed by admins only', async () => {
    const { token, id } = await createInvitation(admin, {})
    expect((await listInvitations(admin)).map((i) => i.id)).toContain(id)
    await revokeInvitation(admin, id)
    expect((await checkInvitation(token)).valid).toBe(false)
    await expect(createInvitation(actor(admin.userId, 'user'), {})).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(createInvitation({ ...admin, via: 'api_token' }, {})).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })

  it('still rejects registration without invitation', async () => {
    await expect(
      register({ displayName: 'Nope', email: 'nope@mise.test', password: pw }, meta),
    ).rejects.toMatchObject({ code: 'REGISTRATION_CLOSED' })
  })
})
