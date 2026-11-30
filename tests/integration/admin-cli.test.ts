import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { runAdminCli } from '../../server/cli/admin'
import { closeDb } from '../../server/db/client'
import { login, register } from '../../server/domain/auth/auth.service'
import { validateSession } from '../../server/domain/auth/sessions'
import { meta, setupTestDatabase } from './helpers/app'

describe('admin CLI', () => {
  let sql: postgres.Sql
  const run = async (args: string[], stdin = '') => {
    const lines: string[] = []
    await runAdminCli(sql, args, { out: (l) => lines.push(l), readStdin: async () => stdin })
    return lines.join('\n')
  }

  beforeAll(async () => {
    const url = await setupTestDatabase()
    sql = postgres(url, { max: 1, onnotice: () => {} })
    await register(
      { displayName: 'Ada', email: 'ada@mise.test', password: 'original-password-1' },
      meta,
    )
  })
  afterAll(async () => {
    await sql.end()
    await closeDb()
  })

  it('lists accounts', async () => {
    expect(await run(['list-users', '--admins'])).toContain('Ada <ada@mise.test> (admin, active)')
  })

  it('resets a password, signs out all sessions and forces a change', async () => {
    const { session } = await login(
      { identifier: 'ada@mise.test', password: 'original-password-1' },
      meta,
    )
    expect(await validateSession(session.token)).not.toBeNull()

    const output = await run(['reset-password', 'ADA@mise.test'])
    const password = /New password: (\S+)/.exec(output)![1]!
    expect(output).toContain('must choose a new password')
    expect(await validateSession(session.token)).toBeNull()
    await expect(
      login({ identifier: 'ada@mise.test', password: 'original-password-1' }, meta),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })

    const fresh = await login({ identifier: 'ada@mise.test', password }, meta)
    expect((await validateSession(fresh.session.token))?.mustChangePassword).toBe(true)

    const [event] =
      await sql`select action, actor_type from audit_events where action = 'admin_cli.password_reset'`
    expect(event).toMatchObject({ actor_type: 'system' })
  })

  it('accepts a password from stdin without printing it', async () => {
    const output = await run(
      ['reset-password', 'ada@mise.test', '--password-stdin', '--no-force-change'],
      'chosen-by-admin-123\n',
    )
    expect(output).not.toContain('chosen-by-admin-123')
    const { session } = await login(
      { identifier: 'ada@mise.test', password: 'chosen-by-admin-123' },
      meta,
    )
    expect((await validateSession(session.token))?.mustChangePassword).toBe(false)
    await expect(
      run(['reset-password', 'ada@mise.test', '--password-stdin'], 'short'),
    ).rejects.toThrow(/10 to 256/)
  })

  it('protects the last administrator', async () => {
    await expect(run(['set-role', 'ada@mise.test', 'user'])).rejects.toThrow(
      /last active administrator/,
    )
    await expect(run(['set-status', 'ada@mise.test', 'disabled'])).rejects.toThrow(
      /last active administrator/,
    )
  })

  it('changes roles and status of other accounts', async () => {
    await sql`insert into users (id, display_name, username, role) values (gen_random_uuid(), 'Bob', 'bob', 'user')`
    expect(await run(['set-role', 'bob', 'admin'])).toContain('Bob is now admin')
    expect(await run(['set-status', 'bob', 'disabled'])).toContain('Bob is now disabled')
    // A disabled administrator does not count: Ada is still the last active one.
    await expect(run(['set-role', 'ada@mise.test', 'user'])).rejects.toThrow(/last active/)
    expect(await run(['set-status', 'bob', 'active'])).toContain('Bob is now active')
    expect(await run(['set-role', 'ada@mise.test', 'user'])).toContain('Ada is now user')
  })

  it('reports unknown accounts and commands', async () => {
    await expect(run(['reset-password', 'nobody'])).rejects.toThrow(/No account found/)
    await expect(run(['frobnicate'])).rejects.toThrow(/Unknown command/)
  })
})
