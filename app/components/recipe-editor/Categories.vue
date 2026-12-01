<script setup lang="ts">
import type { CategoryInfo } from '#shared/schemas/recipe-api'

/** Category picker: built-in and own categories as toggle chips, plus creating own ones. */
const { t } = useI18n()
const toast = useToast()
const editor = useRecipeEditorContext()
const { draft } = editor
const { categories, byId, categoryLabel, refresh } = useCategories()

const selectedIds = computed(
  () => new Set(draft.value.categories.flatMap((c) => (c.id ? [c.id] : []))),
)
/** Selected references the list does not know (name-only imports, removed categories). */
const unknownSelected = computed(() =>
  draft.value.categories.filter((c) => (c.id ? !byId.value.has(c.id) : true)),
)
const ownCount = computed(() => categories.value.filter((c) => c.own).length)

function select(category: CategoryInfo) {
  if (!selectedIds.value.has(category.id)) {
    draft.value.categories.push({ id: category.id, name: category.name })
  }
}

function toggle(category: CategoryInfo) {
  if (selectedIds.value.has(category.id)) {
    draft.value.categories = draft.value.categories.filter((c) => c.id !== category.id)
  } else {
    select(category)
  }
}

function removeRef(item: DraftCategory) {
  draft.value.categories = draft.value.categories.filter((c) => c !== item)
}

// ---- create ------------------------------------------------------------------------------------
const creating = ref(false)
const newName = ref('')
const newIcon = ref<string | null>(null)
const createError = ref<string | null>(null)
const busy = ref(false)
const inputId = useId()

async function openCreate() {
  creating.value = true
  createError.value = null
  await nextTick()
  document.getElementById(inputId)?.focus()
}

function closeCreate() {
  creating.value = false
  newName.value = ''
  newIcon.value = null
  createError.value = null
}

async function create() {
  const name = newName.value.trim()
  createError.value = null
  if (!name) {
    createError.value = t('editor.categories.nameRequired')
    return
  }
  const lower = name.toLocaleLowerCase()
  const existing = categories.value.find(
    (c) => c.name.toLocaleLowerCase() === lower || categoryLabel(c).toLocaleLowerCase() === lower,
  )
  if (existing) {
    select(existing)
    toast.add({
      title: t('editor.categories.selectedExisting', { name: categoryLabel(existing) }),
      color: 'success',
      icon: 'i-lucide-check',
    })
    closeCreate()
    return
  }
  busy.value = true
  try {
    const category = await categoryApi.create({ name, icon: newIcon.value })
    await refresh()
    select(category)
    toast.add({
      title: t('editor.categories.created', { name: category.name }),
      color: 'success',
      icon: 'i-lucide-check',
    })
    closeCreate()
  } catch (e) {
    createError.value = isCategoryNameTaken(e)
      ? t('editor.categories.taken')
      : apiErrorMessage(e, t('auth.errors.generic'))
  } finally {
    busy.value = false
  }
}

// ---- manage ------------------------------------------------------------------------------------
const manageOpen = ref(false)
function onDeleted(id: string) {
  draft.value.categories = draft.value.categories.filter((c) => c.id !== id)
}
const err = computed(() => editor.errorFor('recipe', 'categories'))
</script>

<template>
  <RecipeEditorSection
    id="editor-categories"
    :title="t('editor.sections.categories')"
    :description="t('editor.categories.hint')"
  >
    <div
      id="editor-field-categories"
      class="space-y-4 rounded-xl bg-surface p-4 shadow-soft ring-1 ring-default"
    >
      <div
        role="group"
        :aria-label="t('editor.sections.categories')"
        class="flex flex-wrap gap-2"
        data-testid="category-picker"
      >
        <button
          v-for="category in categories"
          :key="category.id"
          type="button"
          :aria-pressed="selectedIds.has(category.id)"
          class="inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors"
          :class="
            selectedIds.has(category.id)
              ? 'border-primary bg-primary-subtle text-highlighted'
              : 'border-default text-toned hover:bg-hover'
          "
          @click="toggle(category)"
        >
          <UIcon
            :name="selectedIds.has(category.id) ? 'i-lucide-check' : categoryIcon(category)"
            class="size-4 shrink-0"
            :class="selectedIds.has(category.id) ? 'text-primary' : 'text-muted'"
          />
          {{ categoryLabel(category) }}
        </button>
        <button
          v-for="(item, i) in unknownSelected"
          :key="`unknown-${i}`"
          type="button"
          aria-pressed="true"
          class="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary bg-primary-subtle px-3.5 text-sm font-medium text-highlighted"
          @click="removeRef(item)"
        >
          <UIcon name="i-lucide-check" class="size-4 shrink-0 text-primary" />
          {{ item.name ?? t('editor.categories.unknown') }}
        </button>
      </div>
      <p v-if="err" class="text-sm text-error">{{ err }}</p>

      <div v-if="creating" class="space-y-2">
        <UFormField
          :label="t('editor.categories.newLabel')"
          :error="createError ?? undefined"
          :ui="{ label: 'text-sm' }"
        >
          <div class="flex gap-2">
            <UInput
              :id="inputId"
              v-model="newName"
              :placeholder="t('editor.categories.newPlaceholder')"
              :maxlength="80"
              autocomplete="off"
              size="xl"
              class="min-w-0 flex-1"
              @keydown.enter.prevent="create"
              @keydown.esc.prevent="closeCreate"
            />
            <UButton class="min-h-11 shrink-0" :loading="busy" @click="create">
              {{ t('editor.categories.create') }}
            </UButton>
          </div>
        </UFormField>
        <RecipeCategoryIconPicker v-model="newIcon" />
        <UButton variant="ghost" color="neutral" class="min-h-11" @click="closeCreate">
          {{ t('common.cancel') }}
        </UButton>
      </div>
      <div v-else class="flex flex-wrap gap-2">
        <UButton
          variant="soft"
          color="neutral"
          icon="i-lucide-tag-plus"
          class="min-h-11"
          @click="openCreate"
        >
          {{ t('editor.categories.new') }}
        </UButton>
        <UButton
          v-if="ownCount"
          variant="ghost"
          color="neutral"
          icon="i-lucide-settings-2"
          class="min-h-11"
          @click="manageOpen = true"
        >
          {{ t('editor.categories.manage') }}
        </UButton>
      </div>
    </div>

    <AppSheet
      v-model:open="manageOpen"
      :title="t('categories.manageTitle')"
      :description="t('categories.manageDescription')"
    >
      <RecipeCategoryManager @deleted="onDeleted" />
    </AppSheet>
  </RecipeEditorSection>
</template>
