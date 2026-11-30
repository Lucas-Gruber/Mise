import { z } from 'zod'

export const CookbookRole = z.enum(['owner', 'editor', 'viewer'])
export type CookbookRole = z.infer<typeof CookbookRole>

export const CookbookVisibility = z.enum(['members', 'instance'])

export const CoverStyle = z.object({
  palette: z.string().max(40).optional(),
  pattern: z.string().max(40).optional(),
  typography: z.enum(['serif', 'sans']).optional(),
})

export const CookbookInput = z.object({
  title: z.string().trim().min(1).max(120),
  subtitle: z.string().trim().max(160).nullish(),
  description: z.string().max(5000).nullish(),
  coverStyle: CoverStyle.nullish(),
  /** Uploaded image (POST /api/v1/media, kind cookbook_cover); null removes it. */
  coverMediaId: z.string().uuid().nullish(),
  language: z.string().max(20).nullish(),
})
export type CookbookInput = z.infer<typeof CookbookInput>

export const CookbookPatch = CookbookInput.partial().extend({
  visibility: CookbookVisibility.optional(),
})
export type CookbookPatch = z.infer<typeof CookbookPatch>

export const AddMemberInput = z.object({
  /** E-mail address or username of an existing account. */
  identifier: z.string().trim().min(1).max(254),
  role: z.enum(['editor', 'viewer']),
})
export type AddMemberInput = z.infer<typeof AddMemberInput>

export const UpdateMemberInput = z.object({ role: z.enum(['editor', 'viewer']) })

export interface CookbookSummary {
  id: string
  title: string
  subtitle: string | null
  coverMediaId: string | null
  coverStyle: z.infer<typeof CoverStyle> | null
  visibility: 'members' | 'instance'
  role: CookbookRole | null
  memberCount: number
  recipeCount: number
  shared: boolean
  updatedAt: string
}

export interface CookbookDetail extends CookbookSummary {
  description: string | null
  language: string | null
  ownerId: string
  createdAt: string
  permissions: {
    edit: boolean
    manageMembers: boolean
    delete: boolean
    leave: boolean
  }
}

export interface CookbookMember {
  userId: string
  displayName: string
  username: string | null
  role: CookbookRole
  createdAt: string
}

export const ChapterInput = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().max(2000).nullish(),
})

/** Position relative to a sibling: `after: null` = first, omitted = unchanged (or last). */
const Placement = {
  before: z.uuid().optional().describe('Place directly before this sibling.'),
  after: z.uuid().nullish().describe('Place directly after this sibling; null = first.'),
}

export const ChapterPatch = ChapterInput.partial().extend(Placement)
export type ChapterPatch = z.infer<typeof ChapterPatch>

/** Move a recipe inside a cookbook: to another chapter (null = no chapter) and/or position. */
export const CookbookRecipeMove = z.object({
  chapterId: z.uuid().nullish(),
  ...Placement,
})
export type CookbookRecipeMove = z.infer<typeof CookbookRecipeMove>

export interface CookbookChapter {
  id: string
  title: string
  description: string | null
  recipeCount: number
}
