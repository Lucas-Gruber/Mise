/**
 * Pure helpers for the device-local cooking session (MASTERPROMPT §8, §20 – Wiederaufnahme).
 *
 * Two storage entries per user and recipe:
 * - `mise-progress:<userId>:<recipeId>` – `{ checked, done }`, shared with the recipe detail page
 *   so checked ingredients and finished steps have exactly one source of truth;
 * - `mise-cooking:<userId>:<recipeId>` – where cooking mode was left (step, servings, variant).
 *
 * Both prefixes are removed on logout (`clearPrivateClientData`).
 */

export const COOKING_SESSION_PREFIX = 'mise-cooking:'
export const PROGRESS_PREFIX = 'mise-progress:'

export const cookingSessionKey = (userId: string, recipeId: string) =>
  `${COOKING_SESSION_PREFIX}${userId}:${recipeId}`
export const progressKey = (userId: string, recipeId: string) =>
  `${PROGRESS_PREFIX}${userId}:${recipeId}`

/** Sessions older than this are not offered for resuming any more. */
export const SESSION_MAX_AGE_MS = 14 * 24 * 3600 * 1000

export interface CookingSession {
  v: 1
  stepId: string | null
  stepIndex: number
  servings: number | null
  variantId: string | null
  updatedAt: number
}

export interface CookingProgress {
  checked: string[]
  done: string[]
}

const isIdList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string' && x.length <= 100)

export function parseProgress(raw: string | null | undefined): CookingProgress {
  try {
    const data = JSON.parse(raw ?? '{}') as Partial<CookingProgress> | null
    return {
      checked: isIdList(data?.checked) ? [...new Set(data.checked)] : [],
      done: isIdList(data?.done) ? [...new Set(data.done)] : [],
    }
  } catch {
    return { checked: [], done: [] }
  }
}

export function serializeProgress(p: CookingProgress): string {
  return JSON.stringify({ checked: p.checked, done: p.done })
}

/** Accepts a servings value from a query string or storage: positive, finite, at most 999. */
export function parseServings(value: unknown): number | null {
  const raw = Array.isArray(value) ? value[0] : value
  if (raw === null || raw === undefined || raw === '') return null
  const n = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.'))
  if (!Number.isFinite(n) || n <= 0 || n > 999) return null
  return Math.round(n * 100) / 100
}

export function parseCookingSession(
  raw: string | null | undefined,
  now: number,
): CookingSession | null {
  if (!raw) return null
  try {
    const d = JSON.parse(raw) as Partial<CookingSession> | null
    if (!d || d.v !== 1) return null
    if (typeof d.updatedAt !== 'number' || now - d.updatedAt > SESSION_MAX_AGE_MS) return null
    const stepIndex =
      typeof d.stepIndex === 'number' && Number.isInteger(d.stepIndex) && d.stepIndex >= 0
        ? d.stepIndex
        : 0
    return {
      v: 1,
      stepId: typeof d.stepId === 'string' && d.stepId.length <= 100 ? d.stepId : null,
      stepIndex,
      servings: parseServings(d.servings),
      variantId: typeof d.variantId === 'string' && d.variantId.length <= 100 ? d.variantId : null,
      updatedAt: d.updatedAt,
    }
  } catch {
    return null
  }
}

export function serializeCookingSession(s: Omit<CookingSession, 'v'>): string {
  return JSON.stringify({ v: 1, ...s })
}

/**
 * Finds the step to resume at. The step id wins (the step list differs between variants);
 * the stored index is only a fallback, clamped to the available steps.
 */
export function resolveStepIndex(
  session: Pick<CookingSession, 'stepId' | 'stepIndex'> | null,
  stepIds: string[],
): number {
  if (!session || !stepIds.length) return 0
  if (session.stepId) {
    const byId = stepIds.indexOf(session.stepId)
    if (byId >= 0) return byId
  }
  return Math.min(Math.max(0, session.stepIndex), stepIds.length - 1)
}

/** A session is worth offering when the cook got past the first step or finished a step. */
export function isResumable(
  session: CookingSession | null,
  stepIds: string[],
  done: string[],
): boolean {
  if (!session || !stepIds.length) return false
  return resolveStepIndex(session, stepIds) > 0 || done.some((id) => stepIds.includes(id))
}
