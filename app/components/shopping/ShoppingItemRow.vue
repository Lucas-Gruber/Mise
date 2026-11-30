<script setup lang="ts">
import { scaleQuantity } from '#shared/quantity'
import type { ShoppingItem } from '#shared/schemas/shopping'
import { formatAmount } from '~/utils/recipe-view'

const props = defineProps<{ item: ShoppingItem }>()
defineEmits<{ toggle: []; remove: [] }>()
const { t, locale } = useI18n()

const amount = computed(() =>
  props.item.quantity
    ? formatAmount(scaleQuantity(props.item.quantity, 1), locale.value as 'de' | 'en')
    : null,
)
const sources = computed(() => props.item.sources.map((s) => s.title).join(', '))
</script>

<template>
  <div class="flex items-center gap-1">
    <label
      class="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2 has-focus-visible:outline-2 has-focus-visible:outline-focus"
    >
      <input
        type="checkbox"
        class="peer sr-only"
        :checked="item.checked"
        @change="$emit('toggle')"
      />
      <span
        aria-hidden="true"
        class="flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-accented transition-colors peer-checked:border-primary peer-checked:bg-primary"
      >
        <UIcon v-if="item.checked" name="i-lucide-check" class="size-4 text-on-primary" />
      </span>
      <span class="min-w-0 flex-1" :class="item.checked ? 'text-muted line-through' : ''">
        <span class="block leading-snug">
          <RecipeAmount v-if="amount" :amount="amount" />
          {{ item.name }}
        </span>
        <span v-if="sources || item.note" class="block truncate text-xs text-muted">
          {{
            [item.note, sources ? t('shoppingList.from', { recipes: sources }) : null]
              .filter(Boolean)
              .join(' · ')
          }}
        </span>
      </span>
    </label>
    <UButton
      color="neutral"
      variant="ghost"
      icon="i-lucide-x"
      class="size-11 justify-center text-muted"
      :aria-label="t('shoppingList.remove', { name: item.name })"
      @click="$emit('remove')"
    />
  </div>
</template>
