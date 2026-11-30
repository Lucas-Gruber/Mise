<script setup lang="ts">
import type { MediaRendition } from '#shared/schemas/media'
import { mediaRenditionUrl, mediaSrcset } from '~/utils/media'

/**
 * Stored image with `srcset` over all renditions. The box reserves its aspect ratio up front (no
 * layout shift), shows a muted placeholder while loading and a token-styled fallback when the
 * image cannot be loaded (deleted, offline, no permission).
 */
const props = withDefaults(
  defineProps<{
    mediaId: string
    alt?: string | null
    /** `sizes` attribute, e.g. "(min-width: 1024px) 944px, 100vw". */
    sizes?: string
    /** CSS aspect ratio of the box, e.g. "4 / 3"; null when the caller sizes the box (classes). */
    aspect?: string | null
    /** Load immediately with high priority (hero images above the fold). */
    eager?: boolean
    /** Fallback `src` for browsers without srcset support. */
    rendition?: MediaRendition
    /** Original width if known; avoids requesting renditions that are not larger. */
    originalWidth?: number | null
    fit?: 'cover' | 'contain'
    imgClass?: string
  }>(),
  {
    alt: '',
    sizes: '100vw',
    aspect: '4 / 3',
    eager: false,
    rendition: 'w1280',
    originalWidth: null,
    fit: 'cover',
    imgClass: '',
  },
)

const { t } = useI18n()
const failed = ref(false)
const loaded = ref(false)
const img = ref<HTMLImageElement | null>(null)

watch(
  () => props.mediaId,
  () => {
    failed.value = false
    loaded.value = false
  },
)

// The load event can fire before hydration; pick up already-complete images.
onMounted(() => {
  const el = img.value
  if (el?.complete) {
    if (el.naturalWidth > 0) loaded.value = true
    else failed.value = true
  }
})

const srcset = computed(() => mediaSrcset(props.mediaId, props.originalWidth))
const src = computed(() => mediaRenditionUrl(props.mediaId, props.rendition))
</script>

<template>
  <div
    class="relative overflow-hidden bg-muted"
    :style="aspect ? { aspectRatio: aspect } : undefined"
    data-slot="responsive-image"
  >
    <div
      v-if="failed"
      class="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-3 text-center text-muted"
      :role="alt ? 'img' : undefined"
      :aria-label="alt || undefined"
      :aria-hidden="alt ? undefined : 'true'"
    >
      <UIcon name="i-lucide-image-off" class="size-6 shrink-0" />
      <span class="text-xs">{{ t('media.unavailable') }}</span>
    </div>
    <img
      v-else
      ref="img"
      :src="src"
      :srcset="srcset"
      :sizes="sizes"
      :alt="alt ?? ''"
      :loading="eager ? 'eager' : 'lazy'"
      :fetchpriority="eager ? 'high' : undefined"
      decoding="async"
      class="mise-responsive-image absolute inset-0 block size-full"
      :class="[
        fit === 'cover' ? 'object-cover' : 'object-contain',
        loaded ? 'opacity-100' : 'opacity-0',
        imgClass,
      ]"
      @load="loaded = true"
      @error="failed = true"
    />
  </div>
</template>

<style scoped>
/* Reduced motion is handled globally in main.css. */
.mise-responsive-image {
  transition: opacity 0.25s ease-out;
}
</style>
