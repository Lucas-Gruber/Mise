import { z } from 'zod'
import {
  ChangePasswordInput,
  CreateInvitationInput,
  LoginInput,
  RegisterInput,
} from '#shared/schemas/auth'
import {
  AddMemberInput,
  ChapterInput,
  ChapterPatch,
  CookbookInput,
  CookbookPatch,
  CookbookRecipeMove,
  UpdateMemberInput,
} from '#shared/schemas/cookbook'
import { MEDIA_RENDITIONS, MediaImportInput, MediaKind } from '#shared/schemas/media'
import {
  AddCookbookRecipeBody,
  CategoryInput,
  RecipeListQuery,
  RecipePatchBody,
  RecipeUserDataPatch,
  RecipeWriteBody,
} from '#shared/schemas/recipe-api'
import {
  AddToListBody,
  ShoppingListNameInput,
  ShoppingListStateQuery,
  ShoppingMemberInput,
  ShoppingOpsBody,
} from '#shared/schemas/shopping'
import { CreateApiTokenInput, OAuthConsentInput } from '#shared/schemas/tokens'
import type { Scope } from '../permissions/actor'
import * as S from './schemas'

/**
 * OpenAPI 3.1 description of the REST API, generated from the same Zod schemas that validate
 * requests. `tests/unit/openapi.test.ts` fails when a route exists without documentation (or the
 * other way round); `type-checks.ts` keeps the response schemas in line with the services.
 */

type Auth = 'public' | 'session' | 'admin' | Scope

interface Response {
  description: string
  schema?: z.ZodType
  /** Non-JSON body, e.g. image bytes. */
  binary?: string
}

export interface Operation {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete'
  path: string
  tag: string
  summary: string
  description?: string
  auth: Auth
  query?: z.ZodObject
  body?: z.ZodType | 'media-upload'
  /** Path parameters that are not UUIDs. */
  pathParams?: Record<string, z.ZodType>
  headers?: { name: string; description: string }[]
  responses: Record<number, Response>
  rateLimited?: boolean
  conflict?: boolean
}

const ok = { description: 'Success', schema: S.Ok }
const noContent: Response = { description: 'Done (no content)' }
const ops: Operation[] = []
const op = (o: Operation) => ops.push(o)

// ------------------------------------------------------------------ auth
op({
  method: 'get',
  path: '/api/v1/auth/config',
  tag: 'Auth',
  summary: 'Sign-in options of this server',
  auth: 'public',
  responses: { 200: { description: 'Configuration', schema: S.AuthConfigResponse } },
})
op({
  method: 'get',
  path: '/api/v1/auth/session',
  tag: 'Auth',
  summary: 'Current session',
  auth: 'public',
  responses: { 200: { description: 'Signed-in user or null', schema: S.SessionResponse } },
})
op({
  method: 'post',
  path: '/api/v1/auth/login',
  tag: 'Auth',
  summary: 'Sign in with e-mail/username and password',
  description: 'Sets the `mise_session` cookie.',
  auth: 'public',
  body: LoginInput,
  rateLimited: true,
  responses: { 200: ok },
})
op({
  method: 'post',
  path: '/api/v1/auth/logout',
  tag: 'Auth',
  summary: 'Sign out (revokes the session)',
  auth: 'public',
  responses: { 200: ok },
})
op({
  method: 'post',
  path: '/api/v1/auth/register',
  tag: 'Auth',
  summary: 'Create an account',
  description:
    'Depends on MISE_REGISTRATION (open, invite, closed). The first account becomes administrator.',
  auth: 'public',
  body: RegisterInput,
  rateLimited: true,
  responses: { 201: { description: 'Account created and signed in', schema: S.RegisterResponse } },
})
op({
  method: 'post',
  path: '/api/v1/auth/password',
  tag: 'Auth',
  summary: 'Change the password',
  description: 'Revokes all sessions and starts a new one for this device.',
  auth: 'session',
  body: ChangePasswordInput,
  rateLimited: true,
  responses: { 200: ok },
})
op({
  method: 'get',
  path: '/api/v1/auth/invitation',
  tag: 'Auth',
  summary: 'Check an invitation link',
  auth: 'public',
  query: z.object({ token: z.string().max(200) }),
  rateLimited: true,
  responses: { 200: { description: 'Validity', schema: S.InvitationCheckResponse } },
})

