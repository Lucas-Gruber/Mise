<script setup lang="ts">
import { parseQuantity } from '#shared/quantity'
import type { ShoppingItem, ShoppingListSummary } from '#shared/schemas/shopping'
import { SHOPPING_CATEGORIES } from '#shared/shopping/categories'

const { t, locale } = useI18n()
useHead({ title: () => t('nav.shopping') })

// The list of lists needs the network; the selected list itself also works offline from cache.
const { data: lists } = await useFetch<{ items: ShoppingListSummary[] }>('/api/v1/shopping-lists', {
  key: 'shopping-lists',
  default: () => ({ items: [] }),
})
const LAST_KEY = 'mise-shopping-last'
const listId = ref<string | null>(lists.value.items[0]?.id ?? null)
onMounted(() => {
  try {
    const last = localStorage.getItem(LAST_KEY)
    if (last && (!lists.value.items.length || lists.value.items.some((l) => l.id === last))) {
      listId.value = last
    }
  } catch {
    // ignore
  }
})
watch(listId, (id) => {
  try {
    if (id) localStorage.setItem(LAST_KEY, id)
  } catch {
    // ignore
  }
})

const { items, list, pending, online, add, toggle, remove, clearChecked, sync } =
  useShoppingList(listId)
const addRecipesOpen = ref(false)

const input = ref('')
const inputEl = useTemplateRef<{ inputRef?: HTMLInputElement }>('input')
function submit() {
  const text = input.value.trim()
  if (!text) return
  const { quantity, rest } = parseQuantity(text, locale.value === 'en' ? 'en' : 'de')
  const name = (rest || text).trim()
  add(name, quantity.kind === 'unspecified' && !quantity.unit ? null : quantity)
  input.value = ''
  inputEl.value?.inputRef?.focus()
}

const open = computed(() => items.value.filter((i) => !i.checked))
const done = computed(() => items.value.filter((i) => i.checked))
const groups = computed(() => {
  const byCategory = new Map<string, ShoppingItem[]>()
  for (const item of open.value) {
    const key = item.category ?? 'other'
    byCategory.set(key, [...(byCategory.get(key) ?? []), item])
  }
  const order = [...SHOPPING_CATEGORIES] as string[]
  return [...byCategory.entries()]
    .sort(([a], [b]) => ((order.indexOf(a) + 100) % 100) - ((order.indexOf(b) + 100) % 100))
    .map(([category, entries]) => ({ category, items: entries }))
})
const showDone = ref(false)
const selectedList = computed({
  get: () => listId.value ?? undefined,
  set: (id: string | undefined) => (listId.value = id ?? null),
})
const listOptions = computed(() => lists.value.items.map((l) => ({ value: l.id, label: l.name })))

// ------------------------------------------------------------ list management
const toast = useToast()
const currentSummary = computed(() => lists.value.items.find((l) => l.id === listId.value) ?? null)
const membersOpen = ref(false)
const nameOpen = ref(false)
const nameMode = ref<'create' | 'rename'>('create')
const nameValue = ref('')
const nameError = ref<string | null>(null)
const namePending = ref(false)
const deleteOpen = ref(false)

async function reloadLists(selectId?: string | null) {
  await refreshNuxtData('shopping-lists')
  if (selectId !== undefined) listId.value = selectId
  if (!lists.value.items.some((l) => l.id === listId.value)) {
    listId.value = lists.value.items[0]?.id ?? null
  }
  await sync()
}

function openName(mode: 'create' | 'rename') {
  nameMode.value = mode
  nameValue.value = mode === 'rename' ? (currentSummary.value?.name ?? '') : ''
  nameError.value = null
  nameOpen.value = true
}

async function saveName() {
  const name = nameValue.value.trim()
  if (!name) return
  namePending.value = true
  nameError.value = null
  try {
    if (nameMode.value === 'create') {
      const created = await $fetch<ShoppingListSummary>('/api/v1/shopping-lists', {
        method: 'POST',
        body: { name },
      })
      await reloadLists(created.id)
    } else if (listId.value) {
      await $fetch(`/api/v1/shopping-lists/${listId.value}`, { method: 'PATCH', body: { name } })
      await reloadLists()
    }
    nameOpen.value = false
  } catch (e) {
    nameError.value = apiErrorMessage(e, t('auth.errors.generic'))
  } finally {
    namePending.value = false
  }
}

