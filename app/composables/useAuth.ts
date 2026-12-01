import type { AuthConfigInfo, LoginInput, RegisterInput, SessionInfo } from '#shared/schemas/auth'

export type SessionUser = NonNullable<SessionInfo['user']>

/**
 * Client-side view of the current session. The session itself lives in an httpOnly cookie; the
 * server is the only source of truth for authentication and permissions.
 */
export function useAuth() {
  const user = useState<SessionUser | null>('mise-auth-user', () => null)
  const loaded = useState('mise-auth-loaded', () => false)
  const requestFetch = useRequestFetch()

  async function refresh() {
    try {
      const info = await requestFetch<SessionInfo>('/api/v1/auth/session')
      user.value = info.user
      loaded.value = true
    } catch (error) {
      // Offline or server unreachable: keep the last known state instead of logging out.
      if (!loaded.value) loaded.value = isNetworkError(error) ? false : true
    }
    return user.value
  }

  async function login(input: LoginInput) {
    await $fetch('/api/v1/auth/login', { method: 'POST', body: input })
    await refresh()
  }

  async function register(input: RegisterInput) {
    await $fetch('/api/v1/auth/register', { method: 'POST', body: input })
    await refresh()
  }

  async function logout() {
    await $fetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => {})
    user.value = null
    await clearPrivateClientData()
    await navigateTo('/login')
  }

  return { user, loaded, refresh, login, register, logout }
}

export function useAuthConfig() {
  return useFetch<AuthConfigInfo>('/api/v1/auth/config', { key: 'mise-auth-config' })
}

function isNetworkError(error: unknown) {
  const status = (error as { statusCode?: number; status?: number })?.statusCode
  return status === undefined
}

/** Removes private, user-specific data cached on this device (MASTERPROMPT §8). */
export async function clearPrivateClientData() {
  if (!import.meta.client) return
  try {
    if ('caches' in window) {
      const keys = await caches.keys()
      await Promise.all(keys.filter((k) => k.startsWith('mise-pages')).map((k) => caches.delete(k)))
    }
  } catch {
    // Cache API unavailable – nothing to clear.
  }
  try {
    // Device-local editor drafts and cooking progress belong to the signed-out user.
    for (const key of Object.keys(localStorage)) {
      if (
        key.startsWith('mise-editor-draft:') ||
        key.startsWith('mise-progress:') ||
        key.startsWith('mise-cooking:') ||
        key.startsWith('mise-timers:') ||
        key.startsWith('mise-shopping') ||
        key.startsWith('mise-offline:')
      ) {
        localStorage.removeItem(key)
      }
    }
  } catch {
    // Storage unavailable.
  }
}

/** Extracts a user-facing message from an API error response. */
export function apiErrorMessage(error: unknown, fallback: string): string {
  const data = (error as { data?: { data?: { error?: { message?: string } }; message?: string } })
    ?.data
  return data?.data?.error?.message ?? data?.message ?? fallback
}

export function apiErrorCode(error: unknown): string | undefined {
  return (error as { data?: { data?: { error?: { code?: string } } } })?.data?.data?.error?.code
}