op({
  method: 'get',
  path: '/api/v1/auth/oidc/start',
  tag: 'Auth',
  summary: 'Start single sign-on (browser navigation)',
  description:
    'Redirects to the OpenID Connect provider (authorization code + PKCE). Errors redirect to ' +
    '`/login?error=oidc_<code>`.',
  auth: 'public',
  query: z.object({ next: z.string().max(500).optional() }),
  responses: { 302: { description: 'Redirect to the identity provider' } },
})
op({
  method: 'get',
  path: '/api/v1/auth/oidc/callback',
  tag: 'Auth',
  summary: 'Single sign-on callback (redirect URI)',
  description: 'Register `<public URL>/api/v1/auth/oidc/callback` as redirect URI at the provider.',
  auth: 'public',
  query: z.object({
    code: z.string().optional(),
    state: z.string().optional(),
    error: z.string().optional(),
  }),
  responses: { 302: { description: 'Redirect into the app (or to the login page on errors)' } },
})
op({
  method: 'get',
  path: '/api/v1/auth/oidc/link',
  tag: 'Auth',
  summary: 'Link a single sign-on identity to the signed-in account (browser navigation)',
  auth: 'session',
  responses: { 302: { description: 'Redirect to the identity provider' } },
})
op({
  method: 'get',
  path: '/api/v1/auth/identities',
  tag: 'Auth',
  summary: 'Single sign-on identities linked to your account',
  auth: 'session',
  responses: { 200: { description: 'Identities', schema: S.Lists.identities } },
})
op({
  method: 'delete',
  path: '/api/v1/auth/identities/{id}',
  tag: 'Auth',
  summary: 'Unlink an identity',
  description: 'Refused (409, `reason: last_sign_in_method`) if it is your only way to sign in.',
  auth: 'session',
  conflict: true,
  responses: { 204: noContent },
})

// ------------------------------------------------------------------ invitations
op({
  method: 'get',
  path: '/api/v1/invitations',
  tag: 'Invitations',
  summary: 'List open invitations',
  auth: 'admin',
  responses: { 200: { description: 'Invitations', schema: S.Lists.invitations } },
})
op({
  method: 'post',
  path: '/api/v1/invitations',
  tag: 'Invitations',
  summary: 'Create an invitation link',
  description: 'The token is returned only once.',
  auth: 'admin',
  body: CreateInvitationInput,
  responses: { 201: { description: 'Invitation', schema: S.InvitationCreated } },
})
op({
  method: 'delete',
  path: '/api/v1/invitations/{id}',
  tag: 'Invitations',
  summary: 'Revoke an invitation',
  auth: 'admin',
  responses: { 204: noContent },
})

