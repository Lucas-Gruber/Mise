<script setup lang="ts">
import { isCoverImage, withCoverImage, withImageText, type EditorImage } from '~/utils/media'

/** Cover photo of the recipe (`images[]` entry with role "cover") with alt text. */
const { t } = useI18n()
const { draft } = useRecipeEditorContext()

const images = computed<EditorImage[]>({
  get: () =>
    Array.isArray(draft.value.extra.images) ? (draft.value.extra.images as EditorImage[]) : [],
  set: (list) => {
    draft.value.extra.images = list
  },
})
const coverIndex = computed(() => images.value.findIndex(isCoverImage))
const cover = computed(() => images.value[coverIndex.value] ?? null)

const mediaId = computed<string | null>({
  get: () => cover.value?.mediaId ?? null,
  set: (id) => {
    if (id) images.value = withCoverImage(images.value, id)
    else images.value = images.value.filter((image) => !isCoverImage(image))
  },
})

function setAlt(value: string) {
  const list = [...images.value]
  list[coverIndex.value] = withImageText(list[coverIndex.value]!, 'alt', value)
  images.value = list
}
</script>

<template>
  <div class="space-y-3">
    <div
      v-if="cover && !cover.mediaId && cover.url"
      class="flex items-center gap-3 rounded-xl bg-muted p-4 text-sm text-toned"
    >
      <UIcon name="i-lucide-link" class="size-5 shrink-0 text-muted" />
      <span class="min-w-0 flex-1">{{ t('media.pendingImport') }}</span>
      <UButton
        variant="ghost"
        color="neutral"
        icon="i-lucide-trash-2"
        class="min-h-11 min-w-11 justify-center"
        :aria-label="t('media.removeLabel', { label: t('media.cover') })"
        @click="mediaId = null"
      />
    </div>
    <MediaImageUpload
      v-else
      v-model="mediaId"
      kind="recipe_image"
      :label="t('media.cover')"
      :alt="cover?.alt"
      aspect="16 / 10"
      sizes="(min-width: 1024px) 40rem, 100vw"
    />
    <UFormField v-if="cover" :label="t('media.altText')" :help="t('media.altHelp')">
      <UInput
        id="editor-field-cover-alt"
        :model-value="cover.alt ?? ''"
        :placeholder="t('media.altPlaceholder')"
        maxlength="300"
        size="xl"
        class="w-full"
        @update:model-value="setAlt(String($event ?? ''))"
      />
    </UFormField>
  </div>
</template>
