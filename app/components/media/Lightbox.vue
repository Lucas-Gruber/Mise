<script setup lang="ts">
import { mediaRenditionUrl, mediaSrcset, type MediaImageRef } from '~/utils/media'

/**
 * Full-screen image viewer. Accessible dialog (focus trap and Escape via UModal); arrow keys and
 * the on-screen buttons switch images, swiping works on touch screens.
 */
const props = defineProps<{ images: MediaImageRef[]; title: string }>()
const open = defineModel<boolean>('open', { default: false })
const index = defineModel<number>('index', { default: 0 })
const { t } = useI18n()

const count = computed(() => props.images.length)
const current = computed(() => props.images[Math.min(index.value, count.value - 1)] ?? null)

function go(delta: number) {
  if (count.value < 2) return
  index.value = (index.value + delta + count.value) % count.value
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowRight') {
    event.preventDefault()
    go(1)
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault()
    go(-1)
  }
}

let touchX: number | null = null
function onTouchStart(event: TouchEvent) {
  touchX = event.touches[0]?.clientX ?? null
}
function onTouchEnd(event: TouchEvent) {
  const end = event.changedTouches[0]?.clientX
  if (touchX === null || end === undefined) return
  const dx = end - touchX
  touchX = null
  if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1)
}
</script>

<template>
  <UModal
    v-model:open="open"
    fullscreen
    :title="title"
    :description="t('media.lightbox.description')"
    :ui="{ content: 'bg-default' }"
  >
    <template #content="{ close }">
      <div
        class="flex h-full flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
        @keydown="onKeydown"
      >
        <div class="flex items-center justify-between gap-2 px-3 py-2">
          <p class="px-1 text-sm text-muted tabular-nums" aria-live="polite">
            {{ t('media.lightbox.position', { n: index + 1, total: count }) }}
          </p>
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-lucide-x"
            class="min-h-11 min-w-11 justify-center"
            :aria-label="t('common.close')"
            @click="close"
          />
        </div>

        <figure
          v-if="current"
          class="relative flex min-h-0 flex-1 flex-col items-center justify-center px-2 sm:px-16"
          @touchstart.passive="onTouchStart"
          @touchend="onTouchEnd"
        >
          <img
            :key="current.mediaId"
            :src="mediaRenditionUrl(current.mediaId, 'w1280')"
            :srcset="mediaSrcset(current.mediaId)"
            sizes="100vw"
            :alt="current.alt ?? ''"
            decoding="async"
            class="max-h-full min-h-0 max-w-full rounded-md object-contain"
          />
          <figcaption
            v-if="current.caption"
            class="mt-3 max-w-2xl px-2 text-center text-sm text-toned"
          >
            {{ current.caption }}
          </figcaption>

          <template v-if="count > 1">
            <UButton
              color="neutral"
              variant="soft"
              icon="i-lucide-chevron-left"
              class="absolute top-1/2 left-2 min-h-11 min-w-11 -translate-y-1/2 justify-center rounded-full"
              :aria-label="t('media.lightbox.previous')"
              @click="go(-1)"
            />
            <UButton
              color="neutral"
              variant="soft"
              icon="i-lucide-chevron-right"
              class="absolute top-1/2 right-2 min-h-11 min-w-11 -translate-y-1/2 justify-center rounded-full"
              :aria-label="t('media.lightbox.next')"
              @click="go(1)"
            />
          </template>
        </figure>
      </div>
    </template>
  </UModal>
</template>
