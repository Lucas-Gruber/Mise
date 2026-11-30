<script setup lang="ts">
import type { CookbookChapter } from '#shared/schemas/cookbook'
import type { RecipeSummary } from '~/composables/useRecipes'

/**
 * Recipes of a cookbook grouped by chapters. In arrange mode editors reorder chapters and
 * recipes with buttons (works on touch devices and with screen readers) and move recipes
 * between chapters.
 */
type Entry = RecipeSummary & { chapterId: string | null }

const props = defineProps<{
  cookbookId: string
  recipes: Entry[]
  chapters: CookbookChapter[]
  canEdit: boolean
}>()
const arranging = defineModel<boolean>('arranging', { default: false })
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toast = useToast()

const sections = computed(() => {
  const loose = props.recipes.filter((r) => !r.chapterId)
  return [
    ...(loose.length || !props.chapters.length
      ? [{ chapter: null as CookbookChapter | null, recipes: loose }]
      : []),
    ...props.chapters.map((chapter) => ({
      chapter: chapter as CookbookChapter | null,
      recipes: props.recipes.filter((r) => r.chapterId === chapter.id),
    })),
  ]
})

const busy = ref(false)
async function call(url: string, method: 'POST' | 'PATCH' | 'DELETE', body?: object) {
  busy.value = true
  try {
    await $fetch(url, { method, body })
    emit('changed')
    return true
  } catch (e) {
    toast.add({ title: apiErrorMessage(e, t('auth.errors.generic')), color: 'error' })
    return false
  } finally {
    busy.value = false
  }
}
const base = computed(() => `/api/v1/cookbooks/${props.cookbookId}`)

function moveRecipe(list: Entry[], index: number, delta: -1 | 1) {
  const target = list[index + delta]
  if (!target) return
  const body = delta < 0 ? { before: target.id } : { after: target.id }
  return call(`${base.value}/recipes/${list[index]!.id}`, 'PATCH', body)
}
function setChapter(recipe: Entry, chapterId: string | null) {
  return call(`${base.value}/recipes/${recipe.id}`, 'PATCH', { chapterId })
}
function moveChapter(index: number, delta: -1 | 1) {
  const target = props.chapters[index + delta]
  if (!target) return
  const body = delta < 0 ? { before: target.id } : { after: target.id }
  return call(`${base.value}/chapters/${props.chapters[index]!.id}`, 'PATCH', body)
}

const chapterOptions = computed(() => [
  { value: '', label: t('cookbooks.chapters.none') },
  ...props.chapters.map((c) => ({ value: c.id, label: c.title })),
])

// Create / rename sheet
const sheetOpen = ref(false)
const editing = ref<CookbookChapter | null>(null)
const form = reactive({ title: '', description: '' })
const formError = ref<string | null>(null)
function openSheet(chapter: CookbookChapter | null) {
  editing.value = chapter
  form.title = chapter?.title ?? ''
  form.description = chapter?.description ?? ''
  formError.value = null
  sheetOpen.value = true
}
async function saveChapter() {
  if (!form.title.trim()) return
  const body = { title: form.title.trim(), description: form.description.trim() || null }
  const ok = editing.value
    ? await call(`${base.value}/chapters/${editing.value.id}`, 'PATCH', body)
    : await call(`${base.value}/chapters`, 'POST', body)
  if (ok) sheetOpen.value = false
}

const deleting = ref<CookbookChapter | null>(null)
async function confirmDeleteChapter() {
  if (!deleting.value) return
  if (await call(`${base.value}/chapters/${deleting.value.id}`, 'DELETE')) deleting.value = null
}
</script>

