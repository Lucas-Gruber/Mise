import { z } from 'zod'
import { MEDIA_RENDITIONS, MediaKind } from '#shared/schemas/media'
import { Quantity } from '#shared/schemas/quantity'
import { RecipeDocument } from '#shared/schemas/recipe'
import { CookbookRole, CoverStyle } from '#shared/schemas/cookbook'
import { TOKEN_SCOPES } from '#shared/schemas/tokens'

/**
 * Response schemas for the OpenAPI document. The services return plain TypeScript types; the
 * compile-time checks in `type-checks.ts` ensure these schemas describe them correctly.
 */
const Id = z.uuid()
const Timestamp = z.string().describe('ISO 8601 timestamp (UTC).')
const NullableTimestamp = Timestamp.nullable()

export const Ok = z.object({ ok: z.literal(true) })

export const Issue = z.object({
  path: z.array(z.union([z.string(), z.number()])),
  code: z.string(),
  message: z.string(),
})

/** Error envelope of all REST errors (h3 error format with Mise details in `data.error`). */
export const ErrorResponse = z
  .object({
    error: z.literal(true),
    statusCode: z.number().int(),
    statusMessage: z.string().describe('Machine-readable code, same as data.error.code.'),
    message: z.string(),
    data: z.object({
      error: z.object({
        code: z
          .string()
          .describe(
            'NOT_FOUND, FORBIDDEN, UNAUTHENTICATED, CONFLICT, VALIDATION, RATE_LIMITED, ' +
              'REGISTRATION_CLOSED or INVALID_CREDENTIALS',
          ),
        message: z.string(),
        issues: z.array(Issue).optional().describe('Field-level problems (VALIDATION).'),
        reason: z.string().optional().describe('E.g. "revision_mismatch" for CONFLICT.'),
        retryAfterSeconds: z.number().int().optional(),
      }),
    }),
  })
  .meta({ id: 'Error' })

const items = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item) })

// ---------------------------------------------------------------- auth

export const SessionResponse = z
  .object({
    user: z
      .object({
        id: Id,
        displayName: z.string(),
        email: z.string().nullable(),
        username: z.string().nullable(),
        role: z.enum(['admin', 'user']),
        mustChangePassword: z
          .boolean()
          .describe('true after an administrative reset: only the password change is allowed.'),
        hasPassword: z.boolean().describe('false for accounts that only use single sign-on.'),
      })
      .nullable()
      .describe('null when not signed in.'),
  })
  .meta({ id: 'Session' })

export const AuthConfigResponse = z.object({
  localAuthEnabled: z.boolean(),
  registration: z.enum(['open', 'invite', 'closed']),
  setupRequired: z.boolean().describe('True while no account exists (first user becomes admin).'),
  oidc: z.object({ enabled: z.boolean(), providerName: z.string() }),
})

export const Identity = z.object({
  id: Id,
  provider: z.string().describe('Issuer URL of the identity provider.'),
  email: z.string().nullable(),
  createdAt: Timestamp,
  lastUsedAt: NullableTimestamp,
})

export const RegisterResponse = z.object({
  user: z.object({ id: Id, displayName: z.string(), role: z.enum(['admin', 'user']) }),
})

export const InvitationCheckResponse = z.object({
  valid: z.boolean(),
  email: z.string().nullable().optional(),
})

export const Invitation = z
  .object({
    id: Id,
    email: z.string().nullable(),
    role: z.enum(['admin', 'user']),
    maxUses: z.number().int(),
    useCount: z.number().int(),
    expiresAt: Timestamp,
    createdAt: Timestamp,
    invitedBy: Id,
  })
  .meta({ id: 'Invitation' })

export const InvitationCreated = z.object({
  id: Id,
  token: z.string().describe('Shown only once.'),
  url: z.string().describe('Registration link containing the token.'),
})

// ---------------------------------------------------------------- tokens & oauth

export const ApiToken = z
  .object({
    id: Id,
    name: z.string(),
    tokenPrefix: z.string(),
    scopes: z.array(z.enum(TOKEN_SCOPES)),
    expiresAt: NullableTimestamp,
    lastUsedAt: NullableTimestamp,
    createdAt: Timestamp,
  })
  .meta({ id: 'ApiToken' })

export const ApiTokenCreated = z.object({
  token: z.string().describe('Secret (mise_pat_…), shown only once.'),
  info: ApiToken,
})

export const AuthorizedClient = z.object({
  grantId: Id,
  scopes: z.array(z.string()),
  createdAt: Timestamp,
  clientName: z.string(),
  lastUsedAt: NullableTimestamp,
})

export const AuthorizeInfoResponse = z.union([
  z.object({
    ok: z.literal(true),
    client: z.object({ name: z.string(), uri: z.string().nullable() }),
    scopes: z.array(z.string()),
  }),
  z.object({ ok: z.literal(false), error: z.string(), description: z.string() }),
])

export const ConsentResponse = z.object({
  redirectTo: z.string().describe('Where the browser continues (client redirect URI).'),
})

// ---------------------------------------------------------------- cookbooks

export const CookbookSummary = z
  .object({
    id: Id,
    title: z.string(),
    subtitle: z.string().nullable(),
    coverMediaId: Id.nullable(),
    coverStyle: CoverStyle.nullable(),
    visibility: z.enum(['members', 'instance']),
    role: CookbookRole.nullable().describe('null: visible to the whole instance, not a member.'),
    memberCount: z.number().int(),
    recipeCount: z.number().int(),
    shared: z.boolean(),
    updatedAt: Timestamp,
  })
  .meta({ id: 'CookbookSummary' })

