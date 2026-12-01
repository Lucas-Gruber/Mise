<script setup lang="ts">
import type { CookbookChapter } from '#shared/schemas/cookbook'
import type { RecipeSummary } from '~/composables/useRecipes'
import { paletteFor } from '~/utils/cookbook-palettes'

const route = useRoute()
const { t } = useI18n()
const toast = useToast()
const id = computed(() => String(route.params.id))

const { data: cookbook, error, refresh } = await useCookbook(id)
const { data: recipesInBook, refresh: refreshRecipes } = await useFetch<{
  items: (RecipeSummary & { chapterId: string | null })[]
}>(() => `/api/v1/cookbooks/${id.value}/recipes`, {
  key: `cookbook-recipes:${id.value}`,
  default: () => ({ items: [] }),
})
const { data: chapters, refresh: refreshChapters } = await useFetch<{
  items: CookbookChapter[]
}>(() => `/api/v1/cookbooks/${id.value}/chapters`, {
  key: `cookbook-chapters:${id.value}`,
  default: () => ({ items: [] }),
})
const arranging = ref(false)
const offline = useOfflineCookbook(id)
const offlineBusy = ref(false)
async function saveOffline() {
  offlineBusy.value = true
  try {
    const { ok, failed } = await offline.save()
    toast.add({
      title: t('cookbooks.offline.saved', { n: ok }, ok),
      description: failed ? t('cookbooks.offline.failed', { n: failed }, failed) : undefined,
      color: failed ? 'warning' : 'success',
      icon: 'i-lucide-cloud-download',
    })
  } catch (e) {
    toast.add({ title: apiErrorMessage(e, t('cookbooks.offline.error')), color: 'error' })
  } finally {
    offlineBusy.value = false
  }
}
async function forgetOffline() {
  await offline.forget()
  toast.add({ title: t('cookbooks.offline.removed'), icon: 'i-lucide-cloud-off' })
}
async function onContentsChanged() {
  await Promise.all([refreshRecipes(), refreshChapters()])
}
if (error.value?.statusCode === 404) {
  throw createError({ statusCode: 404, statusMessage: t('cookbooks.notFound'), fatal: true })
}

useHead({ title: () => cookbook.value?.title ?? t('nav.cookbooks') })

const editOpen = ref(false)
const membersOpen = ref(false)
const confirmDelete = ref(false)
const deleting = ref(false)

const menuItems = computed(() => {
  const c = cookbook.value
  if (!c) return []
  return [
    [
      ...(c.permissions.edit
        ? [
            {
              label: t('common.edit'),
              icon: 'i-lucide-pencil',
              onSelect: () => (editOpen.value = true),
            },
            {
              label: t('nav.newRecipe'),
              icon: 'i-lucide-plus',
              to: `/recipes/new?cookbook=${c.id}`,
            },
            {
              label: t('cookbooks.chapters.arrange'),
              icon: 'i-lucide-list-tree',
              onSelect: () => (arranging.value = true),
            },
          ]
        : []),
      {
        label: t('cookbooks.members.title'),
        icon: 'i-lucide-users',
        onSelect: () => (membersOpen.value = true),
      },
      ...(offline.supported.value
        ? [
            offline.state.value
              ? {
                  label: t('cookbooks.offline.update'),
                  icon: 'i-lucide-refresh-cw',
                  onSelect: saveOffline,
                }
              : {
                  label: t('cookbooks.offline.save'),
                  icon: 'i-lucide-cloud-download',
                  onSelect: saveOffline,
                },
            ...(offline.state.value
              ? [
                  {
                    label: t('cookbooks.offline.remove'),
                    icon: 'i-lucide-cloud-off',
                    onSelect: forgetOffline,
                  },
                ]
              : []),
          ]
        : []),
    ],
    ...(c.permissions.delete
      ? [
          [
            {
              label: t('common.delete'),
              icon: 'i-lucide-trash-2',
              color: 'error' as const,
              onSelect: () => (confirmDelete.value = true),
            },
          ],
        ]
      : []),
  ]
})

async function onDelete() {
  deleting.value = true
  try {
    await cookbookApi.remove(id.value)
    await refreshNuxtData('cookbooks')
    toast.add({ title: t('cookbooks.deleted'), color: 'success', icon: 'i-lucide-check' })
    await navigateTo('/cookbooks')
  } catch (e) {
    toast.add({ title: apiErrorMessage(e, t('auth.errors.generic')), color: 'error' })
  } finally {
    deleting.value = false
    confirmDelete.value = false
  }
}

async function onLeft() {
  await refreshNuxtData('cookbooks')
  await navigateTo('/cookbooks')
}
</script>

