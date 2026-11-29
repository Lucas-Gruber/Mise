import postgres from 'postgres'

/** Integration tests need a disposable PostgreSQL database (default: local `mise_test`). */
export function testDatabaseUrl(): string {
  return process.env.TEST_DATABASE_URL ?? 'postgres://mise:mise@localhost:5432/mise_test'
}

/** Drops all Mise objects so every test file starts from an empty database. */
export async function resetDatabase(url: string) {
  const name = new URL(url).pathname.slice(1)
  if (!/test/i.test(name)) {
    throw new Error(`Refusing to reset non-test database "${name}"`)
  }
  const sql = postgres(url, { max: 1, onnotice: () => {} })
  try {
    await sql.unsafe(`
      drop schema if exists drizzle cascade;
      drop schema if exists public cascade;
      create schema public;
    `)
  } finally {
    await sql.end()
  }
}
