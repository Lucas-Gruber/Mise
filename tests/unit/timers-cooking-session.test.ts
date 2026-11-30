import { describe, expect, it } from 'vitest'
import {
  cookingSessionKey,
  isResumable,
  parseCookingSession,
  parseProgress,
  parseServings,
  progressKey,
  resolveStepIndex,
  serializeCookingSession,
  serializeProgress,
  SESSION_MAX_AGE_MS,
} from '../../app/utils/cooking-session'

const NOW = Date.UTC(2026, 10, 30, 12)
const steps = ['s-knead', 's-rise', 's-filling', 's-roll', 's-bake', 's-glaze']

describe('cooking session storage', () => {
  it('uses per-user, per-recipe keys compatible with the recipe page', () => {
    expect(cookingSessionKey('u1', 'r1')).toBe('mise-cooking:u1:r1')
    expect(progressKey('u1', 'r1')).toBe('mise-progress:u1:r1')
  })

  it('round-trips a session', () => {
    const raw = serializeCookingSession({
      stepId: 's-bake',
      stepIndex: 4,
      servings: 24,
      variantId: 'tm',
      updatedAt: NOW,
    })
    expect(parseCookingSession(raw, NOW + 1000)).toEqual({
      v: 1,
      stepId: 's-bake',
      stepIndex: 4,
      servings: 24,
      variantId: 'tm',
      updatedAt: NOW,
    })
  })

  it('ignores stale, foreign or broken sessions', () => {
    const raw = serializeCookingSession({
      stepId: 'x',
      stepIndex: 1,
      servings: null,
      variantId: null,
      updatedAt: NOW,
    })
    expect(parseCookingSession(raw, NOW + SESSION_MAX_AGE_MS + 1)).toBeNull()
    expect(parseCookingSession('{"v":2}', NOW)).toBeNull()
    expect(parseCookingSession('nope', NOW)).toBeNull()
    expect(parseCookingSession(null, NOW)).toBeNull()
    const repaired = parseCookingSession(
      JSON.stringify({ v: 1, stepIndex: -3, servings: 'abc', stepId: 5, updatedAt: NOW }),
      NOW,
    )
    expect(repaired).toMatchObject({ stepIndex: 0, servings: null, stepId: null })
  })

  it('reads the progress format of the recipe page', () => {
    const raw = serializeProgress({ checked: ['flour', 'flour'], done: ['s-knead'] })
    expect(parseProgress(raw)).toEqual({ checked: ['flour'], done: ['s-knead'] })
    expect(parseProgress('{"checked":"x","done":[1]}')).toEqual({ checked: [], done: [] })
    expect(parseProgress('broken')).toEqual({ checked: [], done: [] })
    expect(parseProgress(null)).toEqual({ checked: [], done: [] })
  })

  it('validates servings from query strings', () => {
    expect(parseServings('24')).toBe(24)
    expect(parseServings(['6', '8'])).toBe(6)
    expect(parseServings('1,5')).toBe(1.5)
    expect(parseServings(3)).toBe(3)
    for (const bad of ['0', '-2', 'abc', '', undefined, null, '100000', 'Infinity']) {
      expect(parseServings(bad)).toBeNull()
    }
  })
})

describe('resuming', () => {
  const session = (stepId: string | null, stepIndex: number) => ({
    v: 1 as const,
    stepId,
    stepIndex,
    servings: null,
    variantId: null,
    updatedAt: NOW,
  })

  it('finds the step by id first (step lists differ between variants)', () => {
    expect(resolveStepIndex(session('s-bake', 1), steps)).toBe(4)
  })

  it('falls back to the clamped index', () => {
    expect(resolveStepIndex(session('gone', 2), steps)).toBe(2)
    expect(resolveStepIndex(session('gone', 99), steps)).toBe(5)
    expect(resolveStepIndex(null, steps)).toBe(0)
    expect(resolveStepIndex(session('s-bake', 3), [])).toBe(0)
  })

  it('offers resuming only when there is progress', () => {
    expect(isResumable(null, steps, [])).toBe(false)
    expect(isResumable(session('s-knead', 0), steps, [])).toBe(false)
    expect(isResumable(session('s-knead', 0), steps, ['s-knead'])).toBe(true)
    expect(isResumable(session('s-roll', 3), steps, [])).toBe(true)
    expect(isResumable(session('s-knead', 0), steps, ['other-recipe-step'])).toBe(false)
  })
})