// ------------------------------------------------------------------ cookbooks
op({
  method: 'get',
  path: '/api/v1/cookbooks',
  tag: 'Cookbooks',
  summary: 'Cookbooks visible to you',
  auth: 'cookbooks:read',
  responses: { 200: { description: 'Cookbooks', schema: S.Lists.cookbooks } },
})
op({
  method: 'post',
  path: '/api/v1/cookbooks',
  tag: 'Cookbooks',
  summary: 'Create a cookbook',
  auth: 'cookbooks:write',
  body: CookbookInput,
  responses: { 201: { description: 'Created', schema: S.CookbookDetail } },
})
op({
  method: 'get',
  path: '/api/v1/cookbooks/{id}',
  tag: 'Cookbooks',
  summary: 'Get a cookbook',
  auth: 'cookbooks:read',
  responses: { 200: { description: 'Cookbook', schema: S.CookbookDetail } },
})
op({
  method: 'patch',
  path: '/api/v1/cookbooks/{id}',
  tag: 'Cookbooks',
  summary: 'Update a cookbook',
  description: 'Owners and editors; only owners may change the visibility.',
  auth: 'cookbooks:write',
  body: CookbookPatch,
  responses: { 200: { description: 'Updated', schema: S.CookbookDetail } },
})
op({
  method: 'delete',
  path: '/api/v1/cookbooks/{id}',
  tag: 'Cookbooks',
  summary: 'Delete a cookbook (owner)',
  description: 'Recipes are not deleted; they belong to their owners.',
  auth: 'cookbooks:write',
  responses: { 204: noContent },
})
op({
  method: 'get',
  path: '/api/v1/cookbooks/{id}/members',
  tag: 'Cookbooks',
  summary: 'List members',
  auth: 'cookbooks:read',
  responses: { 200: { description: 'Members', schema: S.Lists.members } },
})
op({
  method: 'post',
  path: '/api/v1/cookbooks/{id}/members',
  tag: 'Cookbooks',
  summary: 'Share with an existing account (owner)',
  auth: 'cookbooks:write',
  body: AddMemberInput,
  responses: { 201: { description: 'Members after the change', schema: S.Lists.members } },
})
op({
  method: 'patch',
  path: '/api/v1/cookbooks/{id}/members/{userId}',
  tag: 'Cookbooks',
  summary: 'Change a member role (owner)',
  auth: 'cookbooks:write',
  body: UpdateMemberInput,
  responses: { 200: { description: 'Members after the change', schema: S.Lists.members } },
})
op({
  method: 'delete',
  path: '/api/v1/cookbooks/{id}/members/{userId}',
  tag: 'Cookbooks',
  summary: 'Remove a member or leave the cookbook',
  auth: 'cookbooks:write',
  responses: { 204: noContent },
})
op({
  method: 'get',
  path: '/api/v1/cookbooks/{id}/recipes',
  tag: 'Cookbooks',
  summary: 'Recipes in a cookbook',
  auth: 'cookbooks:read',
  responses: { 200: { description: 'Recipes', schema: S.Lists.cookbookRecipes } },
})
op({
  method: 'post',
  path: '/api/v1/cookbooks/{id}/recipes',
  tag: 'Cookbooks',
  summary: 'Add a recipe to a cookbook',
  description: 'A recipe can be in several cookbooks without being copied.',
  auth: 'cookbooks:write',
  body: AddCookbookRecipeBody,
  responses: { 201: ok },
})
op({
  method: 'delete',
  path: '/api/v1/cookbooks/{id}/recipes/{recipeId}',
  tag: 'Cookbooks',
  summary: 'Remove a recipe from a cookbook',
  auth: 'cookbooks:write',
  responses: { 204: noContent },
})

op({
  method: 'patch',
  path: '/api/v1/cookbooks/{id}/recipes/{recipeId}',
  tag: 'Cookbooks',
  summary: 'Move a recipe within the cookbook',
  description:
    '`chapterId` moves it to a chapter (null = no chapter); `before` / `after` (recipe ids of ' +
    'the same chapter, `after: null` = first) set the manual position.',
  auth: 'cookbooks:write',
  body: CookbookRecipeMove,
  responses: { 200: ok },
})
op({
  method: 'get',
  path: '/api/v1/cookbooks/{id}/chapters',
  tag: 'Cookbooks',
  summary: 'Chapters of a cookbook (in order)',
  auth: 'cookbooks:read',
  responses: { 200: { description: 'Chapters', schema: S.Lists.chapters } },
})
op({
  method: 'post',
  path: '/api/v1/cookbooks/{id}/chapters',
  tag: 'Cookbooks',
  summary: 'Add a chapter (at the end)',
  auth: 'cookbooks:write',
  body: ChapterInput,
  responses: { 201: { description: 'Chapter', schema: S.Chapter } },
})
op({
  method: 'patch',
  path: '/api/v1/cookbooks/{id}/chapters/{chapterId}',
  tag: 'Cookbooks',
  summary: 'Rename or move a chapter',
  description: '`before` / `after` = sibling chapter id; `after: null` moves it to the top.',
  auth: 'cookbooks:write',
  body: ChapterPatch,
  responses: { 200: { description: 'Chapter', schema: S.Chapter } },
})
op({
  method: 'delete',
  path: '/api/v1/cookbooks/{id}/chapters/{chapterId}',
  tag: 'Cookbooks',
  summary: 'Delete a chapter (its recipes stay in the cookbook)',
  auth: 'cookbooks:write',
  responses: { 204: noContent },
})

