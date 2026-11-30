import {
  addTime,
  createTimer,
  isActive,
  markAlerted,
  MAX_TIMERS,
  parseTimers,
  pauseTimer,
  remainingMs,
  restartTimer,
  resumeTimer,
  serializeTimers,
  settleTimers,
  sortTimers,
  timerStorageKey,
  type CookingTimer,
  type NewTimerInput,
} from '~/utils/timers'

/**
 * Kitchen timers (MASTERPROMPT §20).
 *
 * One app-wide engine per page load: it outlives the component that first asked for it, so timers
 * keep ticking (and ringing) while the user browses other pages. State lives in localStorage
 * (`mise-timers:<userId>`) as absolute end timestamps and is re-read after reloads, app switches
 * and PWA updates; other tabs are kept in sync via the `storage` event.
 *
 * Honest limits: the browser only runs this code while Mise is open. On iOS in particular a web
 * app in the background is suspended – the timer stays correct (it is computed from the clock),
 * but the alarm can only sound once Mise is in the foreground again.
 */

const PREFS_KEY = 'mise-timer-prefs'
/** Ringing timers beep again every few seconds for this long after they finished. */
const RING_REPEAT_MS = 4000
const RING_WINDOW_MS = 90_000

type Permission = 'default' | 'granted' | 'denied' | 'unsupported'

