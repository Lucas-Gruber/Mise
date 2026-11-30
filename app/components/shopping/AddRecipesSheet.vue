<script setup lang="ts">
import type { AddRecipesResult } from '#shared/schemas/shopping'

/**
 * Adds several recipes at once (e.g. for the week). Each recipe gets its own amount in its
 * yield unit (servings or pieces); the server adds up equal ingredients.
 */
const props = defineProps<{ listId: string }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ added: [result: AddRecipesResult] }>()
const { t } = useI18n()
const toast = useToast()

interface Selected {
  recipeId: string
  title: string
  yieldAmount: number | null
  yieldUnit: string | null
  servings: number | null
}

const query = ref('')
const debounced = refDebounced(query, 250)
const selected = ref<Selected[]>([])
const pending = ref(false)
const error = ref<string | null>(null)

const { data: results, status } = useFetch<{ items: RecipeSummary[] }>('/api/v1/recipes', {
  query: computed(() => ({ q: debounced.value.trim() || undefined, limit: 20 })),
  default: () => ({ items: [] }),
  immediate: false,
  watch: [debounced, open],
  key: 'shopping-add-recipes',
})
watch(open, (isOpen) => {
  if (!isOpen) return
  query.value = ''
  selected.value = []
  error.value = null
})

const isSelected = (id: string) => selected.value.some((s) => s.recipeId === id)
function toggle(r: RecipeSummary) {
  if (isSelected(r.id)) {
    selected.value = selected.value.filter((s) => s.recipeId !== r.id)
  } else {
    selected.value = [
      ...selected.value,
      {
        recipeId: r.id,
        title: r.title,
        yieldAmount: r.yieldAmount,
        yieldUnit: r.yieldUnit,
        servings: r.yieldAmount,
      },
    ]
  }
}
function unitLabel(s: Selected, n: number) {
  if (s.yieldUnit === 'pieces') return t('shoppingList.pieces', n)
  if (s.yieldUnit === 'servings' || !s.yieldUnit) return t('shoppingList.servings', n)
  return t('shoppingList.yieldCustom')
}

async function submit() {
  if (!selected.value.length) return
  pending.value = true
  error.value = null
  try {
    const result = await $fetch<AddRecipesResult>(
      `/api/v1/shopping-lists/${props.listId}/recipes`,
      {
        method: 'POST',
        body: {
          recipes: selected.value.map((s) => ({
            recipeId: s.recipeId,
            ...(s.yieldAmount && s.servings ? { servings: s.servings } : {}),
          })),
        },
      },
    )
    open.value = false
    toast.add({
      title: t('shoppingList.recipesAdded', { n: result.recipes.length }, result.recipes.length),
      description: t('shoppingList.recipesAddedDetail', {
        added: result.added,
        merged: result.merged,
      }),
      color: 'success',
      icon: 'i-lucide-shopping-basket',
    })
    emit('added', result)
  } catch (e) {
    error.value = apiErrorMessage(e, t('auth.errors.generic'))
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <AppSheet
    v-model:open="open"
    :title="t('shoppingList.addRecipes')"
    :description="t('shoppingList.addRecipesHint')"
  >
    <div class="space-y-4">
      <ul v-if="selected.length" class="space-y-2" :aria-label="t('shoppingList.selectedRecipes')">
        <li
          v-for="s in selected"
          :key="s.recipeId"
          class="flex items-center gap-3 rounded-lg border border-default bg-elevated/40 p-3"
        >
          <span class="min-w-0 flex-1 truncate font-medium text-highlighted">{{ s.title }}</span>
          <template v-if="s.yieldAmount">
            <UInputNumber
              v-model="s.servings"
              :min="1"
              :max="999"
              :step="1"
              size="sm"
              class="w-28"
              :aria-label="t('shoppingList.amountFor', { title: s.title })"
            />
            <span class="w-16 text-sm text-toned">{{ unitLabel(s, s.servings ?? 0) }}</span>
          </template>
          <span v-else class="text-sm text-muted">{{ t('shoppingList.notScalable') }}</span>
          <UButton
            variant="ghost"
            color="neutral"
            size="sm"
            icon="i-lucide-x"
            :aria-label="t('shoppingList.removeRecipe', { title: s.title })"
            @click="selected = selected.filter((x) => x.recipeId !== s.recipeId)"
          />
        </li>
      </ul>

      <UInput
        v-model="query"
        icon="i-lucide-search"
        :placeholder="t('shoppingList.searchRecipes')"
        :aria-label="t('shoppingList.searchRecipes')"
        size="lg"
        class="w-full"
        autocomplete="off"
      />
      <ul
        class="max-h-72 divide-y divide-(--ui-border-muted) overflow-y-auto"
        :aria-busy="status === 'pending'"
      >
        <li v-for="r in results.items" :key="r.id">
          <button
            type="button"
            class="flex min-h-12 w-full items-center gap-3 py-2 text-left"
            :aria-pressed="isSelected(r.id)"
            @click="toggle(r)"
          >
            <UIcon
              :name="isSelected(r.id) ? 'i-lucide-circle-check' : 'i-lucide-circle-plus'"
              class="size-5 shrink-0"
              :class="isSelected(r.id) ? 'text-primary' : 'text-muted'"
            />
            <span class="min-w-0 flex-1 truncate">{{ r.title }}</span>
            <span v-if="r.yieldAmount" class="text-sm text-muted">
              {{ r.yieldAmount }}
              {{
                r.yieldUnit === 'pieces'
                  ? t('shoppingList.pieces', r.yieldAmount)
                  : r.yieldUnit === 'custom'
                    ? ''
                    : t('shoppingList.servings', r.yieldAmount)
              }}
            </span>
          </button>
        </li>
        <li
          v-if="status !== 'pending' && !results.items.length"
          class="py-6 text-center text-muted"
        >
          {{ t('shoppingList.noRecipesFound') }}
        </li>
      </ul>
      <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
    </div>
    <template #footer>
      <UButton
        block
        size="xl"
        icon="i-lucide-list-plus"
        :loading="pending"
        :disabled="!selected.length"
        @click="submit"
      >
        {{
          selected.length
            ? t('shoppingList.addSelected', { n: selected.length }, selected.length)
            : t('shoppingList.addRecipes')
        }}
      </UButton>
    </template>
  </AppSheet>
</template>