// ------------------------------------------------------------------ recipes
op({
  method: 'get',
  path: '/api/v1/recipes',
  tag: 'Recipes',
  summary: 'List and search recipes',
  description: 'Full-text and fuzzy search with filters; paginated with `cursor`.',
  auth: 'recipes:read',
  query: RecipeListQuery,
  responses: { 200: { description: 'Page of recipes', schema: S.RecipePage } },
})
op({
  method: 'post',
  path: '/api/v1/recipes',
  tag: 'Recipes',
  summary: 'Create a recipe',
  description:
    'Accepts the canonical recipe document (see `GET /api/v1/schemas/recipe`). Use an ' +
    '`Idempotency-Key` header or `options.idempotencyKey` for safe retries. Image URLs in ' +
    '`images[].url` are downloaded by the server.',
  auth: 'recipes:write',
  body: RecipeWriteBody,
  headers: [
    { name: 'Idempotency-Key', description: 'Repeating a request returns the same result.' },
  ],
  conflict: true,
  responses: {
    201: { description: 'Created', schema: S.RecipeWriteResult },
    200: {
      description: 'Skipped as duplicate (duplicatePolicy "skip")',
      schema: S.RecipeWriteResult,
    },
  },
})
op({
  method: 'get',
  path: '/api/v1/recipes/{id}',
  tag: 'Recipes',
  summary: 'Get a recipe document',
  auth: 'recipes:read',
  responses: { 200: { description: 'Recipe', schema: S.RecipeResponse } },
})
op({
  method: 'put',
  path: '/api/v1/recipes/{id}',
  tag: 'Recipes',
  summary: 'Replace a recipe',
  description: 'Send `options.expectedRevision` (the revision you read) to detect conflicts (409).',
  auth: 'recipes:write',
  body: RecipeWriteBody,
  conflict: true,
  responses: { 200: { description: 'Updated', schema: S.RecipeWriteResult } },
})
op({
  method: 'patch',
  path: '/api/v1/recipes/{id}',
  tag: 'Recipes',
  summary: 'Partially update a recipe',
  auth: 'recipes:write',
  body: RecipePatchBody,
  conflict: true,
  responses: { 200: { description: 'Updated', schema: S.RecipeWriteResult } },
})
op({
  method: 'delete',
  path: '/api/v1/recipes/{id}',
  tag: 'Recipes',
  summary: 'Delete a recipe (owner)',
  auth: 'recipes:write',
  responses: { 204: noContent },
})
op({
  method: 'post',
  path: '/api/v1/recipes/{id}/duplicate',
  tag: 'Recipes',
  summary: 'Duplicate a recipe into your own library',
  auth: 'recipes:write',
  responses: { 201: { description: 'Copy', schema: S.RecipeWriteResult } },
})
op({
  method: 'get',
  path: '/api/v1/recipes/{id}/cookbooks',
  tag: 'Recipes',
  summary: 'Cookbooks containing the recipe (visible to you)',
  auth: 'recipes:read',
  responses: { 200: { description: 'Cookbooks', schema: S.Lists.recipeCookbooks } },
})
op({
  method: 'get',
  path: '/api/v1/recipes/{id}/me',
  tag: 'Recipes',
  summary: 'Your private data for a recipe',
  description: 'Favorite, rating, personal note, history. Never visible to others.',
  auth: 'recipes:read',
  responses: { 200: { description: 'Private data', schema: S.RecipeUserData } },
})
op({
  method: 'patch',
  path: '/api/v1/recipes/{id}/me',
  tag: 'Recipes',
  summary: 'Update your private data for a recipe',
  auth: 'recipes:read',
  body: RecipeUserDataPatch,
  responses: { 200: { description: 'Private data', schema: S.RecipeUserData } },
})
op({
  method: 'get',
  path: '/api/v1/schemas/recipe',
  tag: 'Recipes',
  summary: 'JSON Schema of the recipe document',
  auth: 'public',
  responses: {
    200: { description: 'JSON Schema (draft 2020-12)', schema: z.record(z.string(), z.unknown()) },
  },
})

op({
  method: 'get',
  path: '/api/v1/categories',
  tag: 'Recipes',
  summary: 'Categories (built-in and your own)',
  description: 'Use `id` or `name` in `recipe.categories`, or `?category=<id>` to filter recipes.',
  auth: 'recipes:read',
  responses: { 200: { description: 'Categories', schema: S.Lists.categories } },
})
op({
  method: 'post',
  path: '/api/v1/categories',
  tag: 'Recipes',
  summary: 'Create an own category',
  auth: 'recipes:write',
  body: CategoryInput,
  conflict: true,
  responses: { 201: { description: 'Category', schema: S.Category } },
})
op({
  method: 'patch',
  path: '/api/v1/categories/{id}',
  tag: 'Recipes',
  summary: 'Rename an own category',
  auth: 'recipes:write',
  body: CategoryInput.partial(),
  conflict: true,
  responses: { 200: { description: 'Category', schema: S.Category } },
})
op({
  method: 'delete',
  path: '/api/v1/categories/{id}',
  tag: 'Recipes',
  summary: 'Delete an own category',
  auth: 'recipes:write',
  responses: { 204: noContent },
})

