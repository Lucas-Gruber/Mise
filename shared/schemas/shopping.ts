import { z } from 'zod'
import { Quantity } from './quantity'

const Id = z.string().uuid()

export const ShoppingItemInput = z.object({
  /** Client-generated UUID (allows offline creation). */
  id: Id,
  name: z.string().trim().min(1).max(200),
  quantity: Quantity.optional(),
  category: z.string().max(40).nullish(),
  note: z.string().max(300).nullish(),
  checked: z.boolean().optional(),
  sortKey: z.string().max(100).optional(),
  /** Read an amount from the start of `name` ("2 l Milch" → 2 l + "Milch"), like the app's quick entry. */
  parse: z.boolean().optional(),
})
export type ShoppingItemInput = z.input<typeof ShoppingItemInput>

/** Offline-capable operations; applied in order, last writer wins per item. */
export const ShoppingOp = z.discriminatedUnion('type', [
  z.object({ type: z.literal('upsert'), item: ShoppingItemInput }),
  z.object({ type: z.literal('check'), id: Id, checked: z.boolean() }),
  z.object({ type: z.literal('delete'), id: Id }),
  z.object({ type: z.literal('clearChecked') }),
])
export type ShoppingOp = z.input<typeof ShoppingOp>

export const ShoppingOpsBody = z.object({
  ops: z.array(ShoppingOp).max(500),
  /** The client's last known change sequence; the response contains changes since then. */
  sinceSeq: z.number().int().min(0).optional(),
})

export const ShoppingListNameInput = z.object({ name: z.string().trim().min(1).max(80) })

export const ShoppingListStateQuery = z.object({
  /** Return only changes after this sequence number (incl. deletions). */
  sinceSeq: z.coerce.number().int().min(0).optional(),
})

export const ShoppingMemberInput = z.object({
  /** E-mail address or username of an existing account. */
  identifier: z.string().trim().min(1).max(254),
})

export const AddRecipeToListBody = z.object({
  recipeId: Id,
  /** Target yield: servings or pieces, depending on the recipe (default: its own yield). */
  servings: z.number().positive().max(10_000).optional(),
  variantId: Id.nullish(),
  includeOptional: z.boolean().optional(),
})

/** Several recipes at once; equal ingredients are added up. */
export const AddRecipesToListBody = z.object({
  recipes: z.array(AddRecipeToListBody).min(1).max(30),
})

/** POST /shopping-lists/:id/recipes accepts one recipe or `{ recipes: [...] }`. */
export const AddToListBody = z.union([AddRecipesToListBody, AddRecipeToListBody])

export interface AddRecipesResult {
  added: number
  merged: number
  skipped: number
  recipes: { recipeId: string; title: string; servings: number | null }[]
}

export interface ShoppingItem {
  id: string
  name: string
  quantity: z.output<typeof Quantity> | null
  category: string | null
  note: string | null
  checked: boolean
  sortKey: string
  sources: { recipeId: string | null; title: string }[]
  deleted: boolean
  changeSeq: number
}

export interface ShoppingListSummary {
  id: string
  name: string
  role: 'owner' | 'editor'
  shared: boolean
  openCount: number
  changeSeq: number
}

export interface ShoppingListState {
  list: ShoppingListSummary
  items: ShoppingItem[]
  /** Use as `sinceSeq` for the next sync. */
  changeSeq: number
  full: boolean
}
