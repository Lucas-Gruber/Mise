/**
 * Mise administration CLI for emergencies (e.g. the only administrator forgot the password).
 * Works directly on the database; the Mise server does not need to be running.
 *
 *   node .output/server/admin.ts <command> …         (Docker / Kubernetes)
 *   pnpm admin <command> …                           (development)
 *
 * This file intentionally has no relative imports so it can run standalone next to the server
 * bundle (Node >= 22.18 strips types natively), like server/db/migrate.ts.
 */
import { randomBytes, randomUUID } from 'node:crypto'
import { hash } from '@node-rs/argon2'
import postgres from 'postgres'

/** Must match server/domain/auth/passwords.ts (checked by a unit test). */
export const ARGON2_OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const
export const PASSWORD_MIN_LENGTH = 10
export const PASSWORD_MAX_LENGTH = 256

const USAGE = `Mise admin CLI

Usage:
  admin.ts list-users [--admins]
  admin.ts reset-password <email|username> [--password-stdin] [--no-force-change]
  admin.ts set-role <email|username> <admin|user>
  admin.ts set-status <email|username> <active|disabled>

reset-password generates a random password and prints it once. The user must choose a new
password at the next sign-in (unless --no-force-change). All sessions of the user are revoked.
With --password-stdin the new password is read from standard input instead.

The database connection is configured like the server: DATABASE_URL, or DATABASE_HOST,
DATABASE_PORT, DATABASE_NAME, DATABASE_USER, DATABASE_PASSWORD and DATABASE_SSLMODE.`

export class CliError extends Error {}

type Sql = postgres.Sql

interface UserRow {
  id: string
  email: string | null
  username: string | null
  display_name: string
  role: 'admin' | 'user'
  status: 'active' | 'disabled' | 'pending'
}

export function databaseUrl(env: NodeJS.ProcessEnv): string {
  if (env.DATABASE_URL) return env.DATABASE_URL
  if (!env.DATABASE_HOST || !env.DATABASE_NAME || !env.DATABASE_USER) {
    throw new CliError('DATABASE_URL (or DATABASE_HOST, DATABASE_NAME, DATABASE_USER) is required')
  }
  const auth = env.DATABASE_PASSWORD
    ? `${encodeURIComponent(env.DATABASE_USER)}:${encodeURIComponent(env.DATABASE_PASSWORD)}`
    : encodeURIComponent(env.DATABASE_USER)
  const host = env.DATABASE_HOST.includes(':') ? `[${env.DATABASE_HOST}]` : env.DATABASE_HOST
  const url = new URL(
    `postgres://${auth}@${host}:${env.DATABASE_PORT || '5432'}/${encodeURIComponent(env.DATABASE_NAME)}`,
  )
  if (env.DATABASE_SSLMODE) url.searchParams.set('sslmode', env.DATABASE_SSLMODE)
  return url.toString()
}

/** 20 characters from an unambiguous alphabet (~115 bits of entropy). */
export function generatePassword(length = 20): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
  const bytes = randomBytes(length * 2)
  let out = ''
  for (let i = 0; out.length < length && i < bytes.length; i++) {
    // Rejection sampling avoids modulo bias.
    const b = bytes[i]!
    if (b < 256 - (256 % alphabet.length)) out += alphabet[b % alphabet.length]
  }
  return out.length === length ? out : generatePassword(length)
}

async function findUser(sql: Sql, identifier: string): Promise<UserRow> {
  const rows = await sql<UserRow[]>`
    select id, email, username, display_name, role, status from users
    where deleted_at is null and (lower(email) = lower(${identifier}) or lower(username) = lower(${identifier}))
    limit 2`
  if (rows.length === 0) throw new CliError(`No account found for "${identifier}"`)
  return rows[0]!
}

async function audit(sql: Sql, action: string, targetId: string, metadata: object = {}) {
  await sql`
    insert into audit_events (id, actor_type, action, result, target_type, target_id, metadata)
    values (${randomUUID()}, 'system', ${action}, 'success', 'user', ${targetId}, ${sql.json(metadata as never)})`
}

async function activeAdminCount(sql: Sql, except: string): Promise<number> {
  const [row] = await sql<{ n: number }[]>`
    select count(*)::int as n from users
    where role = 'admin' and status = 'active' and deleted_at is null and id <> ${except}`
  return row!.n
}

const describe = (u: UserRow) =>
  `${u.display_name} <${u.email ?? u.username ?? u.id}> (${u.role}, ${u.status})`

export interface CliIo {
  out: (line: string) => void
  readStdin: () => Promise<string>
}

