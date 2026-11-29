<script setup lang="ts">
/**
 * Presentational hardcover cookbook: narrow spine with hinge, hinted page block, typographic
 * cover on a palette colour or a photo cover. Width comes from the parent (100 %); all
 * typography scales with the cover via container query units.
 *
 * Hover/press lift reacts to a parent element with the `group` class (e.g. a wrapping link).
 */
const props = withDefaults(
  defineProps<{
    title: string
    subtitle?: string | null
    coverUrl?: string | null
    palette?: string | null
    recipeCount?: number | null
    size?: 'sm' | 'md' | 'lg'
    shared?: boolean
    loading?: boolean
    /** Hide the book from assistive tech when the surrounding element already names it. */
    decorative?: boolean
    /** Show title/subtitle on photo covers (typographic covers always show the title). */
    showTitle?: boolean
  }>(),
  {
    subtitle: null,
    coverUrl: null,
    palette: null,
    recipeCount: null,
    size: 'md',
    shared: false,
    loading: false,
    decorative: false,
    showTitle: true,
  },
)

const { t, locale } = useI18n()

const imageFailed = ref(false)
watch(
  () => props.coverUrl,
  () => (imageFailed.value = false),
)

const hasImage = computed(() => !!props.coverUrl && !imageFailed.value)
/** Shrink the title a little when it contains a very long word (e.g. German compounds). */
const titleScale = computed(() => {
  const longest = Math.max(0, ...props.title.split(/\s+/).map((w) => w.length))
  return longest > 11 ? Math.max(0.72, 11 / longest) : 1
})
const paletteName = computed(() => resolvePalette(props.palette, props.title))
const paletteVars = computed(() => {
  const p = paletteName.value
  return {
    '--cover-bg': `var(--mise-cover-${p}-bg)`,
    '--cover-ink': `var(--mise-cover-${p}-ink)`,
    '--cover-ink-soft': `var(--mise-cover-${p}-ink-soft)`,
    // On photos the spine is a translucent shade over the image instead of a palette colour.
    '--cover-spine': hasImage.value ? 'var(--mise-book-shade)' : `var(--mise-cover-${p}-spine)`,
    '--title-scale': String(titleScale.value),
  }
})

const showDetails = computed(() => props.size !== 'sm')
const hasCount = computed(() => showDetails.value && typeof props.recipeCount === 'number')

const a11y = computed(() =>
  props.decorative || props.loading
    ? { 'aria-hidden': 'true' as const }
    : { role: 'img', 'aria-label': t('cookbook.coverAlt', { title: props.title }) },
)
</script>

<template>
  <div
    class="mise-book group-hover:-translate-y-1 group-active:translate-y-0 group-active:scale-[0.98]"
    :class="[`mise-book--${size}`, { 'mise-book--loading': loading, 'mise-book--photo': hasImage }]"
    :style="paletteVars"
    v-bind="a11y"
  >
    <div class="mise-book__pages" />

    <div class="mise-book__cover" :class="{ 'animate-pulse': loading }">
      <template v-if="!loading">
        <template v-if="hasImage">
          <img
            :src="coverUrl!"
            alt=""
            loading="lazy"
            decoding="async"
            class="absolute inset-0 size-full object-cover"
            @error="imageFailed = true"
          />
          <template v-if="showTitle">
            <div class="mise-book__scrim" />
            <div class="mise-book__photo-text">
              <p class="mise-book__title mise-book__title--photo" :lang="locale">{{ title }}</p>
              <p v-if="subtitle && showDetails" class="mise-book__subtitle">{{ subtitle }}</p>
            </div>
          </template>
        </template>

        <div v-else class="mise-book__type">
          <span class="mise-book__rule" />
          <div class="min-w-0">
            <p class="mise-book__title" :lang="locale">{{ title }}</p>
            <template v-if="subtitle && showDetails">
              <span class="mise-book__rule mise-book__rule--short" />
              <p class="mise-book__subtitle">{{ subtitle }}</p>
            </template>
          </div>
          <div v-if="showDetails" class="mise-book__foot">
            <span v-if="hasCount" class="mise-book__count">
              {{ t('cookbook.recipeCount', recipeCount!) }}
            </span>
            <UIcon v-if="shared" name="i-lucide-users" class="mise-book__shared-inline" />
            <span class="mise-book__mark">mise<span class="mise-book__dot">.</span></span>
          </div>
        </div>

        <span v-if="shared && (hasImage || !showDetails)" class="mise-book__badge">
          <UIcon name="i-lucide-users" class="size-full" />
        </span>
      </template>

      <div class="mise-book__spine" />
    </div>
  </div>
</template>

<style scoped>
.mise-book {
  container-type: inline-size;
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 4;
  transition: transform 220ms cubic-bezier(0.2, 0.7, 0.3, 1);
  will-change: transform;
  --page-x: max(3px, 2.2cqw);
  --page-y: max(2px, 1.4cqw);
  --spine-w: 5.5cqw;
}

/* Page block peeking out on the right and at the bottom */
.mise-book__pages {
  position: absolute;
  top: var(--page-y);
  left: 8cqw;
  right: 0;
  bottom: 0;
  border-radius: 0 3px 3px 0;
  background:
    repeating-linear-gradient(
      to right,
      var(--mise-book-pages) 0 1px,
      var(--mise-book-pages-line) 1px 1.6px
    ),
    var(--mise-book-pages);
  box-shadow: var(--mise-shadow-book);
}

