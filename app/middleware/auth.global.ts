const PUBLIC_ROUTES = new Set(['/login', '/register', '/setup'])

/** Every page except the auth screens requires a signed-in user. */
export default defineNuxtRouteMiddleware(async (to) => {
  const { user, loaded, refresh } = useAuth()
  if (!loaded.value) await refresh()

  if (PUBLIC_ROUTES.has(to.path)) {
    if (user.value) return navigateTo('/')
    return
  }
  // Unknown state (e.g. offline before the first successful check): do not lock the user out
  // of content already on the device; the server enforces authentication for every request.
  if (!loaded.value) return
  if (!user.value) {
    return navigateTo({ path: '/login', query: to.fullPath !== '/' ? { next: to.fullPath } : {} })
  }
})
