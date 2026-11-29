#!/usr/bin/env node
// Resets the disposable E2E database before the Playwright web server starts.
import postgres from 'postgres'

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is required')
const name = new URL(url).pathname.slice(1)
if (!/e2e|test/i.test(name)) throw new Error(`Refusing to reset non-test database "${name}"`)

const sql = postgres(url, { max: 1, onnotice: () => {} })
await sql.unsafe(
  'drop schema if exists drizzle cascade; drop schema if exists public cascade; create schema public;',
)
await sql.end()
console.log(`[e2e] reset database ${name}`)