function createEngine() {
  const nuxtApp = useNuxtApp()
  const t = nuxtApp.$i18n.t
  const { user } = useAuth()
  const scope = effectScope(true)

  return scope.run(() => {
    const timers = shallowRef<CookingTimer[]>([])
    const now = ref(Date.now())
    const announcement = ref('')
    const loaded = ref(false)

    const sound = ref(true)
    const notify = ref(false)
    const permission = ref<Permission>('unsupported')

    const key = computed(() => (user.value ? timerStorageKey(user.value.id) : null))

    // ---- persistence ------------------------------------------------------------------
    function read() {
      now.value = Date.now()
      try {
        timers.value = key.value ? parseTimers(localStorage.getItem(key.value), now.value) : []
      } catch {
        timers.value = []
      }
      loaded.value = true
      tick()
    }

    function write() {
      if (!key.value) return
      try {
        if (timers.value.length) localStorage.setItem(key.value, serializeTimers(timers.value))
        else localStorage.removeItem(key.value)
      } catch {
        // Storage full or blocked: timers still work for this page load.
      }
    }

    function commit(next: CookingTimer[]) {
      timers.value = next
      write()
    }

    function readPrefs() {
      try {
        const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}')
        sound.value = p.sound !== false
        notify.value = p.notify === true
      } catch {
        // defaults
      }
      permission.value = 'Notification' in window ? Notification.permission : 'unsupported'
    }
    function writePrefs() {
      try {
        localStorage.setItem(
          PREFS_KEY,
          JSON.stringify({ sound: sound.value, notify: notify.value }),
        )
      } catch {
        // ignore
      }
    }

    // ---- alarm ------------------------------------------------------------------------
    let audio: AudioContext | null = null
    let lastBeep = 0

    /** Audio may only start after a user gesture; every timer action is one. */
    function unlockAudio() {
      try {
        const Ctor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!Ctor) return
        audio ??= new Ctor()
        if (audio.state === 'suspended') void audio.resume().catch(() => {})
      } catch {
        audio = null
      }
    }

    function beep() {
      if (!sound.value || !audio || audio.state !== 'running') return
      try {
        const start = audio.currentTime + 0.02
        for (let i = 0; i < 3; i++) {
          const at = start + i * 0.28
          const osc = audio.createOscillator()
          const gain = audio.createGain()
          osc.type = 'sine'
          osc.frequency.value = i === 2 ? 1175 : 880
          gain.gain.setValueAtTime(0.0001, at)
          gain.gain.exponentialRampToValueAtTime(0.35, at + 0.02)
          gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.2)
          osc.connect(gain).connect(audio.destination)
          osc.start(at)
          osc.stop(at + 0.22)
        }
        lastBeep = Date.now()
      } catch {
        // Audio unavailable – the visual state and vibration remain.
      }
    }

    async function showNotification(timer: CookingTimer) {
      if (!notify.value || permission.value !== 'granted') return
      // While Mise is visible the tray, sound and vibration are enough.
      if (document.visibilityState === 'visible') return
      const title = t('cooking.timers.doneTitle', { label: timer.label })
      const options: NotificationOptions = {
        body: timer.recipeTitle ?? t('cooking.timers.doneBody'),
        tag: `mise-timer-${timer.id}`,
        icon: '/icons/pwa-192x192.png',
      }
      try {
        const reg = await navigator.serviceWorker?.getRegistration()
        if (reg) await reg.showNotification(title, options)
        else new Notification(title, options)
      } catch {
        // Some browsers only allow notifications from a service worker – nothing else to do.
      }
    }

    function alarm(finished: CookingTimer[]) {
      const recent = finished.filter((f) => now.value - (f.finishedAt ?? now.value) < 10 * 60_000)
      announcement.value = finished
        .map((f) => t('cooking.timers.doneAnnouncement', { label: f.label }))
        .join(' ')
      if (recent.length) {
        try {
          navigator.vibrate?.([400, 200, 400, 200, 800])
        } catch {
          // Vibration unsupported (e.g. iOS).
        }
        beep()
      }
      for (const f of finished) void showNotification(f)
    }

    // ---- clock ------------------------------------------------------------------------
    function tick() {
      now.value = Date.now()
      const { timers: settled, finished } = settleTimers(timers.value, now.value)
      if (finished.length) {
        commit(
          markAlerted(
            settled,
            finished.map((f) => f.id),
          ),
        )
        alarm(finished)
      } else if (settled !== timers.value) {
        commit(settled)
      }
      // Keep ringing while a timer has just finished and nobody reacted yet.
      const ringing = timers.value.some(
        (x) => x.status === 'done' && now.value - (x.finishedAt ?? 0) < RING_WINDOW_MS,
      )
      if (ringing && now.value - lastBeep >= RING_REPEAT_MS) beep()
    }

    const interval = useIntervalFn(tick, 250, { immediate: false })
    watch(
      () => timers.value.length > 0,
      (any) => (any ? interval.resume() : interval.pause()),
      { immediate: true },
    )
    // Background tabs throttle intervals; recompute immediately when the user comes back.
    useEventListener(document, 'visibilitychange', tick)
    useEventListener(window, 'pageshow', tick)
    useEventListener(window, 'focus', tick)
    useEventListener(window, 'storage', (e: StorageEvent) => {
      if (e.key === key.value) read()
      if (e.key === PREFS_KEY) readPrefs()
    })
    // After a reload no gesture has happened yet: unlock audio on the first interaction.
    useEventListener(window, 'pointerdown', unlockAudio, { passive: true, capture: true })
    useEventListener(window, 'keydown', unlockAudio, { passive: true, capture: true })

    watch(key, read)

    registerUpdateGuard({
      blockingReason: () => {
        const n = timers.value.filter(isActive).length
        return n ? t('cooking.timers.updateGuard', { n }, n) : null
      },
      persist: write,
    })

    readPrefs()
    if (nuxtApp.isHydrating) onNuxtReady(read)
    else read()

    // ---- actions ----------------------------------------------------------------------
    const update = (id: string, fn: (x: CookingTimer) => CookingTimer) => {
      unlockAudio()
      now.value = Date.now()
      commit(timers.value.map((x) => (x.id === id ? fn(x) : x)))
      tick()
    }

    function start(input: Omit<NewTimerInput, 'id'>): CookingTimer | null {
      unlockAudio()
      now.value = Date.now()
      if (timers.value.length >= MAX_TIMERS) return null
      const id =
        globalThis.crypto?.randomUUID?.() ?? `${now.value.toString(36)}-${Math.random()}`.slice(2)
      const timer = createTimer({ ...input, id }, now.value)
      commit([...timers.value, timer])
      announcement.value = t('cooking.timers.startedAnnouncement', { label: timer.label })
      return timer
    }

    function remove(id: string) {
      commit(timers.value.filter((x) => x.id !== id))
    }

    async function enableNotifications() {
      unlockAudio()
      if (!('Notification' in window)) return
      try {
        permission.value = await Notification.requestPermission()
      } catch {
        permission.value = Notification.permission
      }
      notify.value = permission.value === 'granted'
      writePrefs()
    }

    const sorted = computed(() => sortTimers(timers.value, now.value))

    return {
      timers: sorted,
      now: readonly(now),
      loaded: readonly(loaded),
      announcement: readonly(announcement),
      activeCount: computed(() => timers.value.filter(isActive).length),
      ringingCount: computed(() => timers.value.filter((x) => x.status === 'done').length),
      remaining: (timer: CookingTimer) => remainingMs(timer, now.value),
      findForStep: (recipeId: string, stepId: string, sourceId: string) =>
        timers.value.find(
          (x) => x.recipeId === recipeId && x.stepId === stepId && x.sourceId === sourceId,
        ) ?? null,
      start,
      pause: (id: string) => update(id, (x) => pauseTimer(x, now.value)),
      resume: (id: string) => update(id, (x) => resumeTimer(x, now.value)),
      addMinute: (id: string) => update(id, (x) => addTime(x, now.value)),
      restart: (id: string) => update(id, (x) => restartTimer(x, now.value)),
      cancel: remove,
      persist: write,
      unlockAudio,
      sound: computed({
        get: () => sound.value,
        set: (v: boolean) => {
          sound.value = v
          writePrefs()
          if (v) {
            unlockAudio()
            beep()
          }
        },
      }),
      notifications: {
        permission: readonly(permission),
        enabled: computed(() => notify.value && permission.value === 'granted'),
        enable: enableNotifications,
        disable: () => {
          notify.value = false
          writePrefs()
        },
      },
    }
  })!
}

export type TimerEngine = ReturnType<typeof createEngine>

let engine: TimerEngine | null = null

/** App-wide kitchen timers. On the server (SSR) it returns an empty, inert instance. */
export function useTimers(): TimerEngine {
  if (import.meta.server) return serverStub()
  engine ??= createEngine()
  return engine
}

function serverStub(): TimerEngine {
  const noop = () => {}
  return {
    timers: computed(() => []),
    now: readonly(ref(0)),
    loaded: readonly(ref(false)),
    announcement: readonly(ref('')),
    activeCount: computed(() => 0),
    ringingCount: computed(() => 0),
    remaining: () => 0,
    findForStep: () => null,
    start: () => null,
    pause: noop,
    resume: noop,
    addMinute: noop,
    restart: noop,
    cancel: noop,
    persist: noop,
    unlockAudio: noop,
    sound: computed({ get: () => true, set: noop }),
    notifications: {
      permission: readonly(ref<Permission>('unsupported')),
      enabled: computed(() => false),
      enable: async () => {},
      disable: noop,
    },
  }
}
