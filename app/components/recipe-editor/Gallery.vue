<script setup lang="ts">
import type { MediaInfo } from '#shared/schemas/media'
import { RECIPE_LIMITS } from '#shared/schemas/recipe'
import { isCoverImage, promoteToCover, withImageText, type EditorImage } from '~/utils/media'

/** Further recipe photos (`images[]` with role "gallery"): add, remove, reorder, alt text. */
const { t } = useI18n()
const { draft } = useRecipeEditorContext()

const images = computed<EditorImage[]>({
  get: () =>
    Array.isArray(draft.value.extra.images) ? (draft.value.extra.images as EditorImage[]) : [],
  set: (list) => {
    draft.value.extra.images = list
  },
})
/** Gallery entries with their index in the full `images` array. */
const gallery = computed(() =>
  images.value
    .map((image, index) => ({ image, index }))
    .filter(({ image }) => !isCoverImage(image)),
)
const full = computed(() => images.value.length >= RECIPE_LIMITS.images)

function add(info: MediaInfo) {
  images.value = [...images.value, { mediaId: info.id, role: 'gallery' }]
}

function remove(index: number) {
  images.value = images.value.filter((_, i) => i !== index)
}

/** Swaps a gallery image with its previous/next gallery neighbour. */
function move(position: number, delta: -1 | 1) {
  const a = gallery.value[position]
  const b = gallery.value[position + delta]
  if (!a || !b) return
  const list = [...images.value]
  list[a.index] = b.image
  list[b.index] = a.image
  images.value = list
}

function setText(index: number, field: 'alt' | 'caption', value: string) {
  const list = [...images.value]
  list[index] = withImageText(list[index]!, field, value)
  images.value = list
}

function makeCover(index: number) {
  images.value = promoteToCover(images.value, index)
}
</script>

<template>
  <RecipeEditorSection
    id="editor-gallery"
    :title="t('media.gallery')"
    :description="t('media.galleryHint')"
  >
    <div class="rounded-xl bg-surface p-3 shadow-soft ring-1 ring-default sm:p-4">
      <ul v-if="gallery.length" class="mb-3 space-y-3">
        <li
          v-for="({ image, index }, position) in gallery"
          :key="`${image.mediaId ?? image.url}-${index}`"
          class="flex items-start gap-3"
        >
          <div class="w-24 shrink-0 overflow-hidden rounded-lg ring-1 ring-default sm:w-28">
            <MediaResponsiveImage
              v-if="image.mediaId"
              :media-id="image.mediaId"
              :alt="image.alt"
              rendition="w320"
              sizes="7rem"
              aspect="1 / 1"
            />
            <div
              v-else
              class="flex aspect-square items-center justify-center bg-muted text-muted"
              :title="t('media.pendingImport')"
            >
              <UIcon name="i-lucide-link" class="size-5" />
            </div>
          </div>
          <div class="min-w-0 flex-1 space-y-2">
            <UInput
              :model-value="image.alt ?? ''"
              :placeholder="t('media.altShortPlaceholder')"
              :aria-label="t('media.altFor', { n: position + 1 })"
              maxlength="300"
              size="lg"
              class="w-full"
              @update:model-value="setText(index, 'alt', String($event ?? ''))"
            />
            <UInput
              :model-value="image.caption ?? ''"
              :placeholder="t('media.captionPlaceholder')"
              :aria-label="t('media.captionFor', { n: position + 1 })"
              maxlength="300"
              size="lg"
              class="w-full"
              @update:model-value="setText(index, 'caption', String($event ?? ''))"
            />
          </div>
          <RecipeEditorRowMenu
            :label="t('media.imageMenu', { n: position + 1 })"
            :can-move-up="position > 0"
            :can-move-down="position < gallery.length - 1"
            :extra="[
              {
                label: t('media.makeCover'),
                icon: 'i-lucide-image',
                onSelect: () => makeCover(index),
              },
            ]"
            @up="move(position, -1)"
            @down="move(position, 1)"
            @remove="remove(index)"
          />
        </li>
      </ul>
      <MediaImageUpload
        v-if="!full"
        mode="add"
        kind="recipe_image"
        :label="t('media.addGalleryImage')"
        @uploaded="add"
      >
        {{ t('media.addGalleryHint') }}
      </MediaImageUpload>
      <p v-else class="text-sm text-muted">
        {{ t('media.limitReached', { max: RECIPE_LIMITS.images }) }}
      </p>
    </div>
  </RecipeEditorSection>
</template>