// ------------------------------------------------------------------ media
op({
  method: 'post',
  path: '/api/v1/media',
  tag: 'Media',
  summary: 'Upload an image',
  description:
    'JPEG, PNG, WebP, GIF or AVIF up to 15 MB. Re-encoded as WebP renditions without metadata. ' +
    'Use the returned id as `mediaId` in recipes or as `coverMediaId` of a cookbook.',
  auth: 'recipes:write',
  body: 'media-upload',
  rateLimited: true,
  responses: { 201: { description: 'Stored image', schema: S.MediaInfo } },
})
op({
  method: 'post',
  path: '/api/v1/media/import',
  tag: 'Media',
  summary: 'Import an image from a public URL',
  description: 'The server downloads the image; private network addresses are rejected.',
  auth: 'recipes:write',
  body: MediaImportInput,
  rateLimited: true,
  responses: { 201: { description: 'Stored image', schema: S.MediaInfo } },
})
op({
  method: 'get',
  path: '/api/v1/media/{id}/{rendition}',
  tag: 'Media',
  summary: 'Image bytes of one rendition',
  description:
    'Only for images you may see. May redirect (302) to a short-lived S3 URL when configured.',
  auth: 'recipes:read',
  pathParams: { rendition: z.enum(MEDIA_RENDITIONS) },
  responses: {
    200: { description: 'WebP image', binary: 'image/webp' },
    302: { description: 'Redirect to a presigned storage URL' },
    304: { description: 'Not modified (ETag)' },
  },
})

// ------------------------------------------------------------------ shopping
op({
  method: 'get',
  path: '/api/v1/shopping-lists',
  tag: 'Shopping',
  summary: 'Your shopping lists',
  description: 'Creates a default list on first use.',
  auth: 'shopping:write',
  responses: { 200: { description: 'Lists', schema: S.Lists.shoppingLists } },
})
op({
  method: 'post',
  path: '/api/v1/shopping-lists',
  tag: 'Shopping',
  summary: 'Create a shopping list',
  auth: 'shopping:write',
  body: ShoppingListNameInput,
  responses: { 201: { description: 'List', schema: S.ShoppingListSummary } },
})
op({
  method: 'get',
  path: '/api/v1/shopping-lists/{id}',
  tag: 'Shopping',
  summary: 'List state or changes since a sequence number',
  auth: 'shopping:write',
  query: ShoppingListStateQuery,
  responses: { 200: { description: 'State', schema: S.ShoppingListState } },
})
op({
  method: 'patch',
  path: '/api/v1/shopping-lists/{id}',
  tag: 'Shopping',
  summary: 'Rename a shopping list',
  auth: 'shopping:write',
  body: ShoppingListNameInput,
  responses: { 200: { description: 'List', schema: S.ShoppingListSummary } },
})
op({
  method: 'delete',
  path: '/api/v1/shopping-lists/{id}',
  tag: 'Shopping',
  summary: 'Delete a shopping list (owner)',
  auth: 'shopping:write',
  responses: { 204: noContent },
})
op({
  method: 'post',
  path: '/api/v1/shopping-lists/{id}/ops',
  tag: 'Shopping',
  summary: 'Apply offline-capable item operations',
  description: 'Operations are applied in order; last writer wins per item.',
  auth: 'shopping:write',
  body: ShoppingOpsBody,
  responses: { 200: { description: 'Changes since sinceSeq', schema: S.ShoppingListState } },
})
op({
  method: 'post',
  path: '/api/v1/shopping-lists/{id}/recipes',
  tag: 'Shopping',
  summary: 'Add the ingredients of one or several recipes',
  description:
    'Body: one recipe `{ recipeId, servings }` or several `{ recipes: [...] }` (max. 30). ' +
    '`servings` is the target yield – servings or pieces, depending on the recipe. Equal ' +
    'ingredients (same name, compatible unit such as g and kg) are added up, also with open ' +
    'entries already on the list.',
  auth: 'shopping:write',
  body: AddToListBody,
  responses: { 200: { description: 'What was added', schema: S.AddRecipesResult } },
})
op({
  method: 'get',
  path: '/api/v1/shopping-lists/{id}/members',
  tag: 'Shopping',
  summary: 'Members of a shopping list',
  auth: 'shopping:write',
  responses: { 200: { description: 'Members', schema: S.Lists.shoppingMembers } },
})
op({
  method: 'post',
  path: '/api/v1/shopping-lists/{id}/members',
  tag: 'Shopping',
  summary: 'Share a shopping list (owner)',
  auth: 'shopping:write',
  body: ShoppingMemberInput,
  responses: { 201: { description: 'Members', schema: S.Lists.shoppingMembers } },
})
op({
  method: 'delete',
  path: '/api/v1/shopping-lists/{id}/members/{userId}',
  tag: 'Shopping',
  summary: 'Remove a member or leave the list',
  auth: 'shopping:write',
  responses: { 204: noContent },
})

