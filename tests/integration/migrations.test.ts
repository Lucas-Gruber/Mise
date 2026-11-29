import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { runMigrations } from '../../server/db/migrate'
import { resetDatabase, testDatabaseUrl } from './helpers/db'

const url = testDatabaseUrl()
const silent = () => {}

describe('database migrations', () => {
  let sql: ReturnType<typeof postgres>

  beforeAll(async () => {
    await resetDatabase(url)
    sql = postgres(url, { max: 1, onnotice: silent })
  })

  afterAll(async () => {
    await sql.end()
  })

  it('applies cleanly when several replicas migrate concurrently', async () => {
    await Promise.all(
      Array.from({ length: 4 }, () => runMigrations({ url, lockTimeoutMs: 60_000, log: silent })),
    )
    const [{ count }] = await sql<{ count: number }[]>`
      select count(*)::int as count from drizzle.__drizzle_migrations`
    expect(count).toBeGreaterThanOrEqual(2)
    const tables = await sql<{ table_name: string }[]>`
      select table_name from information_schema.tables where table_schema = 'public'`
    expect(tables.map((t) => t.table_name)).toEqual(
      expect.arrayContaining(['users', 'recipes', 'cookbooks', 'shopping_list_items']),
    )
  })

  it('is idempotent on re-run', async () => {
    await expect(runMigrations({ url, log: silent })).resolves.toBeUndefined()
  })

  it('enforces structured quantity consistency', async () => {
    const [user] =
      await sql`insert into users (id, display_name) values (gen_random_uuid(), 'A') returning id`
    const [recipe] = await sql`
      insert into recipes (id, owner_id, title) values (gen_random_uuid(), ${user!.id}, 'R') returning id`
    const insert = (
      kind: string,
      value: number | null,
      min: number | null,
      max: number | null,
    ) => sql`
      insert into recipe_ingredients (id, recipe_id, position, name, name_key, q_kind, q_value, q_min, q_max)
      values (gen_random_uuid(), ${recipe!.id}, 0, 'Mehl', 'mehl', ${kind}, ${value}, ${min}, ${max})`

    await expect(insert('exact', 250, null, null)).resolves.toBeDefined()
    await expect(insert('range', null, 100, 150)).resolves.toBeDefined()
    await expect(insert('to_taste', null, null, null)).resolves.toBeDefined()
    await expect(insert('exact', null, null, null)).rejects.toThrow(/q_shape_ck/)
    await expect(insert('range', null, 200, 100)).rejects.toThrow(/q_shape_ck/)
    await expect(insert('exact', -1, null, null)).rejects.toThrow(/q_nonneg_ck/)
    await expect(insert('bogus', null, null, null)).rejects.toThrow(/q_kind_ck/)
  })

  it('prevents step references to ingredients of another recipe', async () => {
    const [user] =
      await sql`insert into users (id, display_name) values (gen_random_uuid(), 'B') returning id`
    const [r1] =
      await sql`insert into recipes (id, owner_id, title) values (gen_random_uuid(), ${user!.id}, 'R1') returning id`
    const [r2] =
      await sql`insert into recipes (id, owner_id, title) values (gen_random_uuid(), ${user!.id}, 'R2') returning id`
    const [ing] = await sql`
      insert into recipe_ingredients (id, recipe_id, position, name, name_key)
      values (gen_random_uuid(), ${r2!.id}, 0, 'Zucker', 'zucker') returning id`
    const [step] = await sql`
      insert into recipe_steps (id, recipe_id, position, body) values (gen_random_uuid(), ${r1!.id}, 0, 'Rühren') returning id`
    await expect(sql`
      insert into recipe_step_ingredients (id, recipe_id, step_id, ingredient_id, position)
      values (gen_random_uuid(), ${r1!.id}, ${step!.id}, ${ing!.id}, 0)`).rejects.toThrow(
      /recipe_step_ingredients_ingredient_fk/,
    )
  })

  it('allows only one owner per cookbook', async () => {
    const [a] =
      await sql`insert into users (id, display_name) values (gen_random_uuid(), 'C') returning id`
    const [b] =
      await sql`insert into users (id, display_name) values (gen_random_uuid(), 'D') returning id`
    const [cb] =
      await sql`insert into cookbooks (id, owner_id, title) values (gen_random_uuid(), ${a!.id}, 'K') returning id`
    await sql`insert into cookbook_members (cookbook_id, user_id, role) values (${cb!.id}, ${a!.id}, 'owner')`
    await expect(
      sql`insert into cookbook_members (cookbook_id, user_id, role) values (${cb!.id}, ${b!.id}, 'owner')`,
    ).rejects.toThrow(/cookbook_members_one_owner_uq/)
    await expect(
      sql`insert into cookbook_members (cookbook_id, user_id, role) values (${cb!.id}, ${b!.id}, 'editor')`,
    ).resolves.toBeDefined()
  })
})
