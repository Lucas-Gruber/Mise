/**
 * Controlled PWA update flow (MASTERPROMPT §29).
 *
 * A waiting service worker is never activated automatically. Features that hold state which
 * must survive a reload (editor drafts, running timers, cooking mode, pending sync) register an
 * update guard. Before reloading, every guard gets the chance to persist its state; guards that
 * report a blocking reason are shown to the user, who decides whether to update anyway.
 */
export interface UpdateGuard {
  /** Human-readable reason shown to the user, or null if nothing is at stake. */
  blockingReason: () => string | null
  /** Persist restorable state before the reload. */
  persist?: () => void | Promise<void>
}

const guards = new Set<UpdateGuard>()

export function registerUpdateGuard(guard: UpdateGuard) {
  guards.add(guard)
  if (getCurrentInstance()) onScopeDispose(() => guards.delete(guard))
  return () => guards.delete(guard)
}

export function usePwaUpdate() {
  const nuxtApp = useNuxtApp()
  const pwa = nuxtApp.$pwa
  const dismissed = useState('mise-pwa-update-dismissed', () => false)
  const updating = ref(false)

  const updateAvailable = computed(() => Boolean(pwa?.needRefresh) && !dismissed.value)

  const blockingReasons = () =>
    [...guards].map((g) => g.blockingReason()).filter((r): r is string => Boolean(r))

  async function applyUpdate() {
    if (!pwa || updating.value) return
    updating.value = true
    try {
      for (const guard of guards) await guard.persist?.()
      // Activates the waiting worker and reloads once it has taken control.
      await pwa.updateServiceWorker(true)
    } finally {
      updating.value = false
    }
  }

  return {
    updateAvailable,
    updating: readonly(updating),
    blockingReasons,
    applyUpdate,
    dismiss: () => (dismissed.value = true),
  }
}
