import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'
import { EQUIPMENT_KEYS } from '#shared/constants'
import { semanticValidate } from '#shared/recipe'
import { CookbookInput, CookbookPatch } from '#shared/schemas/cookbook'
import { RecipeDocumentInput, RecipePatch } from '#shared/schemas/recipe'
import {
  createCookbook,
  getCookbook,
  listCookbooks,
  updateCookbook,
} from '../domain/cookbooks/cookbook.service'
import {
  createChapter,
  listChapters,
  moveCookbookRecipe,
} from '../domain/cookbooks/chapters.service'
import { DomainError } from '../domain/errors'
import { listCategories } from '../domain/recipes/categories.service'
import {
  addRecipeToCookbook,
  createRecipe,
  deleteRecipe,
  getRecipe,
  listCookbookRecipes,
  listRecipes,
  patchRecipe,
  removeRecipeFromCookbook,
} from '../domain/recipes/recipe.service'
import {
  addRecipeToShoppingList,
  addRecipesToShoppingList,
  listShoppingLists,
} from '../domain/shopping/shopping.service'
import { getUserPreferences, listKitchenEquipment } from '../domain/users/preferences'
import type { ActorContext } from '../permissions/actor'
import { MCP_INSTRUCTIONS, RECIPE_GUIDE } from './instructions'
import { recipeToText } from './recipe-text'

const Id = z.string().uuid()
const read = { readOnlyHint: true, openWorldHint: false } as const
const write = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const

function ok(data: unknown): CallToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    structuredContent: (Array.isArray(data) ? { items: data } : data) as Record<string, unknown>,
  }
}

/** Domain errors become readable tool errors the agent can act on (e.g. fix validation issues). */
function fail(error: unknown): CallToolResult {
  if (error instanceof DomainError) {
    return {
      isError: true,
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              error: error.code,
              message: error.message,
              ...(error.details.issues ? { issues: error.details.issues } : {}),
              ...(error.details.reason ? { reason: error.details.reason } : {}),
            },
            null,
            2,
          ),
        },
      ],
    }
  }
  console.error('[mise:mcp] tool failed', error)
  return { isError: true, content: [{ type: 'text', text: 'Internal error' }] }
}

const run =
  <A>(fn: (args: A) => Promise<unknown>) =>
  async (args: A): Promise<CallToolResult> => {
    try {
      return ok(await fn(args))
    } catch (error) {
      return fail(error)
    }
  }

/**
 * Builds an MCP server bound to one authenticated actor. Every tool is a thin adapter over the
 * same domain services and permission checks the REST API and the web app use.
 */