// ------------------------------------------------------------------ integrations
op({
  method: 'get',
  path: '/api/v1/tokens',
  tag: 'Integrations',
  summary: 'Your API tokens',
  auth: 'session',
  responses: { 200: { description: 'Tokens (without secrets)', schema: S.Lists.tokens } },
})
op({
  method: 'post',
  path: '/api/v1/tokens',
  tag: 'Integrations',
  summary: 'Create an API token',
  description: 'The secret is returned only once.',
  auth: 'session',
  body: CreateApiTokenInput,
  responses: { 201: { description: 'Token', schema: S.ApiTokenCreated } },
})
op({
  method: 'delete',
  path: '/api/v1/tokens/{id}',
  tag: 'Integrations',
  summary: 'Revoke an API token',
  auth: 'session',
  responses: { 204: noContent },
})
op({
  method: 'get',
  path: '/api/v1/oauth/clients',
  tag: 'Integrations',
  summary: 'Connected OAuth/MCP clients (e.g. ChatGPT)',
  auth: 'session',
  responses: { 200: { description: 'Clients', schema: S.Lists.clients } },
})
op({
  method: 'delete',
  path: '/api/v1/oauth/clients/{id}',
  tag: 'Integrations',
  summary: 'Disconnect a client (revokes its tokens)',
  auth: 'session',
  responses: { 204: noContent },
})
op({
  method: 'get',
  path: '/api/v1/oauth/authorize-info',
  tag: 'Integrations',
  summary: 'Validate an OAuth authorization request (consent screen)',
  auth: 'session',
  query: z.object({
    response_type: z.string().optional(),
    client_id: z.string().optional(),
    redirect_uri: z.string().optional(),
    code_challenge: z.string().optional(),
    code_challenge_method: z.string().optional(),
    scope: z.string().optional(),
    state: z.string().optional(),
    resource: z.string().optional(),
  }),
  responses: {
    200: { description: 'Client and scopes, or an error', schema: S.AuthorizeInfoResponse },
  },
})
op({
  method: 'post',
  path: '/api/v1/oauth/authorize',
  tag: 'Integrations',
  summary: 'Approve or deny an OAuth authorization request',
  auth: 'session',
  body: OAuthConsentInput,
  responses: { 200: { description: 'Redirect target', schema: S.ConsentResponse } },
})

// ------------------------------------------------------------------ operations
op({
  method: 'get',
  path: '/api/health/live',
  tag: 'Operations',
  summary: 'Liveness probe',
  auth: 'public',
  responses: { 200: { description: 'Process is alive', schema: S.Health } },
})
op({
  method: 'get',
  path: '/api/health/ready',
  tag: 'Operations',
  summary: 'Readiness probe',
  description: '503 while starting (migrations) or when the database is unreachable.',
  auth: 'public',
  responses: {
    200: { description: 'Ready', schema: S.Health },
    503: { description: 'Not ready', schema: S.Health },
  },
})
op({
  method: 'get',
  path: '/api/v1/openapi.json',
  tag: 'Operations',
  summary: 'This OpenAPI document',
  auth: 'public',
  responses: { 200: { description: 'OpenAPI 3.1', schema: z.record(z.string(), z.unknown()) } },
})

export const operations: readonly Operation[] = ops

// ------------------------------------------------------------------ generation

type Json = Record<string, unknown>