async function deleteList() {
  if (!listId.value) return
  try {
    await $fetch(`/api/v1/shopping-lists/${listId.value}`, { method: 'DELETE' })
    deleteOpen.value = false
    toast.add({ title: t('shoppingList.deleted'), icon: 'i-lucide-trash-2' })
    await reloadLists(null)
  } catch (e) {
    toast.add({ title: apiErrorMessage(e, t('auth.errors.generic')), color: 'error' })
  }
}

async function onLeft() {
  toast.add({ title: t('shoppingList.left'), icon: 'i-lucide-log-out' })
  await reloadLists(null)
}

async function exportList() {
  const text = shoppingListText(items.value, locale.value === 'en' ? 'en' : 'de')
  if (!text) {
    toast.add({ title: t('shoppingList.export.empty'), icon: 'i-lucide-info' })
    return
  }
  const title = currentSummary.value?.name ?? t('nav.shopping')
  try {
    if (navigator.share) {
      await navigator.share({ title, text })
      return
    }
  } catch (e) {
    // The user closed the share sheet.
    if ((e as Error).name === 'AbortError') return
  }
  try {
    await navigator.clipboard.writeText(text)
    toast.add({ title: t('shoppingList.export.copied'), icon: 'i-lucide-clipboard-check' })
  } catch {
    toast.add({ title: t('shoppingList.export.failed'), color: 'error' })
  }
}

const menuItems = computed(() => {
  const current = currentSummary.value
  return [
    [
      ...(current
        ? [
            {
              label: t('shoppingList.share'),
              icon: 'i-lucide-users',
              onSelect: () => (membersOpen.value = true),
            },
            {
              label: t('shoppingList.export.action'),
              icon: 'i-lucide-share',
              onSelect: exportList,
            },
            {
              label: t('shoppingList.rename'),
              icon: 'i-lucide-pencil',
              onSelect: () => openName('rename'),
            },
          ]
        : []),
      {
        label: t('shoppingList.newList'),
        icon: 'i-lucide-list-plus',
        onSelect: () => openName('create'),
      },
    ],
    ...(current?.role === 'owner'
      ? [
          [
            {
              label: t('shoppingList.delete'),
              icon: 'i-lucide-trash-2',
              color: 'error' as const,
              onSelect: () => (deleteOpen.value = true),
            },
          ],
        ]
      : []),
  ]
})
</script>

