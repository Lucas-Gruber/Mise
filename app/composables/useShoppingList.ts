import { uuidv7 } from 'uuidv7'
import type {
  ShoppingItem,
  ShoppingListState,
  ShoppingListSummary,
  ShoppingOp,
} from '#shared/schemas/shopping'

interface CachedList {
  items: ShoppingItem[]
  changeSeq: number
  /** Operations not yet confirmed by the server (made offline or in flight). */
  queue: ShoppingOp[]
  list: ShoppingListSummary | null
}

const CACHE_PREFIX = 'mise-shopping:'
const SYNC_INTERVAL_MS = 20_000

function readCache(key: string): CachedList | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CachedList
    return Array.isArray(parsed.items) && Array.isArray(parsed.queue) ? parsed : null
  } catch {
    return null
  }
}

function writeCache(key: string, value: CachedList) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage full or unavailable: the list still works while the page is open.
  }
}

/** Applies an operation locally (optimistic UI, identical semantics to the server). */
function applyLocal(items: ShoppingItem[], op: ShoppingOp): ShoppingItem[] {
  switch (op.type) {
    case 'upsert': {
      const existing = items.find((i) => i.id === op.item.id)
      const next: ShoppingItem = {
        id: op.item.id,
        name: op.item.name,
        quantity: (op.item.quantity as ShoppingItem['quantity']) ?? null,
        category: op.item.category ?? existing?.category ?? null,
        note: op.item.note ?? null,
        checked: op.item.checked ?? false,
        sortKey: existing?.sortKey ?? `~${Date.now()}`,
        sources: existing?.sources ?? [],
        deleted: false,
        changeSeq: existing?.changeSeq ?? 0,
      }
      return existing ? items.map((i) => (i.id === next.id ? next : i)) : [...items, next]
    }
    case 'check':
      return items.map((i) => (i.id === op.id ? { ...i, checked: op.checked } : i))
    case 'delete':
      return items.filter((i) => i.id !== op.id)
    case 'clearChecked':
      return items.filter((i) => !i.checked)
  }
}

function mergeServer(items: ShoppingItem[], state: ShoppingListState): ShoppingItem[] {
  if (state.full) return state.items.filter((i) => !i.deleted)
  const byId = new Map(items.map((i) => [i.id, i]))
  for (const item of state.items) {
    if (item.deleted) byId.delete(item.id)
    else byId.set(item.id, item)
  }
  return [...byId.values()].sort((a, b) =>
    a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : 0,
  )
}

/**
 * Offline-first shopping list: renders from the device cache immediately, queues changes while
 * offline and syncs them (plus other members' changes) when a connection is available.
 */
export function useShoppingList(listId: Ref<string | null>) {
  const { user } = useAuth()
  const online = useOnline()
  const items = ref<ShoppingItem[]>([])
  const list = ref<ShoppingListSummary | null>(null)
  const pending = ref(0)
  const syncing = ref(false)
  const lastError = ref<string | null>(null)
  let changeSeq = -1
  let queue: ShoppingOp[] = []

  const cacheKey = computed(() => `${CACHE_PREFIX}${user.value?.id}:${listId.value}`)
  const persist = () => {
    pending.value = queue.length
    writeCache(cacheKey.value, { items: items.value, changeSeq, queue, list: list.value })
  }

  function load() {
    const cached = listId.value ? readCache(cacheKey.value) : null
    items.value = cached?.items ?? []
    changeSeq = cached?.changeSeq ?? -1
    queue = cached?.queue ?? []
    list.value = cached?.list ?? null
    pending.value = queue.length
  }

  async function sync() {
    if (!listId.value || syncing.value || !online.value) return
    syncing.value = true
    const sending = queue.slice()
    try {
      const state = await $fetch<ShoppingListState>(`/api/v1/shopping-lists/${listId.value}/ops`, {
        method: 'POST',
        body: { ops: sending, sinceSeq: changeSeq >= 0 ? changeSeq : undefined },
      })
      queue = queue.slice(sending.length)
      // Re-apply operations queued while the request was in flight.
      items.value = queue.reduce(applyLocal, mergeServer(items.value, state))
      changeSeq = state.changeSeq
      list.value = state.list
      lastError.value = null
      persist()
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode
      // Rejected by the server (validation/permission): drop the batch instead of retrying forever.
      if (status && status >= 400 && status < 500 && status !== 429 && status !== 401) {
        queue = queue.slice(sending.length)
        changeSeq = -1
        persist()
      }
      lastError.value = status ? `HTTP ${status}` : 'offline'
    } finally {
      syncing.value = false
    }
  }

  function enqueue(op: ShoppingOp) {
    items.value = applyLocal(items.value, op)
    queue.push(op)
    persist()
    void sync()
  }

  const add = (name: string, quantity?: ShoppingItem['quantity']) =>
    enqueue({ type: 'upsert', item: { id: uuidv7(), name, ...(quantity ? { quantity } : {}) } })
  const toggle = (item: ShoppingItem) =>
    enqueue({ type: 'check', id: item.id, checked: !item.checked })
  const remove = (item: ShoppingItem) => enqueue({ type: 'delete', id: item.id })
  const clearChecked = () => enqueue({ type: 'clearChecked' })

  watch(listId, () => {
    load()
    void sync()
  })

  onMounted(() => {
    load()
    void sync()
  })
  watch(online, (isOnline) => isOnline && sync())
  useIntervalFn(() => document.visibilityState === 'visible' && sync(), SYNC_INTERVAL_MS)
  useEventListener(
    document,
    'visibilitychange',
    () => document.visibilityState === 'visible' && sync(),
  )

  return {
    items,
    list,
    pending,
    syncing,
    online,
    lastError,
    add,
    toggle,
    remove,
    clearChecked,
    sync,
  }
}

export const shoppingApi = {
  lists: () => $fetch<{ items: ShoppingListSummary[] }>('/api/v1/shopping-lists'),
  addRecipe: (
    listId: string,
    body: {
      recipeId: string
      servings?: number
      variantId?: string | null
      includeOptional?: boolean
    },
  ) =>
    $fetch<{ added: number; merged: number; skipped: number }>(
      `/api/v1/shopping-lists/${listId}/recipes`,
      { method: 'POST', body },
    ),
}