/** Converts a Zod schema and moves its `$defs` into the shared component map. */
function toSchema(schema: z.ZodType, io: 'input' | 'output', components: Json): Json {
  const json = z.toJSONSchema(schema, { io, unrepresentable: 'any', reused: 'inline' }) as Json
  const defs = (json.$defs ?? {}) as Record<string, Json>
  delete json.$defs
  delete json.$schema
  const rewrite = (value: unknown, rename: Map<string, string>): unknown => {
    if (Array.isArray(value)) return value.map((v) => rewrite(v, rename))
    if (value && typeof value === 'object') {
      const out: Json = {}
      for (const [k, v] of Object.entries(value)) {
        out[k] =
          k === '$ref' && typeof v === 'string' && v.startsWith('#/$defs/')
            ? `#/components/schemas/${rename.get(v.slice(8)) ?? v.slice(8)}`
            : rewrite(v, rename)
      }
      return out
    }
    return value
  }
  // Same name, different shape (input vs. output of a schema with defaults) → suffixed name.
  const rename = new Map<string, string>()
  for (const [name, def] of Object.entries(defs)) {
    const existing = components[name]
    const same = JSON.stringify(rewrite(def, new Map())) === JSON.stringify(existing)
    rename.set(name, !existing || same ? name : `${name}${io === 'input' ? 'Input' : 'Output'}`)
  }
  for (const [name, def] of Object.entries(defs)) {
    components[rename.get(name)!] = rewrite(def, rename)
  }
  return rewrite(json, rename) as Json
}

/** Request bodies used by several operations are emitted once as named components. */
const BODY_NAMES = new Map<z.ZodType, string>([
  [RecipeWriteBody, 'RecipeWriteBody'],
  [RecipePatchBody, 'RecipePatchBody'],
  [ShoppingListNameInput, 'ShoppingListNameInput'],
])

function bodySchema(schema: z.ZodType, components: Json): Json {
  const name = BODY_NAMES.get(schema)
  if (!name) return toSchema(schema, 'input', components)
  components[name] ??= toSchema(schema, 'input', components)
  return { $ref: `#/components/schemas/${name}` }
}

const STATUS_TEXT: Record<number, string> = {
  401: 'Not signed in or invalid token',
  403: 'Missing permission or scope',
  404: 'Not found (also returned for resources you may not see)',
  409: 'Conflict, e.g. revision mismatch (`reason: revision_mismatch`)',
  422: 'Validation failed (`issues` lists the fields)',
  429: 'Rate limited (see `Retry-After`)',
}

const AUTH_TEXT: Record<Exclude<Auth, Scope>, string> = {
  public: 'No authentication required.',
  session: 'Only with a browser session (not with API tokens).',
  admin: 'Only administrators with a browser session.',
}

