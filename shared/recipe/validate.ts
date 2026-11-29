import type { RecipeDocumentInput } from '../schemas/recipe'
import { RECIPE_LIMITS } from '../schemas/recipe'
import { boundsInUnitOf, flattenSteps, isStepInVariant } from './refs'

/**
 * Semantic validation of a recipe document that already passed the Zod schema
 * (ARCHITECTURE.md, "Speicherstrategie": Zod → semantic validation → normalization).
 * Errors block saving, warnings are reported back to the client / agent.
 */

export type IssuePath = (string | number)[]

export type RecipeIssue = {
  path: IssuePath
  code: RecipeIssueCode
  message: string
}

export type RecipeIssueCode =
  // errors
  | 'duplicate_id'
  | 'duplicate_timer_id'
  | 'duplicate_override'
  | 'multiple_base_variants'
  | 'multiple_cover_images'
  | 'phases_and_steps'
  | 'unknown_ingredient'
  | 'unknown_variant'
  | 'unknown_alternative'
  | 'alternative_self'
  | 'nested_alternative'
  | 'too_many_ingredients'
  | 'too_many_steps'
  // warnings
  | 'ingredient_overused'
  | 'incompatible_step_quantity'
  | 'variant_mismatch'
  | 'empty_ingredient_group'
  | 'scaling_disabled'
  | 'no_ingredients'
  | 'no_steps'

export type SemanticValidationResult = {
  errors: RecipeIssue[]
  warnings: RecipeIssue[]
}

/** Structural document shape checked here; the parsed input and the output document fit. */
export type ValidatableRecipe = Pick<
  RecipeDocumentInput,
  'yield' | 'images' | 'variants' | 'ingredientGroups' | 'phases' | 'steps' | 'alerts'
>

type Alerts = ValidatableRecipe['alerts']

const EPSILON = 1e-6

