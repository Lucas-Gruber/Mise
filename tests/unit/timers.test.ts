import { describe, expect, it } from 'vitest'
import {
  addTime,
  createTimer,
  DONE_RETENTION_MS,
  formatTimerClock,
  isActive,
  markAlerted,
  MAX_TIMER_MS,
  MAX_TIMERS,
  overtimeMs,
  parseTimers,
  pauseTimer,
  progress,
  remainingMs,
  restartTimer,
  resumeTimer,
  serializeTimers,
  settleTimers,
  sortTimers,
  stepTimerSpecs,
  timerStorageKey,
  type CookingTimer,
} from '../../app/utils/timers'

/** Fake clock: every test controls time explicitly. */
const T0 = Date.UTC(2026, 10, 30, 12, 0, 0)
const sec = (n: number) => n * 1000
const min = (n: number) => n * 60_000

const make = (seconds = 300, now = T0, extra: Partial<Parameters<typeof createTimer>[0]> = {}) =>
  createTimer({ id: extra.id ?? 'a', label: 'Backen', seconds, ...extra }, now)

describe('timer state machine', () => {
  it('starts running with an absolute end time', () => {
    const t = make(300)
    expect(t.status).toBe('running')
    expect(t.endsAt).toBe(T0 + sec(300))
    expect(t.totalMs).toBe(sec(300))
    expect(remainingMs(t, T0)).toBe(sec(300))
    expect(remainingMs(t, T0 + sec(100))).toBe(sec(200))
    expect(isActive(t)).toBe(true)
  })

  it('derives remaining time from the clock, also after long gaps (backgrounded tab)', () => {
    const t = make(300)
    expect(remainingMs(t, T0 + min(60))).toBe(0)
    expect(overtimeMs(t, T0 + sec(310))).toBe(sec(10))
  })

  it('pauses and resumes without losing or gaining time', () => {
    let t = make(300)
    t = pauseTimer(t, T0 + sec(100))
    expect(t.status).toBe('paused')
    expect(t.endsAt).toBeNull()
    expect(remainingMs(t, T0 + min(30))).toBe(sec(200))
    t = resumeTimer(t, T0 + min(30))
    expect(t.status).toBe('running')
    expect(t.endsAt).toBe(T0 + min(30) + sec(200))
    expect(remainingMs(t, T0 + min(30) + sec(50))).toBe(sec(150))
  })

  it('ignores pause on a non-running and resume on a non-paused timer', () => {
    const running = make(60)
    expect(resumeTimer(running, T0)).toBe(running)
    const paused = pauseTimer(running, T0 + sec(10))
    expect(pauseTimer(paused, T0 + sec(20))).toBe(paused)
  })

  it('pausing an already expired timer finishes it', () => {
    const t = pauseTimer(make(60), T0 + sec(61))
    expect(t.status).toBe('done')
    expect(t.finishedAt).toBe(T0 + sec(60))
  })

  it('adds one minute to running, paused and finished timers', () => {
    const running = addTime(make(60), T0 + sec(30))
    expect(remainingMs(running, T0 + sec(30))).toBe(sec(90))
    expect(running.totalMs).toBe(sec(120))

    const paused = addTime(pauseTimer(make(60), T0 + sec(30)), T0 + sec(40))
    expect(remainingMs(paused, T0 + sec(500))).toBe(sec(90))

    const done = settleTimers([make(60)], T0 + sec(70)).timers[0]!
    const again = addTime(markAlerted([done], ['a'])[0]!, T0 + sec(80))
    expect(again.status).toBe('running')
    expect(again.alerted).toBe(false)
    expect(again.finishedAt).toBeNull()
    expect(remainingMs(again, T0 + sec(80))).toBe(sec(60))
  })

  it('never exceeds the maximum timer length', () => {
    const t = addTime(make(MAX_TIMER_MS / 1000 - 30), T0, min(5))
    expect(remainingMs(t, T0)).toBe(MAX_TIMER_MS)
  })

  it('restarts from the full length', () => {
    const done = settleTimers([make(120)], T0 + sec(200)).timers[0]!
    const t = restartTimer(done, T0 + sec(300))
    expect(t.status).toBe('running')
    expect(remainingMs(t, T0 + sec(300))).toBe(sec(120))
  })

  it('reports progress between 0 and 1', () => {
    const t = make(100)
    expect(progress(t, T0)).toBe(0)
    expect(progress(t, T0 + sec(25))).toBeCloseTo(0.25)
    expect(progress(t, T0 + sec(500))).toBe(1)
  })
})