.mise-book__cover {
  position: absolute;
  inset: 0 var(--page-x) var(--page-y) 0;
  overflow: hidden;
  border-radius: 2px 4px 4px 2px;
  background-color: var(--cover-bg);
  color: var(--cover-ink);
  box-shadow:
    var(--mise-shadow-book),
    inset 0 0 0 1px var(--mise-book-edge);
}

.mise-book--loading .mise-book__cover,
.mise-book--loading .mise-book__pages {
  background: var(--ui-bg-accented);
  box-shadow: none;
}

/* Spine + hinge: solid spine strip, a fine fold line and a soft groove */
.mise-book__spine {
  position: absolute;
  inset-block: 0;
  left: 0;
  width: calc(var(--spine-w) * 2.2);
  pointer-events: none;
  background:
    linear-gradient(to right, var(--mise-book-highlight), transparent 1.2cqw),
    linear-gradient(
      to right,
      transparent var(--spine-w),
      var(--mise-book-shade) var(--spine-w),
      var(--mise-book-shade) calc(var(--spine-w) + 1px),
      var(--mise-book-highlight) calc(var(--spine-w) + 1px),
      transparent calc(var(--spine-w) + 2.5px)
    ),
    linear-gradient(
      to right,
      transparent calc(var(--spine-w) + 1px),
      var(--mise-book-shade-soft) calc(var(--spine-w) + 1.5cqw),
      transparent 100%
    ),
    linear-gradient(to right, var(--cover-spine) var(--spine-w), transparent var(--spine-w));
}
.mise-book--loading .mise-book__spine {
  background: linear-gradient(
    to right,
    transparent var(--spine-w),
    var(--mise-book-shade-soft) var(--spine-w),
    transparent calc(var(--spine-w) + 1.5px)
  );
}

/* Typographic cover */
.mise-book__type {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: 7cqw;
  padding: 11cqw 8cqw 8cqw calc(var(--spine-w) + 8cqw);
}

.mise-book__rule {
  display: block;
  height: 1px;
  width: 100%;
  background: currentColor;
  opacity: 0.35;
}
.mise-book__rule--short {
  width: 18cqw;
  margin-block: 5cqw 4cqw;
  opacity: 0.5;
}

.mise-book__title {
  font-family: var(--font-serif);
  font-weight: 600;
  font-size: calc(10cqw * var(--title-scale, 1));
  line-height: 1.14;
  letter-spacing: -0.012em;
  text-wrap: balance;
  overflow-wrap: break-word;
  hyphens: auto;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.mise-book--sm .mise-book__title {
  font-size: calc(12cqw * var(--title-scale, 1));
  -webkit-line-clamp: 5;
}
.mise-book--lg .mise-book__title {
  font-size: calc(11.5cqw * var(--title-scale, 1));
}

.mise-book__subtitle {
  font-family: var(--font-serif);
  font-style: italic;
  font-size: 6.4cqw;
  line-height: 1.3;
  color: var(--cover-ink-soft);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.mise-book__foot {
  margin-top: auto;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 4cqw;
  padding-top: 4cqw;
  border-top: 1px solid color-mix(in srgb, currentColor 35%, transparent);
  color: var(--cover-ink-soft);
}
.mise-book__count {
  font-size: 5.2cqw;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.mise-book__mark {
  margin-left: auto;
  font-family: var(--font-serif);
  font-weight: 600;
  font-size: 6.4cqw;
  letter-spacing: -0.01em;
}
.mise-book__dot {
  color: var(--cover-ink);
}
.mise-book__shared-inline {
  flex-shrink: 0;
  width: 7cqw;
  height: 7cqw;
  align-self: center;
}

/* Narrow covers (dense grids, thumbnails): keep only what stays legible */
@container (max-width: 135px) {
  .mise-book__count,
  .mise-book__mark {
    display: none;
  }
  .mise-book__foot {
    padding-top: 0;
  }
  .mise-book__title {
    font-size: max(11px, calc(11cqw * var(--title-scale, 1)));
  }
  .mise-book__subtitle {
    font-size: max(9px, 6.4cqw);
  }
}
@container (max-width: 100px) {
  .mise-book__subtitle,
  .mise-book__rule--short,
  .mise-book__foot {
    display: none;
  }
}

/* Photo cover */
.mise-book__scrim {
  position: absolute;
  inset: 40% 0 0 0;
  background: linear-gradient(
    to top,
    var(--mise-cover-scrim) 0%,
    var(--mise-cover-scrim) 35%,
    var(--mise-cover-scrim-clear) 100%
  );
}
.mise-book__photo-text {
  position: absolute;
  inset: auto 0 0 0;
  padding: 0 8cqw 8cqw calc(var(--spine-w) + 8cqw);
  color: var(--mise-cover-image-ink);
}
.mise-book__title--photo {
  font-size: calc(9.5cqw * var(--title-scale, 1));
  -webkit-line-clamp: 3;
}
.mise-book__photo-text .mise-book__subtitle {
  margin-top: 2cqw;
  color: var(--mise-cover-image-ink);
  font-size: 5.8cqw;
}

/* Shared indicator */
.mise-book__badge {
  position: absolute;
  top: 6cqw;
  right: 6cqw;
  width: max(18px, 13cqw);
  height: max(18px, 13cqw);
  padding: max(3.5px, 2.6cqw);
  border-radius: 9999px;
  color: var(--cover-ink);
  background: color-mix(in srgb, var(--cover-spine) 70%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cover-ink) 25%, transparent);
}
.mise-book--photo .mise-book__badge {
  color: var(--mise-cover-image-ink);
  background: var(--mise-cover-scrim);
  box-shadow: none;
}
</style>
