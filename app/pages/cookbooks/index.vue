<script setup lang="ts">
import type { CookbookDetail } from '#shared/schemas/cookbook'
import { paletteFor } from '~/utils/cookbook-palettes'

const { t } = useI18n()
useHead({ title: () => t('nav.cookbooks') })

const { data, status, refresh } = await useCookbookList()
const createOpen = ref(false)

const shelfItems = computed(() =>
  data.value.items.map((c) => ({
    id: c.id,
    title: c.title,
    subtitle: c.subtitle,
    coverUrl: c.coverMediaId ? `/api/v1/media/${c.coverMediaId}/w640` : null,
    palette: c.coverStyle?.palette ?? paletteFor(c.id),
    recipeCount: c.recipeCount,
    shared: c.shared,
    to: `/cookbooks/${c.id}`,
  })),
)

async function onCreated(cookbook: CookbookDetail) {
  await refresh()
  await navigateTo(`/cookbooks/${cookbook.id}`)
}
</script>

<template>
  <div>
    <AppPageHeader :title="t('nav.cookbooks')">
      <template #actions>
        <UButton icon="i-lucide-plus" size="lg" @click="createOpen = true">
          <span class="max-sm:sr-only">{{ t('nav.newCookbook') }}</span>
        </UButton>
      </template>
    </AppPageHeader>

    <CookbookShelf v-if="shelfItems.length" :items="shelfItems" />
    <AppEmptyState
      v-else-if="status !== 'pending'"
      icon="i-lucide-library-big"
      :title="t('cookbooks.emptyTitle')"
      :description="t('cookbooks.emptyDescription')"
    >
      <UButton icon="i-lucide-plus" size="lg" @click="createOpen = true">
        {{ t('nav.newCookbook') }}
      </UButton>
    </AppEmptyState>

    <CookbookFormSheet v-model:open="createOpen" @saved="onCreated" />
  </div>
</template>