export function semanticValidate(doc: ValidatableRecipe): SemanticValidationResult {
  const errors: RecipeIssue[] = []
  const warnings: RecipeIssue[] = []
  const error = (path: IssuePath, code: RecipeIssueCode, message: string) =>
    errors.push({ path, code, message })
  const warn = (path: IssuePath, code: RecipeIssueCode, message: string) =>
    warnings.push({ path, code, message })

  const groups = doc.ingredientGroups ?? []
  const variants = doc.variants ?? []
  const phases = doc.phases ?? []
  const topSteps = doc.steps ?? []
  const steps = flattenSteps(doc)

  // --- unique ids per entity type ---------------------------------------------------------------
  const checkUnique = (label: string, entries: { id: string | undefined; path: IssuePath }[]) => {
    const seen = new Set<string>()
    for (const { id, path } of entries) {
      if (id === undefined) continue
      if (seen.has(id)) error([...path, 'id'], 'duplicate_id', `Duplicate ${label} id "${id}"`)
      seen.add(id)
    }
  }

  const ingredientEntries = groups.flatMap((group, gi) =>
    group.ingredients.map((ingredient, ii) => ({
      ingredient,
      path: ['ingredientGroups', gi, 'ingredients', ii] as IssuePath,
    })),
  )
  const alertEntries: { alerts: NonNullable<Alerts>; path: IssuePath }[] = []
  if (doc.alerts) alertEntries.push({ alerts: doc.alerts, path: ['alerts'] })
  phases.forEach((phase, pi) => {
    if (phase.alerts) alertEntries.push({ alerts: phase.alerts, path: ['phases', pi, 'alerts'] })
  })
  for (const { step, path } of steps) {
    if (step.alerts) alertEntries.push({ alerts: step.alerts, path: [...path, 'alerts'] })
  }

  checkUnique(
    'ingredient group',
    groups.map((g, i) => ({ id: g.id, path: ['ingredientGroups', i] })),
  )
  checkUnique(
    'ingredient',
    ingredientEntries.map((e) => ({ id: e.ingredient.id, path: e.path })),
  )
  checkUnique(
    'variant',
    variants.map((v, i) => ({ id: v.id, path: ['variants', i] })),
  )
  checkUnique(
    'phase',
    phases.map((p, i) => ({ id: p.id, path: ['phases', i] })),
  )
  checkUnique(
    'step',
    steps.map((s) => ({ id: s.step.id, path: s.path })),
  )
  checkUnique(
    'alert',
    alertEntries.flatMap((e) => e.alerts.map((a, i) => ({ id: a.id, path: [...e.path, i] }))),
  )

  // --- structure --------------------------------------------------------------------------------
  if (phases.length > 0 && topSteps.length > 0) {
    error(
      ['steps'],
      'phases_and_steps',
      'Use either phases with steps or top-level steps, not both',
    )
  }
  if (ingredientEntries.length > RECIPE_LIMITS.ingredientsTotal) {
    error(
      ['ingredientGroups'],
      'too_many_ingredients',
      `At most ${RECIPE_LIMITS.ingredientsTotal} ingredients are allowed`,
    )
  }
  if (steps.length > RECIPE_LIMITS.stepsTotal) {
    error(['steps'], 'too_many_steps', `At most ${RECIPE_LIMITS.stepsTotal} steps are allowed`)
  }
  const baseVariants = variants.filter((v) => v.isBase)
  if (baseVariants.length > 1) {
    error(['variants'], 'multiple_base_variants', 'At most one variant may be the base variant')
  }
  const covers = (doc.images ?? []).filter((image) => image.role === 'cover')
  if (covers.length > 1) error(['images'], 'multiple_cover_images', 'At most one cover image')

  // --- references -------------------------------------------------------------------------------
  const variantIds = new Set(variants.map((v) => v.id))
  const checkVariant = (variantId: string | undefined | null, path: IssuePath) => {
    if (variantId && !variantIds.has(variantId)) {
      error(path, 'unknown_variant', `Unknown variant "${variantId}"`)
    }
  }

  const ingredients = new Map(ingredientEntries.map((e) => [e.ingredient.id, e.ingredient]))
  for (const { ingredient, path } of ingredientEntries) {
    checkVariant(ingredient.variantId, [...path, 'variantId'])
    const targetId = ingredient.alternativeOf
    if (targetId === undefined) continue
    const altPath = [...path, 'alternativeOf']
    const target = ingredients.get(targetId)
    if (targetId === ingredient.id) {
      error(altPath, 'alternative_self', 'An ingredient cannot be an alternative of itself')
    } else if (!target) {
      error(altPath, 'unknown_alternative', `Unknown ingredient "${targetId}"`)
    } else if (target.alternativeOf !== undefined) {
      error(
        altPath,
        'nested_alternative',
        `"${targetId}" is itself an alternative; alternatives have only one level`,
      )
    }
  }

  for (const entry of alertEntries) {
    entry.alerts.forEach((alert, i) =>
      checkVariant(alert.variantId, [...entry.path, i, 'variantId']),
    )
  }

  for (const { step, path } of steps) {
    checkVariant(step.variantId, [...path, 'variantId'])

    step.ingredients.forEach((ref, ri) => {
      const refPath = [...path, 'ingredients', ri]
      const ingredient = ingredients.get(ref.ingredientId)
      if (!ingredient) {
        error(
          [...refPath, 'ingredientId'],
          'unknown_ingredient',
          `Unknown ingredient "${ref.ingredientId}"`,
        )
        return
      }
      if (ingredient.variantId && step.variantId && ingredient.variantId !== step.variantId) {
        warn(
          [...refPath, 'ingredientId'],
          'variant_mismatch',
          `Ingredient "${ingredient.name}" belongs to another variant than the step`,
        )
      }
      if (
        ref.amount.mode === 'quantity' &&
        (ingredient.quantity.kind === 'exact' || ingredient.quantity.kind === 'range') &&
        (ref.amount.quantity.kind === 'exact' || ref.amount.quantity.kind === 'range') &&
        !boundsInUnitOf(ref.amount.quantity, ingredient.quantity)
      ) {
        warn(
          [...refPath, 'amount', 'quantity'],
          'incompatible_step_quantity',
          `Amount cannot be compared with the unit of "${ingredient.name}"; "remaining" ignores it`,
        )
      }
    })

    const overridden = new Set<string>()
    step.overrides.forEach((override, oi) => {
      const overridePath = [...path, 'overrides', oi, 'variantId']
      checkVariant(override.variantId, overridePath)
      if (overridden.has(override.variantId)) {
        error(overridePath, 'duplicate_override', `Duplicate override for "${override.variantId}"`)
      }
      overridden.add(override.variantId)
    })

    const timerIds = new Set<string>()
    step.settings?.timers?.forEach((timer, ti) => {
      if (timerIds.has(timer.id)) {
        error(
          [...path, 'settings', 'timers', ti, 'id'],
          'duplicate_timer_id',
          `Duplicate timer id "${timer.id}"`,
        )
      }
      timerIds.add(timer.id)
    })
  }

  // --- partial amounts: total usage per ingredient and variant ----------------------------------
  const contexts: (string | null)[] = variants.length > 0 ? variants.map((v) => v.id) : [null]
  const overused = new Set<string>()
  for (const variantId of contexts) {
    const usage = new Map<string, number>()
    for (const { step } of steps) {
      if (!isStepInVariant(step, variantId)) continue
      for (const ref of step.ingredients) {
        const ingredient = ingredients.get(ref.ingredientId)
        if (!ingredient) continue
        let share = 0
        if (ref.amount.mode === 'full') share = 1
        else if (ref.amount.mode === 'fraction') share = ref.amount.fraction
        else if (ref.amount.mode === 'quantity') {
          const used = boundsInUnitOf(ref.amount.quantity, ingredient.quantity)
          const q = ingredient.quantity
          const total = q.kind === 'exact' ? q.value : q.kind === 'range' ? q.max : 0
          if (used && total > 0) share = used[0] / total
        }
        usage.set(ref.ingredientId, (usage.get(ref.ingredientId) ?? 0) + share)
      }
    }
    for (const [ingredientId, share] of usage) {
      if (share <= 1 + EPSILON || overused.has(ingredientId)) continue
      overused.add(ingredientId)
      const entry = ingredientEntries.find((e) => e.ingredient.id === ingredientId)!
      warn(
        entry.path,
        'ingredient_overused',
        `Steps use ${Math.round(share * 100)} % of "${entry.ingredient.name}"` +
          (variantId ? ` in variant "${variantId}"` : ''),
      )
    }
  }

  // --- completeness -----------------------------------------------------------------------------
  groups.forEach((group, gi) => {
    if (group.ingredients.length === 0) {
      warn(
        ['ingredientGroups', gi],
        'empty_ingredient_group',
        'Ingredient group has no ingredients',
      )
    }
  })
  if (ingredientEntries.length === 0) warn(['ingredientGroups'], 'no_ingredients', 'No ingredients')
  if (steps.length === 0) warn(['steps'], 'no_steps', 'No preparation steps')

  const hasNumericQuantities = ingredientEntries.some(
    (e) => e.ingredient.quantity.kind === 'exact' || e.ingredient.quantity.kind === 'range',
  )
  if (!doc.yield && hasNumericQuantities) {
    warn(['yield'], 'scaling_disabled', 'No yield given: scaling is disabled for this recipe')
  }

  return { errors, warnings }
}
