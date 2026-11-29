import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { useMiseConfig } from '../config'
import * as schema from './schema'

export type Database = PostgresJsDatabase<typeof schema>
export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]
export type DbOrTx = Database | Tx

let client: ReturnType<typeof postgres> | undefined
let db: Database | undefined

function sslOption(mode: string | undefined) {
  switch (mode) {
    case 'disable':
      return false
    case 'require':
      return 'require' as const
    case 'verify-full':
      return 'verify-full' as const
    case 'prefer':
      return 'prefer' as const
    default:
      return undefined // let the connection URL (?sslmode=) decide
  }
}

export function useDb(): Database {
  if (!db) {
    const config = useMiseConfig()
    client = postgres(config.databaseUrl, {
      max: config.databasePoolMax,
      ssl: sslOption(config.databaseSsl),
      connection: { statement_timeout: config.databaseStatementTimeoutMs },
      onnotice: () => {},
    })
    db = drizzle(client, { schema, casing: undefined })
  }
  return db
}

export async function closeDb() {
  await client?.end({ timeout: 5 })
  client = undefined
  db = undefined
}

export function withTx<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return useDb().transaction(fn)
}
