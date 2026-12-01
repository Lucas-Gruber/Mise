<script setup lang="ts">
/** Rename and delete own categories (built-in ones cannot be changed). */
const emit = defineEmits<{ deleted: [id: string] }>()
const { t } = useI18n()
const toast = useToast()
const { categories, refresh } = useCategories()
const own = computed(() => categories.value.filter((c) => c.own))

const editingId = ref<string | null>(null)
const editName = ref('')
const editIcon = ref<string | null>(null)
const editError = ref<string | null>(null)
const confirmId = ref<string | null>(null)
const busy = ref(false)

async function startRename(id: string, name: string, icon: string | null = null) {
  confirmId.value = null
  editingId.value = id
  editName.value = name
  editIcon.value = icon
  editError.value = null
  await nextTick()
  document.getElementById(`category-rename-${id}`)?.focus()
}

function cancelRename() {
  editingId.value = null
  editError.value = null
}

async function rename(id: string) {
  const name = editName.value.trim()
  if (!name) {
    editError.value = t('editor.categories.nameRequired')
    return
  }
  busy.value = true
  try {
    await categoryApi.update(id, { name, icon: editIcon.value })
    await refresh()
    editingId.value = null
    toast.add({ title: t('categories.renamed'), color: 'success', icon: 'i-lucide-check' })
  } catch (e) {
    editError.value = isCategoryNameTaken(e)
      ? t('editor.categories.taken')
      : apiErrorMessage(e, t('auth.errors.generic'))
  } finally {
    busy.value = false
  }
}

function askDelete(id: string) {
  editingId.value = null
  confirmId.value = id
}

async function remove(id: string, name: string) {
  busy.value = true
  try {
    await categoryApi.remove(id)
    await refresh()
    confirmId.value = null
    emit('deleted', id)
    toast.add({
      title: t('categories.deleted', { name }),
      color: 'success',
      icon: 'i-lucide-check',
    })
  } catch (e) {
    toast.add({ title: apiErrorMessage(e, t('auth.errors.generic')), color: 'error' })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div>
    <p v-if="!own.length" class="text-sm text-muted">{{ t('categories.noOwn') }}</p>
    <ul v-else class="divide-y divide-(--ui-border-muted)" data-testid="own-categories">
      <li v-for="c in own" :key="c.id" class="py-2">
        <form v-if="editingId === c.id" class="space-y-2" novalidate @submit.prevent="rename(c.id)">
          <UFormField
            :label="t('categories.renameLabel', { name: c.name })"
            :error="editError ?? undefined"
          >
            <UInput
              :id="`category-rename-${c.id}`"
              v-model="editName"
              :maxlength="80"
              autocomplete="off"
              size="xl"
              class="w-full"
              @keydown.esc.prevent="cancelRename"
            />
          </UFormField>
          <RecipeCategoryIconPicker v-model="editIcon" />
          <div class="flex gap-2">
            <UButton type="submit" class="min-h-11" :loading="busy">
              {{ t('common.save') }}
            </UButton>
            <UButton variant="ghost" color="neutral" class="min-h-11" @click="cancelRename">
              {{ t('common.cancel') }}
            </UButton>
          </div>
        </form>
        <div v-else-if="confirmId === c.id" role="alert" class="space-y-2">
          <p class="text-sm text-default">{{ t('categories.deleteConfirm', { name: c.name }) }}</p>
          <div class="flex gap-2">
            <UButton color="error" class="min-h-11" :loading="busy" @click="remove(c.id, c.name)">
              {{ t('common.delete') }}
            </UButton>
            <UButton variant="ghost" color="neutral" class="min-h-11" @click="confirmId = null">
              {{ t('common.cancel') }}
            </UButton>
          </div>
        </div>
        <div v-else class="flex items-center gap-2">
          <UIcon :name="categoryIcon(c)" class="size-4 shrink-0 text-muted" />
          <span class="min-w-0 flex-1 truncate text-default">{{ c.name }}</span>
          <UButton
            variant="ghost"
            color="neutral"
            icon="i-lucide-pencil"
            class="size-11 shrink-0 justify-center"
            :aria-label="t('categories.rename', { name: c.name })"
            @click="startRename(c.id, c.name, c.icon)"
          />
          <UButton
            variant="ghost"
            color="error"
            icon="i-lucide-trash-2"
            class="size-11 shrink-0 justify-center"
            :aria-label="t('categories.delete', { name: c.name })"
            @click="askDelete(c.id)"
          />
        </div>
      </li>
    </ul>
  </div>
</template>
