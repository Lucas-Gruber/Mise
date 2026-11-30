<script setup lang="ts">
import type { MediaInfo } from '#shared/schemas/media'
import { RECIPE_LIMITS } from '#shared/schemas/recipe'
import { withImageText, type EditorImage } from '~/utils/media'

/** Optional photos of one step (`steps[].images`): small thumbnails with alt text. */
const step = defineModel<DraftStep>({ required: true })
const props = defineProps<{ number: number }>()
const { t } = useI18n()

const images = computed<EditorImage[]>({
  get: () =>
    Array.isArray(step.value.extra.images) ? (step.value.extra.images as EditorImage[]) : [],
  set: (list) => {
    // Keep an image-less step free of the key so blank-step detection still works.
    if (list.length) step.value.extra.images = list
    else delete step.value.extra.images
  },
})
const full = computed(() => images.value.length >= RECIPE_LIMITS.stepImages)

function add(info: MediaInfo) {
  images.value = [...images.value, { mediaId: info.id }]
}
function remove(index: number) {
  images.value = images.value.filter((_, i) => i !== index)
}
function setAlt(index: number, value: string) {
  const list = [...images.value]
  list[index] = withImageText(list[index]!, 'alt', value)
  images.value = list
}
</script>

<template>
  <div>
    <p class="mb-2 text-sm font-medium text-highlighted">{{ t('media.stepImages') }}</p>
    <ul v-if="images.length" class="mb-3 space-y-2">
      <li
        v-for="(image, i) in images"
        :key="`${image.mediaId ?? image.url}-${i}`"
        class="flex items-center gap-2"
      >
        <div class="w-16 shrink-0 overflow-hidden rounded-md ring-1 ring-default">
          <MediaResponsiveImage
            v-if="image.mediaId"
            :media-id="image.mediaId"
            :alt="image.alt"
            rendition="w320"
            sizes="4rem"
            aspect="1 / 1"
          />
          <div v-else class="flex aspect-square items-center justify-center bg-muted text-muted">
            <UIcon name="i-lucide-link" class="size-4" />
          </div>
        </div>
        <UInput
          :model-value="image.alt ?? ''"
          :placeholder="t('media.altShortPlaceholder')"
          :aria-label="t('media.stepAltFor', { step: props.number, n: i + 1 })"
          maxlength="300"
          size="lg"
          class="min-w-0 flex-1"
          @update:model-value="setAlt(i, String($event ?? ''))"
        />
        <UButton
          variant="ghost"
          color="neutral"
          icon="i-lucide-trash-2"
          class="min-h-11 min-w-11 justify-center"
          :aria-label="t('media.removeStepImage', { step: props.number, n: i + 1 })"
          @click="remove(i)"
        />
      </li>
    </ul>
    <MediaImageUpload
      v-if="!full"
      mode="add"
      kind="step_image"
      :label="t('media.addStepImage', { n: props.number })"
      @uploaded="add"
    >
      {{ t('media.stepImagesHint') }}
    </MediaImageUpload>
  </div>
</template>
