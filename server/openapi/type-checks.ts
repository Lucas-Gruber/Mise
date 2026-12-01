/**
 * Compile-time guarantees that the OpenAPI response schemas describe what the services really
 * return (checked by `pnpm typecheck`; nothing here runs). A check fails when a returned value is
 * not assignable to the documented schema or a top-level field is returned but not documented.
 */
import type { z } from 'zod'
import type { AuthConfigInfo, SessionInfo } from '#shared/schemas/auth'
import type {
  CookbookChapter,
  CookbookDetail,
  CookbookMember,
  CookbookSummary,
} from '#shared/schemas/cookbook'
import type { MediaInfo } from '#shared/schemas/media'
import type { CategoryInfo } from '#shared/schemas/recipe-api'
import type { ShoppingItem, ShoppingListState, ShoppingListSummary } from '#shared/schemas/shopping'
import type { checkInvitation, InvitationInfo } from '../domain/auth/invitations'
import type { listIdentities } from '../domain/auth/oidc'
import type { listAuthorizedClients } from '../domain/oauth/oauth.service'
import type {
  getRecipeUserData,
  listCookbookRecipes,
  listRecipeCookbooks,
  listRecipes,
  RecipeSummary,
  RecipeWriteResult,
  getRecipe,
} from '../domain/recipes/recipe.service'
import type {
  addRecipesToShoppingList,
  listShoppingListMembers,
} from '../domain/shopping/shopping.service'
import type { ApiTokenInfo, createApiToken } from '../domain/tokens/api-tokens'
import type * as S from './schemas'

type Result<F extends (...args: never[]) => unknown> = Awaited<ReturnType<F>>
type Item<T> = T extends (infer I)[] ? I : never

/** `true` if every value of type A is valid per schema output B and A has no extra keys. */
type Documents<A, B> = [A] extends [B]
  ? [Exclude<keyof A, keyof B>] extends [never]
    ? true
    : { undocumentedKeys: Exclude<keyof A, keyof B> }
  : { notAssignable: A; documented: B }

type Out<T extends z.ZodType> = z.output<T>

/** Fails to compile unless `T` is `true`. */
const check = <T extends true>(_proof?: T) => _proof

check<Documents<SessionInfo, Out<typeof S.SessionResponse>>>()
check<Documents<AuthConfigInfo, Out<typeof S.AuthConfigResponse>>>()
check<Documents<Result<typeof checkInvitation>, Out<typeof S.InvitationCheckResponse>>>()
check<Documents<InvitationInfo, Out<typeof S.Invitation>>>()
check<Documents<ApiTokenInfo, Out<typeof S.ApiToken>>>()
check<Documents<Result<typeof createApiToken>, Out<typeof S.ApiTokenCreated>>>()
check<Documents<Item<Result<typeof listAuthorizedClients>>, Out<typeof S.AuthorizedClient>>>()
check<Documents<CookbookSummary, Out<typeof S.CookbookSummary>>>()
check<Documents<CookbookDetail, Out<typeof S.CookbookDetail>>>()
check<Documents<CookbookMember, Out<typeof S.CookbookMember>>>()
check<Documents<Result<typeof getRecipe>, Out<typeof S.RecipeResponse>>>()
check<Documents<RecipeWriteResult, Out<typeof S.RecipeWriteResult>>>()
check<Documents<RecipeSummary, Out<typeof S.RecipeSummary>>>()
check<Documents<Result<typeof listRecipes>, Out<typeof S.RecipePage>>>()
check<Documents<Item<Result<typeof listCookbookRecipes>>, Out<typeof S.CookbookRecipe>>>()
check<Documents<Item<Result<typeof listRecipeCookbooks>>, { id: string; title: string }>>()
check<Documents<Result<typeof getRecipeUserData>, Out<typeof S.RecipeUserData>>>()
check<Documents<MediaInfo, Out<typeof S.MediaInfo>>>()
check<Documents<ShoppingListSummary, Out<typeof S.ShoppingListSummary>>>()
check<Documents<ShoppingItem, Out<typeof S.ShoppingItem>>>()
check<Documents<ShoppingListState, Out<typeof S.ShoppingListState>>>()
check<Documents<Item<Result<typeof listShoppingListMembers>>, Out<typeof S.ShoppingMember>>>()
check<Documents<Result<typeof addRecipesToShoppingList>, Out<typeof S.AddRecipesResult>>>()
check<Documents<CookbookChapter, Out<typeof S.Chapter>>>()
check<Documents<Item<Result<typeof listIdentities>>, Out<typeof S.Identity>>>()
check<Documents<CategoryInfo, Out<typeof S.Category>>>()