export function buildOpenApiDocument(options: { serverUrl?: string; version: string }) {
  const components: Json = {}
  const paths: Record<string, Json> = {}
  const errorRef = { $ref: '#/components/schemas/Error' }
  components.Error = toSchema(S.ErrorResponse, 'output', components)
  delete (components.Error as Json).id

  for (const o of ops) {
    const parameters: Json[] = []
    for (const [, name] of o.path.matchAll(/\{(\w+)\}/g)) {
      const schema = o.pathParams?.[name!] ?? z.uuid()
      parameters.push({
        name,
        in: 'path',
        required: true,
        schema: toSchema(schema, 'input', components),
      })
    }
    if (o.query) {
      const json = toSchema(o.query, 'input', components) as {
        properties?: Record<string, Json>
        required?: string[]
      }
      for (const [name, schema] of Object.entries(json.properties ?? {})) {
        const { description, ...rest } = schema
        parameters.push({
          name,
          in: 'query',
          required: json.required?.includes(name) ?? false,
          ...(description ? { description } : {}),
          schema: rest,
        })
      }
    }
    for (const h of o.headers ?? []) {
      parameters.push({
        name: h.name,
        in: 'header',
        required: false,
        description: h.description,
        schema: { type: 'string', maxLength: 200 },
      })
    }

    const responses: Json = {}
    for (const [status, r] of Object.entries(o.responses)) {
      responses[status] = {
        description: r.description,
        ...(r.schema
          ? {
              content: { 'application/json': { schema: toSchema(r.schema, 'output', components) } },
            }
          : r.binary
            ? { content: { [r.binary]: { schema: { type: 'string', format: 'binary' } } } }
            : {}),
      }
    }
    const errors = new Set<number>()
    if (o.auth !== 'public') errors.add(401).add(403)
    if (o.path.includes('{')) errors.add(404)
    if (o.body || o.query) errors.add(422)
    if (o.conflict) errors.add(409)
    if (o.rateLimited) errors.add(429)
    for (const status of [...errors].sort()) {
      responses[status] = {
        description: STATUS_TEXT[status],
        content: { 'application/json': { schema: errorRef } },
      }
    }

    let requestBody: Json | undefined
    if (o.body === 'media-upload') {
      requestBody = {
        required: true,
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              required: ['file', 'kind'],
              properties: {
                file: { type: 'string', format: 'binary', description: 'Image file (max. 15 MB).' },
                kind: toSchema(MediaKind, 'input', components),
              },
            },
          },
        },
      }
    } else if (o.body) {
      requestBody = {
        required: true,
        content: { 'application/json': { schema: bodySchema(o.body, components) } },
      }
    }

    const authText =
      o.auth in AUTH_TEXT
        ? AUTH_TEXT[o.auth as keyof typeof AUTH_TEXT]
        : `Browser session or API token with scope \`${o.auth}\`.`
    const security =
      o.auth === 'public'
        ? []
        : o.auth === 'session' || o.auth === 'admin'
          ? [{ session: [] }]
          : [{ session: [] }, { apiToken: [o.auth] }]

    paths[o.path] ??= {}
    paths[o.path]![o.method] = {
      operationId: operationId(o),
      tags: [o.tag],
      summary: o.summary,
      description: [o.description, authText].filter(Boolean).join('\n\n'),
      security,
      ...(parameters.length ? { parameters } : {}),
      ...(requestBody ? { requestBody } : {}),
      responses,
    }
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'Mise REST API',
      version: options.version,
      description:
        'REST API of a Mise server. The web app and the MCP server use the same services and ' +
        'permission checks.\n\n' +
        '**Authentication:** browser session cookie, or an API token (`Authorization: Bearer ' +
        'mise_pat_…`, created under Profile → Integrations) with the listed scopes. OAuth access ' +
        'tokens issued to MCP clients are only valid for `/mcp`.\n\n' +
        '**CSRF:** cookie-authenticated writes must come from the Mise origin (`Origin` header).\n\n' +
        '**Errors** use one format: `data.error.code`, `data.error.message` and, for validation ' +
        'errors, `data.error.issues` with field paths.\n\n' +
        '**Not part of this document:** the MCP endpoint (`/mcp`, Streamable HTTP) and the OAuth ' +
        '2.1 protocol endpoints (`/oauth/*`, `/.well-known/*`), which follow their respective ' +
        'specifications.',
    },
    ...(options.serverUrl ? { servers: [{ url: options.serverUrl }] } : {}),
    tags: [
      'Auth',
      'Cookbooks',
      'Recipes',
      'Media',
      'Shopping',
      'Integrations',
      'Invitations',
      'Operations',
    ].map((name) => ({ name })),
    paths,
    components: {
      schemas: components,
      securitySchemes: {
        session: {
          type: 'apiKey',
          in: 'cookie',
          name: 'mise_session',
          description: 'Browser session (set by /api/v1/auth/login).',
        },
        apiToken: {
          type: 'http',
          scheme: 'bearer',
          description:
            'Personal API token (mise_pat_…). Scopes: recipes:read, recipes:write, ' +
            'cookbooks:read, cookbooks:write, shopping:write, profile:read.',
        },
      },
    },
  }
}

function operationId(o: Operation): string {
  const parts = o.path
    .replace(/^\/api\/(v1\/)?/, '')
    .split('/')
    .filter((p) => p && !p.startsWith('{'))
    .map((p) =>
      p.replace(/[^a-zA-Z0-9]+(.)?/g, (_, c: string | undefined) => (c ?? '').toUpperCase()),
    )
  const hasId = o.path.endsWith('}')
  const verb = {
    get: hasId ? 'get' : 'list',
    post: 'create',
    put: 'replace',
    patch: 'update',
    delete: 'delete',
  }[o.method]
  return [verb, ...parts.map((p) => p[0]!.toUpperCase() + p.slice(1))].join('')
}
