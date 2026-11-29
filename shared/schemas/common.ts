import { z } from 'zod'

/**
 * Shared building blocks for all API / MCP schemas. No `.transform` is used anywhere so that
 * `z.toJSONSchema()` works in both `input` and `output` mode.
 */

export const Uuid = z.uuid().describe('UUID of an existing entity.')
export type Uuid = z.infer<typeof Uuid>

/** Pattern of an agent-local reference key; a UUID also matches it. */
export const LOCAL_REF_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

/**
 * Reference to a child entity of the same recipe document: either the UUID of an existing child
 * or an agent-local key ("i1", "dough-flour") that is mapped to a UUID when saving.
 * A UUID also satisfies the pattern, so a single string schema covers both.
 */
export const LocalRef = z
  .string()
  .regex(LOCAL_REF_PATTERN, 'Expected a UUID or a local key matching [A-Za-z0-9_-]{1,64}')
  .describe(
    'Id of an entity inside this recipe document: the UUID of an existing entity, or a short ' +
      'local key you choose yourself (letters, digits, "_" and "-", max. 64 characters, e.g. ' +
      '"flour" or "s3"). Local keys must be unique per entity type and are replaced by UUIDs ' +
      'when the recipe is saved.',
  )
export type LocalRef = z.infer<typeof LocalRef>

export const PROVENANCE_STATUSES = ['confirmed', 'agent_added', 'estimated', 'unknown'] as const

export const ProvenanceStatus = z
  .enum(PROVENANCE_STATUSES)
  .describe(
    'confirmed = stated by the source or the user; agent_added = added by the agent without ' +
      'being in the source; estimated = derived or guessed (e.g. a time or amount not given ' +
      'explicitly); unknown = deliberately left empty because the source does not say.',
  )
export type ProvenanceStatus = z.infer<typeof ProvenanceStatus>

export const ProvenanceEntry = z.object({
  status: ProvenanceStatus,
  note: z.string().max(500).optional().describe('Short explanation, e.g. "Backzeit geschätzt".'),
})
export type ProvenanceEntry = z.infer<typeof ProvenanceEntry>

/** Field path relative to the entity, e.g. "quantity", "times.bake", "settings.temperature". */
export const ProvenancePath = z.string().regex(/^[A-Za-z0-9_.-]{1,200}$/)

export const MAX_PROVENANCE_ENTRIES = 200

export const ProvenanceMap = z
  .record(ProvenancePath, ProvenanceEntry)
  .refine((map) => Object.keys(map).length <= MAX_PROVENANCE_ENTRIES, {
    message: `At most ${MAX_PROVENANCE_ENTRIES} provenance entries`,
  })
  .describe(
    'Origin of individual fields of this entity, keyed by field path relative to the entity ' +
      '(e.g. "times.bake", "yield", "quantity", "settings.temperature"). A missing key means ' +
      '"confirmed". Only list fields that are not confirmed.',
  )
export type ProvenanceMap = z.infer<typeof ProvenanceMap>

export const MAX_MARKDOWN_LENGTH = 20_000

export const Markdown = z
  .string()
  .max(MAX_MARKDOWN_LENGTH)
  .describe('Safe Markdown: paragraphs, **bold**, *italic*, lists, links and headings.')
export type Markdown = z.infer<typeof Markdown>

/** ISO 8601 timestamp in UTC, e.g. "2026-11-29T12:00:00.000Z". */
export const Timestamp = z.iso.datetime()

export const Cursor = z
  .string()
  .min(1)
  .max(512)
  .describe('Opaque pagination cursor from `nextCursor` of the previous page.')
export type Cursor = z.infer<typeof Cursor>

export const DEFAULT_PAGE_SIZE = 25
export const MAX_PAGE_SIZE = 100

/** Keyset pagination query. `limit` is coerced because query strings arrive as text. */
export const PaginationQuery = z.object({
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
  cursor: Cursor.optional(),
})
export type PaginationQuery = z.output<typeof PaginationQuery>

/** Page envelope for list responses. */
export function pageOf<T extends z.ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    nextCursor: Cursor.nullable(),
  })
}
export type Page<T> = { items: T[]; nextCursor: string | null }

export const ApiIssue = z.object({
  path: z.array(z.union([z.string(), z.number()])),
  code: z.string(),
  message: z.string(),
})
export type ApiIssue = z.infer<typeof ApiIssue>

/** Consistent error body of REST and MCP: `{ error: { code, message, issues? } }`. */
export const ApiError = z.object({
  error: z.object({
    code: z.string().describe('Stable machine-readable code, e.g. "VALIDATION_FAILED".'),
    message: z.string().describe('Human-readable description.'),
    issues: z.array(ApiIssue).optional(),
    requestId: z.string().optional(),
  }),
})
export type ApiError = z.infer<typeof ApiError>
