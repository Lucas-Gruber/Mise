import type { RecipeDocument } from '#shared/schemas/recipe'

/**
 * "Make available offline" for a whole cookbook: loads the cookbook, every recipe (data,
 * private notes, recipe page, cooking mode) and their images while online. The service worker
 * caches API responses and images; pages are put into the page cache directly. Everything lives
 * in caches prefixed "mise-pages", which signing out deletes.
 */
const KEY = (cookbookId: string) => `mise-offline:${cookbookId}`

export interface OfflineState {
  savedAt: string
  recipeCount: number
  recipeIds: string[]
}

function readState(cookbookId: string): OfflineState | null {
  try {
    const raw = localStorage.getItem(KEY(cookbookId))
    return raw ? (JSON.parse(raw) as OfflineState) : null
  } catch {
    return null
  }
}

/** Media ids of the cover/gallery and all step images of a recipe document. */
export function recipeMediaIds(doc: Pick<RecipeDocument, 'images' | 'steps' | 'phases'>) {
  const ids = new Set<string>()
  for (const img of doc.images ?? []) if (img.mediaId) ids.add(img.mediaId)
  const steps = [...(doc.steps ?? []), ...(doc.phases ?? []).flatMap((p) => p.steps)]
  for (const step of steps)
    for (const img of step.images ?? []) if (img.mediaId) ids.add(img.mediaId)
  return [...ids]
}

export function useOfflineCookbook(cookbookId: MaybeRefOrGetter<string>) {
  const state = ref<OfflineState | null>(null)
  const progress = ref<{ done: number; total: number } | null>(null)
  const supported = ref(false)
  onMounted(() => {
    // API responses are cached by the service worker, so it must control this page.
    supported.value = 'caches' in window && Boolean(navigator.serviceWorker?.controller)
    state.value = readState(toValue(cookbookId))
  })

  async function save(): Promise<{ ok: number; failed: number }> {
    const id = toValue(cookbookId)
    const pageCache = await caches.open('mise-pages')
    const get = (url: string) => fetch(url, { credentials: 'same-origin' })
    const page = async (url: string) => {
      // Stored like the service worker stores visited pages, so cold starts work offline.
      const res = await get(url)
      if (res.ok) await pageCache.put(url, res)
    }
    await Promise.all([
      get(`/api/v1/cookbooks/${id}`),
      get(`/api/v1/cookbooks/${id}/chapters`),
      get('/api/v1/categories'),
      page(`/cookbooks/${id}`),
    ])
    const { items } = (await (await get(`/api/v1/cookbooks/${id}/recipes`)).json()) as {
      items: { id: string }[]
    }
    progress.value = { done: 0, total: items.length }
    let ok = 0
    let failed = 0
    const saved: string[] = []
    for (const { id: recipeId } of items) {
      try {
        const res = await get(`/api/v1/recipes/${recipeId}`)
        if (!res.ok) throw new Error(String(res.status))
        const doc = (await res.json()) as RecipeDocument
        await Promise.all([
          get(`/api/v1/recipes/${recipeId}/me`),
          page(`/recipes/${recipeId}`),
          page(`/recipes/${recipeId}/cook`),
          ...recipeMediaIds(doc).flatMap((m) => [
            get(`/api/v1/media/${m}/w640`),
            get(`/api/v1/media/${m}/w1280`),
          ]),
        ])
        ok++
        saved.push(recipeId)
      } catch {
        failed++
      }
      progress.value = { done: ok + failed, total: items.length }
    }
    state.value = { savedAt: new Date().toISOString(), recipeCount: ok, recipeIds: saved }
    try {
      localStorage.setItem(KEY(id), JSON.stringify(state.value))
    } catch {
      // Storage unavailable: the data is cached anyway, only the badge is missing.
    }
    progress.value = null
    return { ok, failed }
  }

  /** Removes this cookbook's pages and data from the device (shared images stay cached). */
  async function forget() {
    const id = toValue(cookbookId)
    const recipeIds = state.value?.recipeIds ?? []
    try {
      const [pages, api] = await Promise.all([
        caches.open('mise-pages'),
        caches.open('mise-pages-api'),
      ])
      await Promise.all([
        pages.delete(`/cookbooks/${id}`),
        ...recipeIds.flatMap((r) => [
          pages.delete(`/recipes/${r}`),
          pages.delete(`/recipes/${r}/cook`),
        ]),
        ...[
          `/api/v1/cookbooks/${id}`,
          `/api/v1/cookbooks/${id}/recipes`,
          `/api/v1/cookbooks/${id}/chapters`,
        ].map((u) => api.delete(u)),
        ...recipeIds.flatMap((r) => [
          api.delete(`/api/v1/recipes/${r}`),
          api.delete(`/api/v1/recipes/${r}/me`),
        ]),
      ])
    } catch {
      // Cache API unavailable.
    }
    state.value = null
    try {
      localStorage.removeItem(KEY(toValue(cookbookId)))
    } catch {
      // ignore
    }
  }

  return { state, progress, supported, save, forget }
}
