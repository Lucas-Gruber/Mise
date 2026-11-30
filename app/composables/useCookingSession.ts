import {
  cookingSessionKey,
  parseCookingSession,
  parseProgress,
  progressKey,
  serializeCookingSession,
  serializeProgress,
  type CookingSession,
} from '~/utils/cooking-session'

/**
 * Device-local cooking session for one recipe (see utils/cooking-session for the storage format).
 *
 * `checked` and `done` are the same lists the recipe detail page shows, stored under the same
 * key, so both views always agree. Everything is read after mount (no hydration mismatch) and
 * written on change; storage failures only mean that progress is not remembered.
 */
export function useCookingSession(recipeId: MaybeRefOrGetter<string>) {
  const { user } = useAuth()
  const checked = ref<string[]>([])
  const done = ref<string[]>([])
  /** The session as it was found when cooking mode opened (for the resume offer). */
  const saved = ref<CookingSession | null>(null)
  const ready = ref(false)

  const keys = computed(() => {
    const uid = user.value?.id
    return uid
      ? {
          session: cookingSessionKey(uid, toValue(recipeId)),
          progress: progressKey(uid, toValue(recipeId)),
        }
      : null
  })

  function load() {
    if (!keys.value) return
    try {
      const p = parseProgress(localStorage.getItem(keys.value.progress))
      checked.value = p.checked
      done.value = p.done
      saved.value = parseCookingSession(localStorage.getItem(keys.value.session), Date.now())
    } catch {
      // Storage unavailable.
    }
    ready.value = true
  }

  function writeProgress() {
    if (!keys.value || !ready.value) return
    try {
      localStorage.setItem(
        keys.value.progress,
        serializeProgress({ checked: checked.value, done: done.value }),
      )
    } catch {
      // ignore
    }
  }

  function saveSession(s: Omit<CookingSession, 'v' | 'updatedAt'>) {
    if (!keys.value || !ready.value) return
    try {
      localStorage.setItem(
        keys.value.session,
        serializeCookingSession({ ...s, updatedAt: Date.now() }),
      )
    } catch {
      // ignore
    }
  }

  function clearSession() {
    saved.value = null
    if (!keys.value) return
    try {
      localStorage.removeItem(keys.value.session)
    } catch {
      // ignore
    }
  }

  onMounted(load)
  watch([checked, done], writeProgress)

  return { checked, done, saved, ready, saveSession, clearSession, writeProgress }
}

/** Reads the stored session without keeping state – for the entry button on the recipe page. */
export function readCookingSession(userId: string, recipeId: string) {
  try {
    return {
      session: parseCookingSession(
        localStorage.getItem(cookingSessionKey(userId, recipeId)),
        Date.now(),
      ),
      progress: parseProgress(localStorage.getItem(progressKey(userId, recipeId))),
    }
  } catch {
    return { session: null, progress: { checked: [], done: [] } }
  }
}