<template>
  <div v-if="cookbook">
    <div class="mb-2 flex items-center justify-between lg:mb-6">
      <UButton
        to="/cookbooks"
        variant="ghost"
        color="neutral"
        icon="i-lucide-chevron-left"
        class="-ml-2"
      >
        {{ t('nav.cookbooks') }}
      </UButton>
      <UDropdownMenu :items="menuItems" :content="{ align: 'end' }">
        <UButton
          variant="ghost"
          color="neutral"
          icon="i-lucide-ellipsis"
          :aria-label="t('common.more')"
        />
      </UDropdownMenu>
    </div>

    <header
      class="mb-8 flex flex-col items-center gap-6 text-center sm:flex-row sm:items-end sm:text-left"
    >
      <div class="w-36 shrink-0 sm:w-44">
        <CookbookCover
          :title="cookbook.title"
          :subtitle="cookbook.subtitle"
          :cover-url="cookbook.coverMediaId ? `/api/v1/media/${cookbook.coverMediaId}/w640` : null"
          :palette="cookbook.coverStyle?.palette ?? paletteFor(cookbook.id)"
          :shared="cookbook.shared"
          size="lg"
        />
      </div>
      <div class="min-w-0">
        <h1 class="font-serif text-3xl leading-tight font-semibold tracking-tight text-highlighted">
          {{ cookbook.title }}
        </h1>
        <p v-if="cookbook.subtitle" class="mt-1 text-lg text-toned">{{ cookbook.subtitle }}</p>
        <p class="mt-2 text-sm text-muted">
          {{ t('cookbook.recipeCount', { n: cookbook.recipeCount }, cookbook.recipeCount) }}
          <template v-if="cookbook.shared">
            ·
            <button
              type="button"
              class="underline-offset-2 hover:underline"
              @click="membersOpen = true"
            >
              {{ t('cookbooks.memberCount', { n: cookbook.memberCount }, cookbook.memberCount) }}
            </button>
          </template>
          · {{ t(`cookbooks.roles.${cookbook.role ?? 'viewer'}`) }}
        </p>
        <p
          v-if="offlineBusy && offline.progress.value"
          class="mt-2 flex items-center justify-center gap-1.5 text-sm text-toned sm:justify-start"
          role="status"
        >
          <UIcon name="i-lucide-loader-circle" class="size-4 animate-spin" />
          {{ t('cookbooks.offline.progress', offline.progress.value) }}
        </p>
        <p
          v-else-if="offline.state.value"
          class="mt-2 flex items-center justify-center gap-1.5 text-sm text-toned sm:justify-start"
        >
          <UIcon name="i-lucide-cloud-check" class="size-4 text-primary" />
          {{
            t('cookbooks.offline.available', {
              date: new Date(offline.state.value.savedAt).toLocaleDateString(),
            })
          }}
        </p>
        <p v-if="cookbook.description" class="mt-4 max-w-prose whitespace-pre-line text-toned">
          {{ cookbook.description }}
        </p>
      </div>
    </header>

    <CookbookContents
      v-if="recipesInBook.items.length || chapters.items.length"
      v-model:arranging="arranging"
      :cookbook-id="cookbook.id"
      :recipes="recipesInBook.items"
      :chapters="chapters.items"
      :can-edit="cookbook.permissions.edit"
      @changed="onContentsChanged"
    />
    <AppEmptyState
      v-else
      icon="i-lucide-book-open-text"
      :title="t('cookbooks.noRecipesTitle')"
      :description="t('cookbooks.noRecipesDescription')"
    >
      <UButton
        v-if="cookbook.permissions.edit"
        :to="`/recipes/new?cookbook=${cookbook.id}`"
        icon="i-lucide-plus"
        size="lg"
      >
        {{ t('nav.newRecipe') }}
      </UButton>
    </AppEmptyState>

    <CookbookFormSheet v-model:open="editOpen" :cookbook="cookbook" @saved="() => refresh()" />
    <CookbookMembersSheet
      v-model:open="membersOpen"
      :cookbook="cookbook"
      @changed="() => refresh()"
      @left="onLeft"
    />

    <AppSheet v-model:open="confirmDelete" :title="t('cookbooks.deleteTitle')">
      <p class="text-toned">{{ t('cookbooks.deleteDescription', { title: cookbook.title }) }}</p>
      <template #footer>
        <div class="flex w-full gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            size="lg"
            class="flex-1 justify-center"
            @click="confirmDelete = false"
          >
            {{ t('common.cancel') }}
          </UButton>
          <UButton
            color="error"
            size="lg"
            class="flex-1 justify-center"
            :loading="deleting"
            @click="onDelete"
          >
            {{ t('common.delete') }}
          </UButton>
        </div>
      </template>
    </AppSheet>
  </div>
</template>
