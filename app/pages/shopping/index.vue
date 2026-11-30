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
</script>

<template>
  <div>
    <AppPageHeader :title="t('nav.shopping')">
      <template v-if="lists.items.length > 1" #actions>
        <USelect
          v-model="selectedList"
          :items="listOptions"
          :aria-label="t('shoppingList.choose')"
          class="w-44"
        />
      </template>
    </AppPageHeader>

    <p
      v-if="!online || pending"
      class="mb-4 flex items-center gap-2 text-sm text-muted"
      role="status"
    >
      <UIcon :name="online ? 'i-lucide-refresh-cw' : 'i-lucide-cloud-off'" class="size-4" />
      {{ online ? t('shoppingList.syncing', { n: pending }, pending) : t('shoppingList.offline') }}
    </p>
    <p v-if="list?.shared" class="mb-4 flex items-center gap-2 text-sm text-muted">
      <UIcon name="i-lucide-users" class="size-4" />{{ t('shoppingList.shared') }}
    </p>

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
