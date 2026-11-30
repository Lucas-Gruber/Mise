<script setup lang="ts">
import type { MediaInfo, MediaKind } from '#shared/schemas/media'
import { MEDIA_MAX_BYTES } from '#shared/schemas/media'
import { formatMegabytes } from '~/utils/media'

/**
 * Image slot with upload. `mode="single"` manages one image via v-model (media id) with replace
 * and remove; `mode="add"` is a compact "add photo" tile that emits each uploaded image and
 * resets itself (galleries, step images).
 *
 * Tapping opens the system picker (`accept="image/*"` offers camera and photo library on
 * phones; iOS converts HEIC to JPEG). Large photos are downscaled on the device first.
 */
const props = withDefaults(
  defineProps<{
    kind: MediaKind
    /** Accessible name of the slot, e.g. "Titelbild". */
    label: string
    mode?: 'single' | 'add'
    aspect?: string
    sizes?: string
    /** Alt text of the current image (single mode preview). */
    alt?: string | null
    eager?: boolean
    disabled?: boolean
    /** `sm` for narrow slots (e.g. a book cover): shorter texts, icon-only actions. */
    size?: 'sm' | 'lg'
  }>(),
  {
    mode: 'single',
    aspect: '4 / 3',
    sizes: '(min-width: 1024px) 40rem, 100vw',
    alt: '',
    eager: false,
    disabled: false,
    size: 'lg',
  },
)
const model = defineModel<string | null>({ default: null })
const emit = defineEmits<{ uploaded: [info: MediaInfo]; removed: [] }>()

const { t, locale } = useI18n()
const upload = useMediaUpload(() => props.kind)
const { status, progress, error, previewUrl, canRetry, busy } = upload
const input = ref<HTMLInputElement | null>(null)
const announcement = ref('')
const dragging = ref(false)
const inputId = useId()

const maxText = computed(() => formatMegabytes(MEDIA_MAX_BYTES, locale.value))
const percent = computed(() => Math.round(progress.value * 100))
const hasImage = computed(() => props.mode === 'single' && !!model.value)
const compact = computed(() => props.mode === 'add')
const small = computed(() => props.size === 'sm')

watch(status, (s) => {
  if (s === 'preparing') announcement.value = t('media.status.preparing')
  else if (s === 'uploading') announcement.value = t('media.status.uploading')
  else if (s === 'done') announcement.value = t('media.status.done')
})

function choose() {
  if (props.disabled || busy.value) return
  input.value?.click()
}

function finish(info: MediaInfo | null) {
  if (!info) return
  if (props.mode === 'single') model.value = info.id
  emit('uploaded', info)
  upload.reset()
}

async function handle(file: File | undefined) {
  if (file) finish(await upload.upload(file))
}

async function retry() {
  finish(await upload.retry())
}

function onChange(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  // Allow choosing the same file again (e.g. after an error).
  target.value = ''
  void handle(file)
}

function onDrop(event: DragEvent) {
  dragging.value = false
  if (props.disabled || busy.value) return
  void handle(event.dataTransfer?.files?.[0])
}

function remove() {
  upload.reset()
  model.value = null
  announcement.value = t('media.status.removed')
  emit('removed')
}

function dismiss() {
  upload.reset()
}
// A file chosen before the app hydrated would be ignored silently.
const hydrated = useMounted()
</script>

