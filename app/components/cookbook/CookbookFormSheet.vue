<script setup lang="ts">
import type { CookbookDetail } from '#shared/schemas/cookbook'
import { COVER_PALETTES } from '~/utils/cookbook-palettes'

const props = defineProps<{ cookbook?: CookbookDetail | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [cookbook: CookbookDetail] }>()

const { t } = useI18n()
const toast = useToast()

const form = reactive({
  title: '',
  subtitle: '',
  description: '',
  palette: '' as string,
  coverMediaId: null as string | null,
})
const pending = ref(false)
const error = ref<string | null>(null)

watch(open, (isOpen) => {
  if (!isOpen) return
  error.value = null
  form.title = props.cookbook?.title ?? ''
  form.subtitle = props.cookbook?.subtitle ?? ''
  form.description = props.cookbook?.description ?? ''
  form.palette = props.cookbook?.coverStyle?.palette ?? ''
  form.coverMediaId = props.cookbook?.coverMediaId ?? null
})

async function submit() {
  if (!form.title.trim()) {
    error.value = t('cookbooks.form.titleRequired')
    return
  }
  pending.value = true
  error.value = null
  const payload = {
    title: form.title.trim(),
    subtitle: form.subtitle.trim() || null,
    description: form.description.trim() || null,
    coverStyle: form.palette ? { palette: form.palette } : null,
    coverMediaId: form.coverMediaId,
  }
  try {
    const saved = props.cookbook
      ? await cookbookApi.update(props.cookbook.id, payload)
      : await cookbookApi.create(payload)
    toast.add({
      title: props.cookbook ? t('cookbooks.form.updated') : t('cookbooks.form.created'),
      color: 'success',
      icon: 'i-lucide-check',
    })
    emit('saved', saved)
    open.value = false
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
    :title="cookbook ? t('cookbooks.form.editTitle') : t('nav.newCookbook')"
  >
    <form id="cookbook-form" class="space-y-4" novalidate @submit.prevent="submit">
      <UFormField :label="t('cookbooks.form.title')" name="title" required>
        <UInput
          v-model="form.title"
          :placeholder="t('cookbooks.form.titlePlaceholder')"
          size="xl"
          class="w-full"
          autofocus
        />
      </UFormField>
      <UFormField :label="t('cookbooks.form.subtitle')" name="subtitle">
        <UInput v-model="form.subtitle" size="xl" class="w-full" />
      </UFormField>
      <UFormField :label="t('cookbooks.form.description')" name="description">
        <UTextarea v-model="form.description" :rows="3" autoresize class="w-full" />
      </UFormField>

      <fieldset>
        <legend class="mb-2 text-sm font-medium text-highlighted">
          {{ t('media.cookbookCoverLegend') }}
        </legend>
        <div class="flex items-start gap-4">
          <div class="w-28 shrink-0 sm:w-32">
            <MediaImageUpload
              v-model="form.coverMediaId"
              kind="cookbook_cover"
              :label="t('media.cookbookCover')"
              aspect="3 / 4"
              sizes="8rem"
              size="sm"
            />
          </div>
          <div class="min-w-0 flex-1">
            <p class="mb-3 text-sm text-toned">
              {{
                form.coverMediaId ? t('media.cookbookCoverPhotoHint') : t('media.cookbookCoverHint')
              }}
            </p>
            <p class="mb-2 text-sm font-medium text-highlighted">
              {{ t('media.cookbookPalette') }}
            </p>
            <div class="flex flex-wrap gap-2.5">
              <label
                v-for="palette in COVER_PALETTES"
                :key="palette"
                class="relative cursor-pointer rounded-full has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
                :title="palette"
              >
                <input v-model="form.palette" type="radio" :value="palette" class="sr-only" />
                <span
                  class="block size-9 rounded-full border-2"
                  :class="form.palette === palette ? 'border-primary' : 'border-transparent'"
                  :style="{ backgroundColor: `var(--mise-cover-${palette}-bg)` }"
                >
                  <span class="sr-only">{{ palette }}</span>
                </span>
              </label>
            </div>
          </div>
        </div>
      </fieldset>

      <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
    </form>

    <template #footer>
      <div class="flex w-full gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          size="lg"
          class="flex-1 justify-center"
          @click="open = false"
        >
          {{ t('common.cancel') }}
        </UButton>
        <UButton
          type="submit"
          form="cookbook-form"
          size="lg"
          class="flex-1 justify-center"
          :loading="pending"
        >
          {{ t('common.save') }}
        </UButton>
      </div>
    </template>
  </AppSheet>
</template>
