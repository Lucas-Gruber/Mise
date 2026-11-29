import { customType, doublePrecision, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { uuidv7 } from 'uuidv7'

/** Primary key: UUIDv7 generated in the application (no Postgres version dependency). */
export const id = () =>
  uuid('id')
    .primaryKey()
    .$defaultFn(() => uuidv7())

export const createdAt = () =>
  timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow()

export const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date())

export const tstz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' })

export const tsvector = customType<{ data: string }>({
  dataType: () => 'tsvector',
})

/** Structured quantity columns shared by ingredients, step references and shopping items. */
export const quantityColumns = () => ({
  qKind: text('q_kind').notNull().default('unspecified'),
  qValue: doublePrecision('q_value'),
  qMin: doublePrecision('q_min'),
  qMax: doublePrecision('q_max'),
  unit: text('unit'),
  unitText: text('unit_text'),
  displayText: text('display_text'),
})