export const CookbookDetail = CookbookSummary.extend({
  description: z.string().nullable(),
  language: z.string().nullable(),
  ownerId: Id,
  createdAt: Timestamp,
  permissions: z.object({
    edit: z.boolean(),
    manageMembers: z.boolean(),
    delete: z.boolean(),
    leave: z.boolean(),
  }),
}).meta({ id: 'CookbookDetail' })

export const CookbookMember = z
  .object({
    userId: Id,
    displayName: z.string(),
    username: z.string().nullable(),
    role: CookbookRole,
    createdAt: Timestamp,
  })
  .meta({ id: 'CookbookMember' })

export const Chapter = z
  .object({
    id: Id,
    title: z.string(),
    description: z.string().nullable(),
    recipeCount: z.number().int(),
  })
  .meta({ id: 'CookbookChapter' })

// ---------------------------------------------------------------- recipes

export const RecipePermissions = z.object({
  edit: z.boolean(),
  delete: z.boolean(),
  duplicate: z.boolean(),
})

export const RecipeResponse = RecipeDocument.extend({ permissions: RecipePermissions }).meta({
  id: 'Recipe',
})

export const RecipeWriteResult = z
  .object({
    recipe: RecipeResponse,
    revision: z.number().int(),
    warnings: z.array(Issue).describe('Non-fatal problems, e.g. skipped images.'),
    duplicates: z.array(z.object({ id: Id, title: z.string() })),
    skipped: z.boolean().optional().describe('true when duplicatePolicy "skip" matched.'),
  })
  .meta({ id: 'RecipeWriteResult' })

export const RecipeSummary = z
  .object({
    id: Id,
    title: z.string(),
    description: z.string().nullable(),
    status: z.enum(['draft', 'published']),
    needsReview: z.boolean(),
    totalTimeMinutes: z.number().nullable(),
    yieldAmount: z.number().nullable(),
    yieldUnit: z.string().nullable(),
    difficulty: z.string().nullable(),
    tags: z.array(z.string()),
    coverMediaId: Id.nullable(),
    ownerId: Id,
    favorite: z.boolean(),
    rating: z.number().int().nullable(),
    updatedAt: Timestamp,
  })
  .meta({ id: 'RecipeSummary' })

export const RecipePage = z.object({
  items: z.array(RecipeSummary),
  nextCursor: z.string().nullable().describe('Pass as `cursor` for the next page.'),
})

export const CookbookRecipe = RecipeSummary.extend({
  chapterId: Id.nullable(),
  sortKey: z.string(),
})

export const RecipeUserData = z
  .object({
    favorite: z.boolean(),
    rating: z.number().int().nullable(),
    personalNote: z.string().nullable(),
    lastOpenedAt: NullableTimestamp,
    lastCookedAt: NullableTimestamp,
    cookCount: z.number().int(),
    preferredServings: z.number().nullable(),
    preferredVariantId: Id.nullable(),
  })
  .meta({ id: 'RecipeUserData' })

export const Category = z
  .object({
    id: Id,
    name: z.string(),
    slug: z.string().nullable().describe('Key of built-in categories; null for own ones.'),
    icon: z.string().nullable(),
    own: z.boolean(),
  })
  .meta({ id: 'Category' })

// ---------------------------------------------------------------- media

export const MediaInfo = z
  .object({
    id: Id,
    kind: MediaKind,
    width: z.number().int(),
    height: z.number().int(),
    mimeType: z.string(),
    urls: z.record(z.enum(MEDIA_RENDITIONS), z.string()),
  })
  .meta({ id: 'MediaInfo' })

// ---------------------------------------------------------------- shopping

export const ShoppingListSummary = z
  .object({
    id: Id,
    name: z.string(),
    role: z.enum(['owner', 'editor']),
    shared: z.boolean(),
    openCount: z.number().int(),
    changeSeq: z.number().int(),
  })
  .meta({ id: 'ShoppingListSummary' })

export const ShoppingItem = z
  .object({
    id: Id,
    name: z.string(),
    quantity: Quantity.nullable(),
    category: z.string().nullable(),
    note: z.string().nullable(),
    checked: z.boolean(),
    sortKey: z.string(),
    sources: z.array(z.object({ recipeId: Id.nullable(), title: z.string() })),
    deleted: z.boolean().describe('Only in incremental responses (sinceSeq).'),
    changeSeq: z.number().int(),
  })
  .meta({ id: 'ShoppingItem' })

export const ShoppingListState = z
  .object({
    list: ShoppingListSummary,
    items: z.array(ShoppingItem),
    changeSeq: z.number().int().describe('Use as sinceSeq for the next sync.'),
    full: z.boolean().describe('false: only changes since sinceSeq.'),
  })
  .meta({ id: 'ShoppingListState' })

export const AddRecipesResult = z
  .object({
    added: z.number().int().describe('New list entries.'),
    merged: z.number().int().describe('Ingredients added up with an existing open entry.'),
    skipped: z.number().int().describe('Optional, alternative or other-variant ingredients.'),
    recipes: z.array(
      z.object({ recipeId: Id, title: z.string(), servings: z.number().nullable() }),
    ),
  })
  .meta({ id: 'AddRecipesResult' })

export const ShoppingMember = z.object({
  userId: Id,
  displayName: z.string(),
  role: z.enum(['owner', 'editor']),
})

export const Lists = {
  cookbooks: items(CookbookSummary),
  members: items(CookbookMember),
  cookbookRecipes: items(CookbookRecipe),
  chapters: items(Chapter),
  recipeCookbooks: items(z.object({ id: Id, title: z.string() })),
  invitations: items(Invitation),
  identities: items(Identity),
  categories: items(Category),
  tokens: items(ApiToken),
  clients: items(AuthorizedClient),
  shoppingLists: items(ShoppingListSummary),
  shoppingMembers: items(ShoppingMember),
}

export const Health = z.object({ status: z.string() }).loose()