export async function runAdminCli(sql: Sql, argv: string[], io: CliIo): Promise<void> {
  const [command, ...rest] = argv
  const flags = new Set(rest.filter((a) => a.startsWith('--')))
  const args = rest.filter((a) => !a.startsWith('--'))

  switch (command) {
    case 'list-users': {
      const rows = await sql<UserRow[]>`
        select id, email, username, display_name, role, status from users
        where deleted_at is null ${flags.has('--admins') ? sql`and role = 'admin'` : sql``}
        order by role, display_name`
      if (!rows.length) io.out('No accounts.')
      for (const u of rows) io.out(describe(u))
      return
    }

    case 'reset-password': {
      if (args.length !== 1) throw new CliError(USAGE)
      const user = await findUser(sql, args[0]!)
      let password: string
      if (flags.has('--password-stdin')) {
        password = (await io.readStdin()).replace(/\r?\n$/, '')
        if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
          throw new CliError(
            `The password must have ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters`,
          )
        }
      } else {
        password = generatePassword()
      }
      const mustChange = !flags.has('--no-force-change')
      const passwordHash = await hash(password, ARGON2_OPTIONS)
      await sql.begin(async (tx) => {
        await tx`
          insert into password_credentials (user_id, password_hash, must_change, changed_at)
          values (${user.id}, ${passwordHash}, ${mustChange}, now())
          on conflict (user_id) do update
            set password_hash = excluded.password_hash, must_change = excluded.must_change,
                changed_at = now()`
        await tx`delete from sessions where user_id = ${user.id}`
        await audit(tx as unknown as Sql, 'admin_cli.password_reset', user.id, { mustChange })
      })
      io.out(`Password reset for ${describe(user)}. All sessions were signed out.`)
      if (!flags.has('--password-stdin')) io.out(`New password: ${password}`)
      if (mustChange) io.out('The user must choose a new password at the next sign-in.')
      if (user.status !== 'active') {
        io.out(`Note: the account is ${user.status}; use set-status to activate it.`)
      }
      return
    }

    case 'set-role': {
      const [identifier, role] = args
      if (!identifier || (role !== 'admin' && role !== 'user')) throw new CliError(USAGE)
      const user = await findUser(sql, identifier)
      if (
        role === 'user' &&
        user.role === 'admin' &&
        (await activeAdminCount(sql, user.id)) === 0
      ) {
        throw new CliError('Refusing to remove the last active administrator')
      }
      await sql`update users set role = ${role}, updated_at = now() where id = ${user.id}`
      await audit(sql, 'admin_cli.set_role', user.id, { role })
      io.out(`${user.display_name} is now ${role}.`)
      return
    }

    case 'set-status': {
      const [identifier, status] = args
      if (!identifier || (status !== 'active' && status !== 'disabled')) throw new CliError(USAGE)
      const user = await findUser(sql, identifier)
      if (
        status === 'disabled' &&
        user.role === 'admin' &&
        (await activeAdminCount(sql, user.id)) === 0
      ) {
        throw new CliError('Refusing to disable the last active administrator')
      }
      await sql.begin(async (tx) => {
        await tx`update users set status = ${status}, updated_at = now() where id = ${user.id}`
        if (status === 'disabled') await tx`delete from sessions where user_id = ${user.id}`
        await audit(tx as unknown as Sql, 'admin_cli.set_status', user.id, { status })
      })
      io.out(`${user.display_name} is now ${status}.`)
      return
    }

    case undefined:
    case 'help':
    case '--help':
      io.out(USAGE)
      return

    default:
      throw new CliError(`Unknown command "${command}"\n\n${USAGE}`)
  }
}

// CLI entry point
const invokedDirectly = process.argv[1] && /admin\.(ts|mjs|js)$/.test(process.argv[1])
if (invokedDirectly) {
  const readStdin = async () => {
    const chunks: Buffer[] = []
    for await (const chunk of process.stdin) chunks.push(chunk as Buffer)
    return Buffer.concat(chunks).toString('utf8')
  }
  let sql: Sql | undefined
  try {
    const argv = process.argv.slice(2)
    if (argv.length === 0 || argv[0] === 'help' || argv[0] === '--help') {
      console.log(USAGE)
      process.exit(0)
    }
    sql = postgres(databaseUrl(process.env), { max: 1, onnotice: () => {} })
    await runAdminCli(sql, argv, { out: (l) => console.log(l), readStdin })
    await sql.end({ timeout: 5 })
    process.exit(0)
  } catch (error) {
    await sql?.end({ timeout: 5 }).catch(() => {})
    console.error(error instanceof CliError ? error.message : error)
    process.exit(1)
  }
}