<template>
  <div>
    <div v-if="arranging" class="mb-6 flex flex-wrap items-center gap-2" role="status">
      <p class="mr-auto text-sm text-toned">{{ t('cookbooks.chapters.arrangeHint') }}</p>
      <UButton icon="i-lucide-plus" variant="outline" size="sm" @click="openSheet(null)">
        {{ t('cookbooks.chapters.add') }}
      </UButton>
      <UButton icon="i-lucide-check" size="sm" @click="arranging = false">
        {{ t('cookbooks.chapters.done') }}
      </UButton>
    </div>

    <section
      v-for="(section, si) in sections"
      :key="section.chapter?.id ?? 'none'"
      :aria-labelledby="section.chapter ? `chapter-${section.chapter.id}` : undefined"
      :class="section.chapter ? 'mt-10 first:mt-0' : ''"
    >
      <header v-if="section.chapter" class="mb-3 border-b border-default pb-2">
        <div class="flex items-center gap-2">
          <h2
            :id="`chapter-${section.chapter.id}`"
            class="mr-auto font-serif text-2xl font-semibold text-highlighted"
          >
            {{ section.chapter.title }}
          </h2>
          <template v-if="arranging">
            <UButton
              icon="i-lucide-arrow-up"
              variant="ghost"
              color="neutral"
              size="sm"
              :disabled="busy || chapters.indexOf(section.chapter) === 0"
              :aria-label="t('cookbooks.chapters.moveUp', { title: section.chapter.title })"
              @click="moveChapter(chapters.indexOf(section.chapter), -1)"
            />
            <UButton
              icon="i-lucide-arrow-down"
              variant="ghost"
              color="neutral"
              size="sm"
              :disabled="busy || chapters.indexOf(section.chapter) === chapters.length - 1"
              :aria-label="t('cookbooks.chapters.moveDown', { title: section.chapter.title })"
              @click="moveChapter(chapters.indexOf(section.chapter), 1)"
            />
            <UButton
              icon="i-lucide-pencil"
              variant="ghost"
              color="neutral"
              size="sm"
              :aria-label="t('cookbooks.chapters.rename', { title: section.chapter.title })"
              @click="openSheet(section.chapter)"
            />
            <UButton
              icon="i-lucide-trash-2"
              variant="ghost"
              color="error"
              size="sm"
              :aria-label="t('cookbooks.chapters.delete', { title: section.chapter.title })"
              @click="deleting = section.chapter"
            />
          </template>
        </div>
        <p v-if="section.chapter.description" class="mt-1 max-w-prose text-toned">
          {{ section.chapter.description }}
        </p>
      </header>

      <ul v-if="section.recipes.length" class="divide-y divide-(--ui-border-muted)">
        <li
          v-for="(r, ri) in section.recipes"
          :key="r.id"
          :class="arranging ? 'flex flex-wrap items-center gap-x-2 gap-y-1 py-1' : ''"
        >
          <div :class="arranging ? 'min-w-0 flex-1 basis-56' : ''">
            <RecipeListItem :recipe="r" />
          </div>
          <div v-if="arranging" class="flex items-center gap-1 pb-2 sm:pb-0">
            <UButton
              icon="i-lucide-arrow-up"
              variant="ghost"
              color="neutral"
              size="sm"
              :disabled="busy || ri === 0"
              :aria-label="t('cookbooks.chapters.recipeUp', { title: r.title })"
              @click="moveRecipe(section.recipes, ri, -1)"
            />
            <UButton
              icon="i-lucide-arrow-down"
              variant="ghost"
              color="neutral"
              size="sm"
              :disabled="busy || ri === section.recipes.length - 1"
              :aria-label="t('cookbooks.chapters.recipeDown', { title: r.title })"
              @click="moveRecipe(section.recipes, ri, 1)"
            />
            <USelect
              v-if="chapters.length"
              :model-value="r.chapterId ?? ''"
              :items="chapterOptions"
              size="sm"
              class="w-40"
              :aria-label="t('cookbooks.chapters.chapterFor', { title: r.title })"
              @update:model-value="(v) => setChapter(r, (v as string) || null)"
            />
          </div>
        </li>
      </ul>
      <p
        v-else-if="section.chapter && canEdit"
        class="py-3 text-sm text-muted"
        :data-section-index="si"
      >
        {{ t('cookbooks.chapters.empty') }}
      </p>
    </section>

    <AppSheet
      v-model:open="sheetOpen"
      :title="editing ? t('cookbooks.chapters.editTitle') : t('cookbooks.chapters.add')"
    >
      <form class="space-y-4" novalidate @submit.prevent="saveChapter">
        <UFormField :label="t('cookbooks.chapters.title')" name="title">
          <UInput v-model="form.title" size="xl" class="w-full" maxlength="120" autofocus />
        </UFormField>
        <UFormField :label="t('cookbooks.chapters.description')" name="description">
          <UTextarea v-model="form.description" :rows="2" autoresize class="w-full" />
        </UFormField>
        <UButton type="submit" block size="xl" :loading="busy" :disabled="!form.title.trim()">
          {{ t('common.save') }}
        </UButton>
      </form>
    </AppSheet>

    <AppSheet
      :open="!!deleting"
      :title="t('cookbooks.chapters.deleteTitle')"
      @update:open="(v) => !v && (deleting = null)"
    >
      <p class="text-toned">
        {{ t('cookbooks.chapters.deleteDescription', { title: deleting?.title ?? '' }) }}
      </p>
      <template #footer>
        <div class="flex w-full gap-2">
          <UButton color="neutral" variant="outline" block size="lg" @click="deleting = null">
            {{ t('common.cancel') }}
          </UButton>
          <UButton
            color="error"
            block
            size="lg"
            icon="i-lucide-trash-2"
            :loading="busy"
            @click="confirmDeleteChapter"
          >
            {{ t('common.delete') }}
          </UButton>
        </div>
      </template>
    </AppSheet>
  </div>
</template>
