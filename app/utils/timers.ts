import { z } from 'zod'
import { formatSeconds } from '#shared/recipe'
import type { StepSettings } from '#shared/schemas/step-settings'

/**
 * Pure kitchen-timer logic (MASTERPROMPT §20, Timer).
 *
 * Timers never count down a stored "remaining seconds" value while running. A running timer
 * stores the absolute timestamp at which it ends (`endsAt`, epoch ms); the remaining time is
 * always derived from the current clock. That keeps timers correct after a reload, an app
 * switch, a PWA update or a throttled background tab: whatever happened in between, the next
 * look at `Date.now()` yields the right state.
 *
 * Every function here takes the current time as an argument, so it can be tested with a fake
 * clock and never touches browser APIs.
 */

export type TimerStatus = 'running' | 'paused' | 'done'

export interface CookingTimer {
  id: string
  label: string
  status: TimerStatus
  /** Configured length including added minutes (ms). */
  totalMs: number
  /** Running: absolute end time (epoch ms). Otherwise null. */
  endsAt: number | null
  /** Paused: time left (ms). Running/done: 0 – derive running time from `endsAt`. */
  remainingMs: number
  /** Done: the moment the timer reached zero (not when it was noticed). */
  finishedAt: number | null
  /** The completion alarm (sound, vibration, notification) was already delivered. */
  alerted: boolean
  createdAt: number
  /** Where the timer was started from, to link back and avoid duplicates. */
  recipeId?: string
  recipeTitle?: string
  stepId?: string
  /** Timer id within the step (`settings.timers[].id`) or "duration". */
  sourceId?: string
}

export interface NewTimerInput {
  id: string
  label: string
  seconds: number
  recipeId?: string
  recipeTitle?: string
  stepId?: string
  sourceId?: string
}

export const TIMER_STORAGE_PREFIX = 'mise-timers:'
export const timerStorageKey = (userId: string) => `${TIMER_STORAGE_PREFIX}${userId}`

/** Upper bound for a single timer (matches the recipe schema: 7 days). */
export const MAX_TIMER_MS = 7 * 24 * 3600 * 1000
/** More parallel timers than this are not useful in a kitchen and only clutter the tray. */
export const MAX_TIMERS = 20
/** Finished timers that were never dismissed are dropped after this long. */
export const DONE_RETENTION_MS = 12 * 3600 * 1000
export const ONE_MINUTE_MS = 60_000

const clampMs = (ms: number) => Math.min(MAX_TIMER_MS, Math.max(0, Math.round(ms)))

export function createTimer(input: NewTimerInput, now: number): CookingTimer {
  const totalMs = clampMs(input.seconds * 1000)
  return {
    id: input.id,
    label: input.label.trim().slice(0, 120) || '–',
    status: totalMs > 0 ? 'running' : 'done',
    totalMs,
    endsAt: totalMs > 0 ? now + totalMs : null,
    remainingMs: 0,
    finishedAt: totalMs > 0 ? null : now,
    alerted: false,
    createdAt: now,
    recipeId: input.recipeId,
    recipeTitle: input.recipeTitle,
    stepId: input.stepId,
    sourceId: input.sourceId,
  }
}

/** Time left in ms, never negative. */
export function remainingMs(timer: CookingTimer, now: number): number {
  if (timer.status === 'running') return Math.max(0, (timer.endsAt ?? now) - now)
  if (timer.status === 'paused') return Math.max(0, timer.remainingMs)
  return 0
}

/** How long a finished timer has been ringing / waiting (ms). */
export function overtimeMs(timer: CookingTimer, now: number): number {
  if (timer.status === 'done') return Math.max(0, now - (timer.finishedAt ?? now))
  if (timer.status === 'running' && timer.endsAt !== null) return Math.max(0, now - timer.endsAt)
  return 0
}

/** Fraction elapsed, 0…1 (for progress rings). */
export function progress(timer: CookingTimer, now: number): number {
  if (timer.status === 'done' || timer.totalMs <= 0) return 1
  return Math.min(1, Math.max(0, 1 - remainingMs(timer, now) / timer.totalMs))
}

export const isActive = (t: CookingTimer) => t.status === 'running' || t.status === 'paused'

export function pauseTimer(timer: CookingTimer, now: number): CookingTimer {
  if (timer.status !== 'running') return timer
  const left = remainingMs(timer, now)
  if (left <= 0) return finish(timer)
  return { ...timer, status: 'paused', endsAt: null, remainingMs: left }
}

export function resumeTimer(timer: CookingTimer, now: number): CookingTimer {
  if (timer.status !== 'paused') return timer
  return { ...timer, status: 'running', endsAt: now + timer.remainingMs, remainingMs: 0 }
}

/**
 * Adds time (default one minute). A finished timer starts again with just the added time –
 * the usual "one more minute" in the kitchen.
 */
export function addTime(timer: CookingTimer, now: number, ms = ONE_MINUTE_MS): CookingTimer {
  if (ms <= 0) return timer
  if (timer.status === 'running') {
    const left = remainingMs(timer, now)
    const add = Math.min(ms, MAX_TIMER_MS - left)
    return { ...timer, endsAt: now + left + add, totalMs: clampMs(timer.totalMs + add) }
  }
  if (timer.status === 'paused') {
    const add = Math.min(ms, MAX_TIMER_MS - timer.remainingMs)
    return {
      ...timer,
      remainingMs: timer.remainingMs + add,
      totalMs: clampMs(timer.totalMs + add),
    }
  }
  const add = clampMs(ms)
  return {
    ...timer,
    status: 'running',
    endsAt: now + add,
    remainingMs: 0,
    totalMs: add,
    finishedAt: null,
    alerted: false,
  }
}

