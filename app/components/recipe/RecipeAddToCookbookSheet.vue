<script setup lang="ts">
import { paletteFor } from '~/utils/cookbook-palettes'

const props = defineProps<{ recipeId: string; inCookbooks: string[] }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ changed: [] }>()

const { t } = useI18n()
const toast = useToast()
const { data, refresh } = useCookbookList()
watch(open, (o) => o && refresh())

const editable = computed(() =>
  data.value.items.filter((c) => c.role === 'owner' || c.role === 'editor'),
)
const busy = ref<string | null>(null)

async function toggle(cookbookId: string) {
  busy.value = cookbookId
  try {
    if (props.inCookbooks.includes(cookbookId)) {
      await recipeApi.removeFromCookbook(cookbookId, props.recipeId)
    } else {
      await recipeApi.addToCookbook(cookbookId, props.recipeId)
    }
    emit('changed')
  } catch (e) {
    toast.add({ title: apiErrorMessage(e, t('auth.errors.generic')), color: 'error' })
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <AppSheet v-model:open="open" :title="t('recipe.addToCookbook')">
    <p v-if="!editable.length" class="text-toned">{{ t('recipe.noEditableCookbooks') }}</p>
    <ul v-else class="divide-y divide-default">
      <li v-for="c in editable" :key="c.id">
        <button
          type="button"
          class="flex min-h-14 w-full items-center gap-3 py-2 text-left"
          :aria-pressed="inCookbooks.includes(c.id)"
          :disabled="busy === c.id"
          @click="toggle(c.id)"
        >
          <span class="w-9 shrink-0">
            <CookbookCover
              :title="c.title"
              :palette="c.coverStyle?.palette ?? paletteFor(c.id)"
              :cover-url="c.coverMediaId ? mediaUrl(c.coverMediaId, 'w320') : null"
              size="sm"
              decorative
            />
          </span>
          <span class="min-w-0 flex-1 truncate font-medium text-highlighted">{{ c.title }}</span>
          <UIcon
            :name="inCookbooks.includes(c.id) ? 'i-lucide-circle-check' : 'i-lucide-circle-plus'"
            class="size-6"
            :class="inCookbooks.includes(c.id) ? 'text-primary' : 'text-muted'"
          />
        </button>
      </li>
    </ul>
  </AppSheet>
</template>