export function createMcpServer(actor: ActorContext, version: string, baseUrl = '') {
  const server = new McpServer(
    { name: 'mise', title: 'Mise', version },
    { instructions: MCP_INSTRUCTIONS, capabilities: { tools: {} } },
  )
  const recipeUrl = (id: string) => `${baseUrl}/recipes/${id}`

  // ------------------------------------------------- ChatGPT search / fetch
  // ChatGPT connectors (and deep research) expect exactly these two read-only tools.
  server.registerTool(
    'search',
    {
      title: 'Search',
      description:
        "Searches the user's Mise recipes (titles, ingredients, tags; typo tolerant). Returns " +
        'ids for `fetch`. For filters and paging use search_recipes.',
      inputSchema: { query: z.string().min(1).max(200) },
      annotations: read,
    },
    async ({ query }: { query: string }): Promise<CallToolResult> => {
      try {
        const page = await listRecipes(actor, { q: query, limit: 20 })
        const results = page.items.map((r) => ({ id: r.id, title: r.title, url: recipeUrl(r.id) }))
        return {
          content: [{ type: 'text', text: JSON.stringify({ results }) }],
          structuredContent: { results },
        }
      } catch (error) {
        return fail(error)
      }
    },
  )

  server.registerTool(
    'fetch',
    {
      title: 'Fetch',
      description:
        'Returns the complete recipe with the given id (from `search`) as readable text. Use ' +
        'get_recipe for the structured document.',
      inputSchema: { id: z.string().min(1).max(100) },
      annotations: read,
    },
    async ({ id }: { id: string }): Promise<CallToolResult> => {
      try {
        if (!Id.safeParse(id).success) throw new DomainError('NOT_FOUND', 'Recipe not found')
        const recipe = await getRecipe(actor, id)
        const document = {
          id: recipe.id,
          title: recipe.title,
          text: recipeToText(recipe),
          url: recipeUrl(recipe.id),
          metadata: {
            status: recipe.status,
            tags: recipe.tags.join(', '),
            ...(recipe.source?.url ? { source: recipe.source.url } : {}),
          },
        }
        return {
          content: [{ type: 'text', text: JSON.stringify(document) }],
          structuredContent: document,
        }
      } catch (error) {
        return fail(error)
      }
    },
  )

  // ---------------------------------------------------------------- schema
  server.registerTool(
    'get_recipe_schema',
    {
      title: 'Get recipe schema',
      description:
        'Returns the JSON Schema of a Mise recipe document plus authoring guidelines. Call this ' +
        'before creating a recipe from a video, image or description.',
      annotations: read,
    },
    run(async () => ({
      guide: RECIPE_GUIDE,
      schema: z.toJSONSchema(RecipeDocumentInput, { io: 'input', reused: 'ref' }),
    })),
  )

  server.registerTool(
    'validate_recipe',
    {
      title: 'Validate recipe',
      description:
        'Checks a recipe document without saving it. Returns errors (must fix) and warnings.',
      inputSchema: { recipe: z.unknown().describe('Recipe document to validate.') },
      annotations: read,
    },
    run(async ({ recipe }: { recipe: unknown }) => {
      const parsed = RecipeDocumentInput.safeParse(recipe)
      if (!parsed.success) {
        return {
          valid: false,
          errors: parsed.error.issues.map((i) => ({ path: i.path, message: i.message })),
          warnings: [],
        }
      }
      const { errors, warnings } = semanticValidate(parsed.data as never)
      return { valid: errors.length === 0, errors, warnings }
    }),
  )

  // --------------------------------------------------------------- recipes
  server.registerTool(
    'create_recipe',
    {
      title: 'Create recipe',
      description:
        'Saves a structured recipe for the user (as draft unless status "published" is given). ' +
        'Use local ids like "flour" to link steps to ingredients. Pass an idempotencyKey so ' +
        'retries do not create duplicates. Optionally add it to a cookbook.',
      inputSchema: {
        recipe: RecipeDocumentInput,
        cookbookId: Id.optional().describe('Add the new recipe to this cookbook.'),
        idempotencyKey: z
          .string()
          .regex(/^[A-Za-z0-9_.:-]{8,128}$/)
          .optional()
          .describe('Unique per logical import, e.g. "tiktok-7234567890".'),
        duplicatePolicy: z
          .enum(['warn', 'skip', 'create'])
          .optional()
          .describe('warn (default) = save and report similar recipes, skip = do not save.'),
      },
      annotations: { ...write, idempotentHint: true },
    },
    run(
      async (args: {
        recipe: z.output<typeof RecipeDocumentInput>
        cookbookId?: string
        idempotencyKey?: string
        duplicatePolicy?: 'warn' | 'skip' | 'create'
      }) => {
        const result = await createRecipe(
          actor,
          args.recipe,
          {
            cookbookId: args.cookbookId,
            idempotencyKey: args.idempotencyKey,
            duplicatePolicy: args.duplicatePolicy ?? 'warn',
          },
          'mcp',
        )
        return {
          recipeId: result.recipe.id,
          revision: result.revision,
          status: result.recipe.status,
          needsReview: result.recipe.needsReview,
          skipped: result.skipped ?? false,
          warnings: result.warnings,
          duplicates: result.duplicates,
        }
      },
    ),
  )

  server.registerTool(
    'get_recipe',
    {
      title: 'Get recipe',
      description: 'Returns a recipe document including its revision (needed for updates).',
      inputSchema: { recipeId: Id },
      annotations: read,
    },
    run(({ recipeId }: { recipeId: string }) => getRecipe(actor, recipeId)),
  )

  const listArgs = {
    limit: z.number().int().min(1).max(100).optional(),
    cursor: z.string().max(100).optional().describe('nextCursor from the previous page.'),
    cookbookId: Id.optional(),
    favoritesOnly: z.boolean().optional(),
  }
  type ListArgs = { limit?: number; cursor?: string; cookbookId?: string; favoritesOnly?: boolean }

  server.registerTool(
    'list_recipes',
    {
      title: 'List recipes',
      description: 'Lists recipes the user can see, most recently changed first.',
      inputSchema: listArgs,
      annotations: read,
    },
    run((a: ListArgs) =>
      listRecipes(actor, {
        limit: a.limit,
        cursor: a.cursor,
        cookbookId: a.cookbookId,
        favorites: a.favoritesOnly,
      }),
    ),
  )

  server.registerTool(
    'search_recipes',
    {
      title: 'Search recipes',
      description:
        'Full-text search over titles, ingredients and tags (typo tolerant). Use it to check for ' +
        'existing recipes before importing.',
      inputSchema: {
        query: z.string().min(1).max(200),
        ...listArgs,
        tags: z.array(z.string()).max(20).optional(),
        equipment: z.array(z.enum(EQUIPMENT_KEYS)).max(20).optional(),
        maxTotalMinutes: z.number().int().min(1).optional(),
      },
      annotations: read,
    },
    run(
      (
        a: ListArgs & {
          query: string
          tags?: string[]
          equipment?: string[]
          maxTotalMinutes?: number
        },
      ) =>
        listRecipes(actor, {
          q: a.query,
          limit: a.limit,
          cursor: a.cursor,
          cookbookId: a.cookbookId,
          favorites: a.favoritesOnly,
          tags: a.tags,
          equipment: a.equipment,
          maxTotalMinutes: a.maxTotalMinutes,
        }),
    ),
  )

  server.registerTool(
    'update_recipe',
    {
      title: 'Update recipe',
      description:
        'Replaces the given top-level fields of a recipe (arrays are replaced as a whole). ' +
        'expectedRevision must be the revision you read; a mismatch is reported as conflict.',
      inputSchema: {
        recipeId: Id,
        patch: RecipePatch,
        expectedRevision: z.number().int().min(1),
      },
      annotations: { ...write, idempotentHint: false },
    },
    run(
      async (a: {
        recipeId: string
        patch: z.output<typeof RecipePatch>
        expectedRevision: number
      }) => {
        const res = await patchRecipe(
          actor,
          a.recipeId,
          a.patch,
          { expectedRevision: a.expectedRevision },
          'mcp',
        )
        return { recipeId: res.recipe.id, revision: res.revision, warnings: res.warnings }
      },
    ),
  )

  server.registerTool(
    'delete_recipe',
    {
      title: 'Delete recipe',
      description:
        'Deletes a recipe owned by the user and removes it from all cookbooks. Only call this ' +
        'when the user explicitly asked for it.',
      inputSchema: { recipeId: Id },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    },
    run(async ({ recipeId }: { recipeId: string }) => {
      await deleteRecipe(actor, recipeId)
      return { deleted: true, recipeId }
    }),
  )

  // ------------------------------------------------------------- cookbooks
  server.registerTool(
    'list_cookbooks',
    {
      title: 'List cookbooks',
      description: 'Lists the personal and shared cookbooks of the user with their role.',
      annotations: read,
    },
    run(() => listCookbooks(actor)),
  )

  server.registerTool(
    'search_cookbooks',
    {
      title: 'Search cookbooks',
      description: 'Finds cookbooks of the user by title or subtitle.',
      inputSchema: { query: z.string().min(1).max(120) },
      annotations: read,
    },
    run(async ({ query }: { query: string }) => {
      const q = query.toLowerCase()
      return (await listCookbooks(actor)).filter(
        (c) => c.title.toLowerCase().includes(q) || c.subtitle?.toLowerCase().includes(q),
      )
    }),
  )

  server.registerTool(
    'get_cookbook',
    {
      title: 'Get cookbook',
      description:
        'Returns a cookbook with permissions, its chapters and its recipes in manual order ' +
        '(each recipe has chapterId; null = no chapter).',
      inputSchema: { cookbookId: Id },
      annotations: read,
    },
    run(async ({ cookbookId }: { cookbookId: string }) => ({
      ...(await getCookbook(actor, cookbookId)),
      chapters: await listChapters(actor, cookbookId),
      recipes: await listCookbookRecipes(actor, cookbookId),
    })),
  )

  server.registerTool(
    'list_cookbook_recipes',
    {
      title: 'List cookbook recipes',
      description: 'Lists the recipes of a cookbook in their manual order.',
      inputSchema: { cookbookId: Id },
      annotations: read,
    },
    run(({ cookbookId }: { cookbookId: string }) => listCookbookRecipes(actor, cookbookId)),
  )

  server.registerTool(
    'create_cookbook',
    {
      title: 'Create cookbook',
      description: 'Creates a new personal cookbook owned by the user.',
      inputSchema: CookbookInput.shape,
      annotations: write,
    },
    run((input: z.output<typeof CookbookInput>) => createCookbook(actor, input)),
  )

  server.registerTool(
    'update_cookbook',
    {
      title: 'Update cookbook',
      description: 'Changes title, subtitle or description of a cookbook the user may edit.',
      inputSchema: { cookbookId: Id, patch: CookbookPatch.omit({ visibility: true }) },
      annotations: { ...write, idempotentHint: true },
    },
    run(({ cookbookId, patch }: { cookbookId: string; patch: z.output<typeof CookbookPatch> }) =>
      updateCookbook(actor, cookbookId, patch),
    ),
  )

  server.registerTool(
    'add_recipe_to_cookbook',
    {
      title: 'Add recipe to cookbook',
      description:
        'Adds an existing recipe to a cookbook (recipes can live in several cookbooks), ' +
        'optionally into a chapter.',
      inputSchema: { recipeId: Id, cookbookId: Id, chapterId: Id.optional() },
      annotations: { ...write, idempotentHint: true },
    },
    run(
      async ({
        recipeId,
        cookbookId,
        chapterId,
      }: {
        recipeId: string
        cookbookId: string
        chapterId?: string
      }) => {
        await addRecipeToCookbook(actor, recipeId, cookbookId, chapterId)
        return { added: true, recipeId, cookbookId, chapterId: chapterId ?? null }
      },
    ),
  )

  server.registerTool(
    'create_cookbook_chapter',
    {
      title: 'Create cookbook chapter',
      description:
        'Adds a chapter (e.g. "Vorspeisen", "Weihnachten") at the end of a cookbook. Use ' +
        'get_cookbook first to reuse existing chapters.',
      inputSchema: {
        cookbookId: Id,
        title: z.string().trim().min(1).max(120),
        description: z.string().max(2000).optional(),
      },
      annotations: write,
    },
    run((a: { cookbookId: string; title: string; description?: string }) =>
      createChapter(actor, a.cookbookId, { title: a.title, description: a.description }),
    ),
  )

  server.registerTool(
    'move_recipe_in_cookbook',
    {
      title: 'Move recipe in cookbook',
      description:
        'Moves a recipe into a chapter (chapterId; null = no chapter) and/or to a position: ' +
        'before or after another recipe of the same chapter.',
      inputSchema: {
        cookbookId: Id,
        recipeId: Id,
        chapterId: Id.nullable().optional(),
        before: Id.optional(),
        after: Id.optional(),
      },
      annotations: { ...write, idempotentHint: true },
    },
    run(
      async (a: {
        cookbookId: string
        recipeId: string
        chapterId?: string | null
        before?: string
        after?: string
      }) => {
        await moveCookbookRecipe(actor, a.cookbookId, a.recipeId, {
          chapterId: a.chapterId,
          before: a.before,
          after: a.after,
        })
        return { moved: true }
      },
    ),
  )

  server.registerTool(
    'remove_recipe_from_cookbook',
    {
      title: 'Remove recipe from cookbook',
      description: 'Removes a recipe from a cookbook. The recipe itself is not deleted.',
      inputSchema: { recipeId: Id, cookbookId: Id },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    },
    run(async ({ recipeId, cookbookId }: { recipeId: string; cookbookId: string }) => {
      await removeRecipeFromCookbook(actor, recipeId, cookbookId)
      return { removed: true, recipeId, cookbookId }
    }),
  )

  // ---------------------------------------------------------------- shopping
  server.registerTool(
    'add_recipe_to_shopping_list',
    {
      title: 'Add recipe to shopping list',
      description:
        "Adds a recipe's ingredients to the user's shopping list, scaled to the given servings. " +
        'Optional ingredients and alternatives are skipped unless includeOptional is true; ' +
        'compatible amounts are merged with items already on the list.',
      inputSchema: {
        recipeId: Id,
        servings: z.number().positive().max(10_000).optional(),
        listId: Id.optional().describe("Target list; defaults to the user's first list."),
        includeOptional: z.boolean().optional(),
      },
      annotations: write,
    },
    run(
      async (a: {
        recipeId: string
        servings?: number
        listId?: string
        includeOptional?: boolean
      }) => {
        const listId = a.listId ?? (await listShoppingLists(actor))[0]!.id
        const result = await addRecipeToShoppingList(actor, listId, {
          recipeId: a.recipeId,
          servings: a.servings,
          includeOptional: a.includeOptional,
        })
        return { listId, ...result }
      },
    ),
  )

  server.registerTool(
    'add_recipes_to_shopping_list',
    {
      title: 'Add several recipes to shopping list',
      description:
        'Adds the ingredients of several recipes at once (e.g. a meal plan). `servings` is the ' +
        'target yield of each recipe – servings or pieces, depending on its yield unit. Equal ' +
        'ingredients are added up across the recipes and with open items already on the list ' +
        '(compatible units like g and kg are converted).',
      inputSchema: {
        recipes: z
          .array(
            z.object({
              recipeId: Id,
              servings: z.number().positive().max(10_000).optional(),
              includeOptional: z.boolean().optional(),
            }),
          )
          .min(1)
          .max(30),
        listId: Id.optional().describe("Target list; defaults to the user's first list."),
      },
      annotations: write,
    },
    run(
      async (a: {
        recipes: { recipeId: string; servings?: number; includeOptional?: boolean }[]
        listId?: string
      }) => {
        const listId = a.listId ?? (await listShoppingLists(actor))[0]!.id
        return { listId, ...(await addRecipesToShoppingList(actor, listId, a.recipes)) }
      },
    ),
  )

  server.registerTool(
    'list_categories',
    {
      title: 'List categories',
      description:
        "Built-in and the user's own recipe categories (e.g. Hauptgericht, Dessert). Use their " +
        'names or ids in recipe.categories instead of inventing new ones; put other keywords ' +
        'into tags.',
      annotations: read,
    },
    run(() => listCategories(actor)),
  )

  // ----------------------------------------------------------- user context
  server.registerTool(
    'get_user_preferences',
    {
      title: 'Get user preferences',
      description: 'Units, temperature unit and preferred preparation methods of the user.',
      annotations: read,
    },
    run(() => getUserPreferences(actor)),
  )

  server.registerTool(
    'list_kitchen_equipment',
    {
      title: 'List kitchen equipment',
      description:
        'Kitchen appliances the user owns (e.g. Thermomix TM6). Prefer matching preparation ' +
        'variants, but never invent appliance settings that the source does not contain.',
      annotations: read,
    },
    run(() => listKitchenEquipment(actor)),
  )

  return server
}