<template>
  <div
    class="mise-image-upload w-full"
    :class="compact ? 'flex flex-wrap items-center gap-x-3' : ''"
  >
    <input
      :id="inputId"
      ref="input"
      type="file"
      accept="image/*"
      class="sr-only"
      tabindex="-1"
      :aria-label="t('media.chooseFor', { label })"
      :disabled="disabled || !hydrated"
      :data-testid="`media-input-${kind}`"
      @change="onChange"
    />

    <!-- Current image (single mode) -->
    <div
      v-if="hasImage && !busy"
      class="group relative overflow-hidden rounded-xl ring-1 ring-default"
    >
      <MediaResponsiveImage
        :media-id="model!"
        :alt="alt"
        :aspect="aspect"
        :sizes="sizes"
        :eager="eager"
      />
      <div
        class="absolute inset-x-0 bottom-0 flex justify-end"
        :class="small ? 'gap-1.5 p-1.5' : 'gap-2 p-2.5'"
      >
        <UButton
          color="neutral"
          variant="solid"
          size="md"
          icon="i-lucide-replace"
          class="mise-image-upload__action min-h-11 min-w-11 justify-center"
          :disabled="disabled"
          :aria-label="t('media.replaceLabel', { label })"
          @click="choose"
        >
          <span v-if="!small">{{ t('media.replace') }}</span>
        </UButton>
        <UButton
          color="neutral"
          variant="solid"
          size="md"
          icon="i-lucide-trash-2"
          class="mise-image-upload__action min-h-11 min-w-11 justify-center"
          :disabled="disabled"
          :aria-label="t('media.removeLabel', { label })"
          @click="remove"
        />
      </div>
    </div>

    <!-- Uploading: local preview with progress -->
    <div
      v-else-if="busy"
      class="relative overflow-hidden rounded-xl bg-muted ring-1 ring-default"
      :class="compact ? 'w-20 shrink-0' : ''"
      :style="{ aspectRatio: compact ? '1 / 1' : aspect }"
      :aria-busy="true"
    >
      <img
        v-if="previewUrl"
        :src="previewUrl"
        alt=""
        class="absolute inset-0 size-full object-cover opacity-60"
      />
      <div
        class="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-default/40 p-2 text-center"
      >
        <UIcon name="i-lucide-loader-circle" class="size-6 animate-spin text-primary" />
        <span v-if="!compact && !small" class="text-sm font-medium text-highlighted">
          {{
            status === 'preparing'
              ? t('media.status.preparing')
              : t('media.status.uploadingPercent', { n: percent })
          }}
        </span>
        <div
          class="h-1.5 overflow-hidden rounded-full bg-accented"
          :class="compact || small ? 'w-12' : 'w-40'"
          role="progressbar"
          :aria-label="t('media.progress')"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="percent"
        >
          <div
            class="h-full rounded-full bg-primary transition-[width]"
            :style="{ width: `${status === 'preparing' ? 5 : Math.max(5, percent)}%` }"
          />
        </div>
      </div>
    </div>

    <!-- Empty: choose / drop -->
    <button
      v-else
      type="button"
      class="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
      :class="[
        dragging
          ? 'border-primary bg-primary-subtle'
          : error
            ? 'border-error/60 bg-muted'
            : 'border-accented bg-muted hover:border-primary hover:bg-primary-subtle',
        compact ? 'w-20 shrink-0 p-1' : small ? 'w-full p-3' : 'w-full p-6',
      ]"
      :style="{ aspectRatio: compact ? '1 / 1' : aspect }"
      :disabled="disabled"
      :aria-label="compact ? label : undefined"
      :aria-describedby="error ? `${inputId}-error` : undefined"
      @click="choose"
      @dragover.prevent="dragging = true"
      @dragleave="dragging = false"
      @drop.prevent="onDrop"
    >
      <span
        class="flex items-center justify-center rounded-full bg-surface text-primary shadow-soft"
        :class="compact ? 'size-9' : 'size-12'"
      >
        <UIcon
          :name="compact ? 'i-lucide-plus' : 'i-lucide-image-plus'"
          :class="compact ? 'size-5' : 'size-6'"
        />
      </span>
      <template v-if="!compact">
        <span class="mt-1 font-medium text-highlighted" :class="small ? 'text-sm' : ''">
          {{ small ? t('media.addPhoto') : label }}
        </span>
        <template v-if="!small">
          <span class="text-sm text-toned">{{ t('media.pickHint') }}</span>
          <span class="text-xs text-muted">{{ t('media.limits', { max: maxText }) }}</span>
        </template>
        <span v-else class="sr-only">{{ label }}</span>
      </template>
    </button>
    <div v-if="compact && $slots.default" class="min-w-0 flex-1 text-sm text-muted">
      <slot />
    </div>

    <div
      v-if="error"
      :id="`${inputId}-error`"
      role="alert"
      class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"
      :class="compact ? 'basis-full' : ''"
    >
      <UIcon name="i-lucide-circle-alert" class="size-4 shrink-0 text-error" />
      <span class="min-w-0 flex-1 text-error">{{ error }}</span>
      <UButton
        v-if="canRetry"
        size="sm"
        variant="soft"
        icon="i-lucide-rotate-cw"
        class="min-h-9"
        @click="retry"
      >
        {{ t('media.retry') }}
      </UButton>
      <UButton size="sm" variant="ghost" color="neutral" class="min-h-9" @click="dismiss">
        {{ t('media.dismiss') }}
      </UButton>
    </div>

    <p class="sr-only" role="status" aria-live="polite">{{ announcement }}</p>
  </div>
</template>

<style scoped>
.mise-image-upload__action {
  background-color: color-mix(in oklab, var(--ui-bg-elevated) 88%, transparent);
  color: var(--ui-text-highlighted);
  backdrop-filter: blur(8px);
  box-shadow: var(--mise-shadow-md);
}
.mise-image-upload__action:hover {
  background-color: var(--ui-bg-elevated);
}
</style>