/** Restarts a timer from its full configured length. */
export function restartTimer(timer: CookingTimer, now: number): CookingTimer {
  return {
    ...timer,
    status: 'running',
    endsAt: now + timer.totalMs,
    remainingMs: 0,
    finishedAt: null,
    alerted: false,
  }
}

function finish(timer: CookingTimer): CookingTimer {
  return {
    ...timer,
    status: 'done',
    finishedAt: timer.endsAt ?? timer.finishedAt,
    endsAt: null,
    remainingMs: 0,
  }
}

/**
 * Moves running timers whose end time has passed to `done`. Returns the same array instance
 * when nothing changed (cheap to call on every tick) and the timers that just finished and
 * still need their alarm.
 */
export function settleTimers(
  timers: CookingTimer[],
  now: number,
): { timers: CookingTimer[]; finished: CookingTimer[] } {
  let changed = false
  const next = timers
    .map((t) => {
      if (t.status === 'running' && t.endsAt !== null && t.endsAt <= now) {
        changed = true
        return finish(t)
      }
      return t
    })
    .filter((t) => {
      // Forgotten finished timers do not linger forever.
      const stale = t.status === 'done' && now - (t.finishedAt ?? now) > DONE_RETENTION_MS
      if (stale) changed = true
      return !stale
    })
  const result = changed ? next : timers
  return { timers: result, finished: result.filter((t) => t.status === 'done' && !t.alerted) }
}

export function markAlerted(timers: CookingTimer[], ids: string[]): CookingTimer[] {
  if (!ids.length) return timers
  return timers.map((t) => (ids.includes(t.id) ? { ...t, alerted: true } : t))
}

/** Order for display: ringing first, then by time left, paused after running. */
export function sortTimers(timers: CookingTimer[], now: number): CookingTimer[] {
  const rank = { done: 0, running: 1, paused: 2 } as const
  return [...timers].sort(
    (a, b) =>
      rank[a.status] - rank[b.status] ||
      remainingMs(a, now) - remainingMs(b, now) ||
      a.createdAt - b.createdAt,
  )
}

export interface StepTimerSpec {
  /** `settings.timers[].id`, or "duration" for the step duration. */
  sourceId: string
  label: string
  seconds: number
  maxSeconds?: number
}

/**
 * Timers a step offers: every `settings.timers` entry, or – when there is none – the step
 * duration. Appliances such as a Thermomix time short steps themselves, so durations under a
 * minute on appliance steps get no timer.
 */
export function stepTimerSpecs(
  settings: StepSettings | undefined,
  fallbackLabel: string,
): StepTimerSpec[] {
  if (settings?.timers?.length) {
    return settings.timers.map((x) => ({
      sourceId: x.id,
      label: x.label ?? fallbackLabel,
      seconds: x.seconds,
      maxSeconds: x.maxSeconds,
    }))
  }
  const d = settings?.duration
  if (d && d.min > 0 && (!settings?.appliance || d.min >= 60)) {
    return [{ sourceId: 'duration', label: fallbackLabel, seconds: d.min, maxSeconds: d.max }]
  }
  return []
}

/** "04:59" / "1:02:03" – rounded up so a timer only shows 00:00 when it is really done. */
export function formatTimerClock(ms: number): string {
  return formatSeconds(Math.ceil(Math.max(0, ms) / 1000), { style: 'clock' })
}

// ---- persistence -------------------------------------------------------------------------

const StoredTimer = z.object({
  id: z.string().min(1).max(100),
  label: z.string().max(200),
  status: z.enum(['running', 'paused', 'done']),
  totalMs: z.number().finite().min(0).max(MAX_TIMER_MS),
  endsAt: z.number().finite().nullable(),
  remainingMs: z.number().finite().min(0).max(MAX_TIMER_MS),
  finishedAt: z.number().finite().nullable(),
  alerted: z.boolean(),
  createdAt: z.number().finite(),
  recipeId: z.string().max(100).optional(),
  recipeTitle: z.string().max(300).optional(),
  stepId: z.string().max(100).optional(),
  sourceId: z.string().max(100).optional(),
})

const STORAGE_VERSION = 1

export function serializeTimers(timers: CookingTimer[]): string {
  return JSON.stringify({ v: STORAGE_VERSION, timers })
}

/**
 * Reads timers from storage. Anything malformed is dropped silently rather than breaking the
 * cooking mode; inconsistent states are repaired (e.g. a running timer without end time).
 */
export function parseTimers(raw: string | null | undefined, now: number): CookingTimer[] {
  if (!raw) return []
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return []
  }
  if (!data || typeof data !== 'object') return []
  const { v, timers } = data as { v?: unknown; timers?: unknown }
  if (v !== STORAGE_VERSION || !Array.isArray(timers)) return []

  const result: CookingTimer[] = []
  const seen = new Set<string>()
  for (const item of timers) {
    const parsed = StoredTimer.safeParse(item)
    if (!parsed.success || seen.has(parsed.data.id)) continue
    const t = parsed.data as CookingTimer
    if (t.status === 'running') {
      // End times far in the future cannot come from a valid timer (clock tampering).
      if (t.endsAt === null || t.endsAt - now > MAX_TIMER_MS) continue
    }
    if (t.status === 'paused' && t.remainingMs <= 0) {
      result.push({ ...t, status: 'done', finishedAt: now, endsAt: null })
    } else if (t.status === 'done') {
      result.push({ ...t, endsAt: null, remainingMs: 0, finishedAt: t.finishedAt ?? now })
    } else {
      result.push(t)
    }
    seen.add(t.id)
    if (result.length >= MAX_TIMERS) break
  }
  return settleTimers(result, now).timers
}