describe('settleTimers', () => {
  it('finishes expired timers at their end time and reports them once', () => {
    const timers = [make(60, T0, { id: 'a' }), make(600, T0, { id: 'b' })]
    const { timers: next, finished } = settleTimers(timers, T0 + sec(90))
    expect(next[0]!.status).toBe('done')
    expect(next[0]!.finishedAt).toBe(T0 + sec(60))
    expect(next[1]!.status).toBe('running')
    expect(finished.map((f) => f.id)).toEqual(['a'])

    const alerted = markAlerted(next, ['a'])
    expect(settleTimers(alerted, T0 + sec(95)).finished).toEqual([])
  })

  it('returns the same array when nothing changed', () => {
    const timers = [make(60)]
    expect(settleTimers(timers, T0 + sec(10)).timers).toBe(timers)
  })

  it('drops finished timers that were forgotten for a long time', () => {
    const done = settleTimers([make(60)], T0 + sec(60)).timers
    expect(settleTimers(done, T0 + sec(60) + DONE_RETENTION_MS + 1).timers).toEqual([])
  })

  it('sorts ringing timers first, then by time left', () => {
    const a = make(600, T0, { id: 'long' })
    const b = make(60, T0, { id: 'short' })
    const c = pauseTimer(make(30, T0, { id: 'paused' }), T0 + sec(1))
    const d = settleTimers([make(10, T0, { id: 'done' })], T0 + sec(20)).timers[0]!
    expect(sortTimers([a, b, c, d], T0 + sec(20)).map((t) => t.id)).toEqual([
      'done',
      'short',
      'long',
      'paused',
    ])
  })
})

describe('timer persistence', () => {
  it('round-trips through storage and stays correct after a "reload"', () => {
    const stored = serializeTimers([make(300, T0, { recipeId: 'r1', stepId: 's1' })])
    const later = T0 + sec(120)
    const [t] = parseTimers(stored, later)
    expect(t!.recipeId).toBe('r1')
    expect(remainingMs(t!, later)).toBe(sec(180))
  })

  it('settles timers that ended while the app was closed', () => {
    const stored = serializeTimers([make(60)])
    const [t] = parseTimers(stored, T0 + min(10))
    expect(t!.status).toBe('done')
    expect(t!.alerted).toBe(false)
    expect(t!.finishedAt).toBe(T0 + sec(60))
  })

  it('rejects malformed data instead of throwing', () => {
    expect(parseTimers(null, T0)).toEqual([])
    expect(parseTimers('not json', T0)).toEqual([])
    expect(parseTimers('{"v":2,"timers":[]}', T0)).toEqual([])
    expect(parseTimers('{"v":1,"timers":{}}', T0)).toEqual([])
    const good = make(60, T0, { id: 'ok' })
    const raw = JSON.stringify({
      v: 1,
      timers: [
        { ...good, id: 'bad-status', status: 'ticking' },
        { ...good, id: 'neg', totalMs: -5 },
        { ...good, id: 'no-end', endsAt: null },
        { ...good, id: 'far-future', endsAt: T0 + MAX_TIMER_MS * 2 },
        good,
        { ...good }, // duplicate id
        'garbage',
      ],
    })
    expect(parseTimers(raw, T0).map((t) => t.id)).toEqual(['ok'])
  })

  it('repairs a paused timer without time left', () => {
    const paused: CookingTimer = { ...pauseTimer(make(60), T0 + sec(10)), remainingMs: 0 }
    const [t] = parseTimers(serializeTimers([paused]), T0 + sec(20))
    expect(t!.status).toBe('done')
  })

  it('caps the number of restored timers', () => {
    const many = Array.from({ length: MAX_TIMERS + 5 }, (_, i) => make(60, T0, { id: `t${i}` }))
    expect(parseTimers(serializeTimers(many), T0)).toHaveLength(MAX_TIMERS)
  })

  it('separates storage per user', () => {
    expect(timerStorageKey('u1')).toBe('mise-timers:u1')
    expect(timerStorageKey('u1')).not.toBe(timerStorageKey('u2'))
  })
})

describe('formatting and step specs', () => {
  it('formats the clock rounded up', () => {
    expect(formatTimerClock(sec(299) + 1)).toBe('05:00')
    expect(formatTimerClock(1)).toBe('00:01')
    expect(formatTimerClock(0)).toBe('00:00')
    expect(formatTimerClock(-5)).toBe('00:00')
    expect(formatTimerClock(min(65))).toBe('1:05:00')
  })

  it('offers the step timers, else the duration', () => {
    expect(
      stepTimerSpecs(
        { timers: [{ id: 't-bake', label: 'Backen', seconds: 1200, maxSeconds: 1500 }] },
        'Schritt 5',
      ),
    ).toEqual([{ sourceId: 't-bake', label: 'Backen', seconds: 1200, maxSeconds: 1500 }])
    expect(stepTimerSpecs({ timers: [{ id: 'x', seconds: 60 }] }, 'Kneten')[0]!.label).toBe(
      'Kneten',
    )
    expect(stepTimerSpecs({ duration: { min: 600, kind: 'active' } }, 'Schritt 1')).toEqual([
      { sourceId: 'duration', label: 'Schritt 1', seconds: 600, maxSeconds: undefined },
    ])
    expect(stepTimerSpecs(undefined, 'x')).toEqual([])
  })

  it('skips short appliance durations (the device times them itself)', () => {
    const tm = { equipmentKey: 'thermomix_tm6' as const, speed: 4 }
    expect(stepTimerSpecs({ duration: { min: 20 }, appliance: tm }, 'x')).toEqual([])
    expect(stepTimerSpecs({ duration: { min: 180 }, appliance: tm }, 'x')).toHaveLength(1)
  })
})