<template>
  <div>
    <AppPageHeader :title="t('nav.shopping')">
      <template #actions>
        <USelect
          v-if="lists.items.length > 1"
          v-model="selectedList"
          :items="listOptions"
          :aria-label="t('shoppingList.choose')"
          class="w-44"
        />
        <UDropdownMenu :items="menuItems" :content="{ align: 'end' }">
          <UButton
            variant="ghost"
            color="neutral"
            icon="i-lucide-ellipsis"
            :aria-label="t('shoppingList.actions')"
            :disabled="!online"
          />
        </UDropdownMenu>
      </template>
    </AppPageHeader>

    <ShoppingMembersSheet
      v-if="currentSummary"
      v-model:open="membersOpen"
      :list="currentSummary"
      @changed="reloadLists()"
      @left="onLeft"
    />
    <AppSheet
      v-model:open="nameOpen"
      :title="
        nameMode === 'create' ? t('shoppingList.newListTitle') : t('shoppingList.renameTitle')
      "
    >
      <form class="space-y-4" novalidate @submit.prevent="saveName">
        <UFormField :label="t('shoppingList.listName')" name="name">
          <UInput v-model="nameValue" size="xl" class="w-full" maxlength="80" autofocus />
        </UFormField>
        <p v-if="nameError" role="alert" class="text-sm text-error">{{ nameError }}</p>
        <UButton type="submit" block size="xl" :loading="namePending" :disabled="!nameValue.trim()">
          {{ t('shoppingList.save') }}
        </UButton>
      </form>
    </AppSheet>
    <AppSheet v-model:open="deleteOpen" :title="t('shoppingList.delete')">
      <p class="text-toned">
        {{ t('shoppingList.deleteConfirm', { name: currentSummary?.name ?? '' }) }}
      </p>
      <template #footer>
        <div class="flex w-full gap-2">
          <UButton color="neutral" variant="outline" block size="lg" @click="deleteOpen = false">
            {{ t('common.cancel') }}
          </UButton>
          <UButton color="error" block size="lg" icon="i-lucide-trash-2" @click="deleteList">
            {{ t('shoppingList.delete') }}
          </UButton>
        </div>
      </template>
    </AppSheet>

    <p
      v-if="!online || pending"
      class="mb-4 flex items-center gap-2 text-sm text-muted"
      role="status"
    >
      <UIcon :name="online ? 'i-lucide-refresh-cw' : 'i-lucide-cloud-off'" class="size-4" />
      {{ online ? t('shoppingList.syncing', { n: pending }, pending) : t('shoppingList.offline') }}
    </p>
    <button
      v-if="list?.shared"
      type="button"
      class="mb-4 flex items-center gap-2 text-sm text-muted hover:text-default"
      @click="membersOpen = true"
    >
      <UIcon name="i-lucide-users" class="size-4" />{{ t('shoppingList.shared') }}
    </button>

    <form
      class="sticky top-0 z-20 -mx-4 mb-4 bg-default/95 px-4 pt-1 pb-3 backdrop-blur-md sm:-mx-6 sm:px-6"
      @submit.prevent="submit"
    >
      <UInput
        ref="input"
        v-model="input"
        size="xl"
        icon="i-lucide-plus"
        :placeholder="t('shoppingList.addPlaceholder')"
        :aria-label="t('shoppingList.add')"
        enterkeyhint="done"
        autocomplete="off"
        class="w-full"
      />
      <UButton
        v-if="listId"
        variant="ghost"
        color="neutral"
        size="sm"
        icon="i-lucide-list-plus"
        class="mt-2 -ml-2"
        :disabled="!online"
        @click="addRecipesOpen = true"
      >
        {{ t('shoppingList.addRecipes') }}
      </UButton>
    </form>
    <ShoppingAddRecipesSheet
      v-if="listId"
      v-model:open="addRecipesOpen"
      :list-id="listId"
      @added="sync()"
    />

    <div v-if="groups.length" class="space-y-6">
      <section
        v-for="group in groups"
        :key="group.category"
        :aria-label="t(`shoppingList.categories.${group.category}`)"
      >
        <h2 class="mb-1 text-sm font-semibold tracking-wide text-muted uppercase">
          {{ t(`shoppingList.categories.${group.category}`) }}
        </h2>
        <ul class="divide-y divide-(--ui-border-muted)">
          <li v-for="item in group.items" :key="item.id">
            <ShoppingItemRow :item="item" @toggle="toggle(item)" @remove="remove(item)" />
          </li>
        </ul>
      </section>
    </div>
    <AppEmptyState
      v-else-if="!done.length"
      icon="i-lucide-shopping-basket"
      :title="t('shopping.emptyTitle')"
      :description="t('shoppingList.emptyDescription')"
    />
    <p v-else class="py-8 text-center text-toned">{{ t('shoppingList.allDone') }}</p>

    <section v-if="done.length" class="mt-8">
      <div class="flex items-center justify-between">
        <UButton
          variant="ghost"
          color="neutral"
          :icon="showDone ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
          :aria-expanded="showDone"
          class="-ml-2"
          @click="showDone = !showDone"
        >
          {{ t('shoppingList.done', { n: done.length }) }}
        </UButton>
        <UButton
          variant="ghost"
          color="error"
          size="sm"
          icon="i-lucide-trash-2"
          @click="clearChecked"
        >
          {{ t('shoppingList.clearDone') }}
        </UButton>
      </div>
      <ul v-if="showDone" class="divide-y divide-(--ui-border-muted)">
        <li v-for="item in done" :key="item.id">
          <ShoppingItemRow :item="item" @toggle="toggle(item)" @remove="remove(item)" />
        </li>
      </ul>
    </section>
  </div>
</template>
