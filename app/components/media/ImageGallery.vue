<script setup lang="ts">
import type { MediaImageRef } from '~/utils/media'

/**
 * Grid of thumbnails that open a full-screen lightbox. `variant="inline"` renders smaller,
 * left-aligned thumbnails (step images).
 */
const props = withDefaults(
  defineProps<{
    images: MediaImageRef[]
    /** Name of the image set for the dialog title, e.g. the recipe title. */
    title: string
    variant?: 'grid' | 'inline'
  }>(),
  { variant: 'grid' },
)
const { t } = useI18n()
const open = ref(false)
const index = ref(0)

function show(i: number) {
  index.value = i
  open.value = true
}

const sizes = computed(() =>
  props.variant === 'inline' ? '10rem' : '(min-width: 1024px) 15rem, (min-width: 640px) 33vw, 50vw',
)
</script>

<template>
  <div>
    <ul
      :class="
        variant === 'inline'
          ? 'flex flex-wrap gap-2'
          : 'grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4'
      "
    >
      <li
        v-for="(image, i) in images"
        :key="`${image.mediaId}-${i}`"
        :class="variant === 'inline' ? 'w-32 sm:w-40' : ''"
      >
        <button
          type="button"
          class="group block w-full overflow-hidden rounded-lg ring-1 ring-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          :aria-label="
            image.alt
              ? t('media.openImageNamed', { alt: image.alt })
              : t('media.openImage', { n: i + 1, total: images.length })
          "
          @click="show(i)"
        >
          <MediaResponsiveImage
            :media-id="image.mediaId"
            :alt="image.alt"
            :sizes="sizes"
            rendition="w640"
            :aspect="variant === 'inline' ? '4 / 3' : '1 / 1'"
            img-class="transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </button>
        <p v-if="image.caption && variant === 'grid'" class="mt-1.5 text-sm text-toned">
          {{ image.caption }}
        </p>
      </li>
    </ul>
    <MediaLightbox v-model:open="open" v-model:index="index" :images="images" :title="title" />
  </div>
</template>
