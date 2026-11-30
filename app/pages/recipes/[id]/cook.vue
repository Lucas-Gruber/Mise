<script setup lang="ts">
import { VARIANT_KIND_LABELS } from '#shared/constants'
import type { RecipeView } from '~/composables/useRecipes'
import { isResumable, parseServings, resolveStepIndex } from '~/utils/cooking-session'
import {
  defaultVariantId,
  scaleFactorFor,
  viewIngredientGroups,
  viewSections,
} from '~/utils/recipe-view'
import { stepTimerSpecs } from '~/utils/timers'

/**
 * Cooking mode (MASTERPROMPT §20): one step at a time, large type, timers, wake lock, resumable.
 * Uses the same view model as the recipe page, so amounts, variant and step overrides are
 * identical. Works offline for recipes whose page was loaded before (SSR payload / page cache).
 */
definePageMeta({ layout: 'cooking' })

const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const loc = computed(() => locale.value as 'de' | 'en')
const id = String(route.params.id)

const { data: recipe, error } = await useFetch<RecipeView>(`/api/v1/recipes/${id}`, {
  key: `recipe-cook:${id}`,
  getCachedData: (key, nuxtApp) => {
    if (nuxtApp.isHydrating) return nuxtApp.payload.data[key]
    // Offline client-side navigation: reuse the recipe already loaded by the recipe page.
    if (import.meta.client && !navigator.onLine) {
      return nuxtApp.payload.data[key] ?? nuxtApp.payload.data[`recipe:${id}`]
    }
    return undefined
  },
})
if (error.value?.statusCode === 404) {
  throw createError({ statusCode: 404, statusMessage: t('recipe.notFound'), fatal: true })
}
useHead({
  title: () =>
    recipe.value ? t('cooking.pageTitle', { title: recipe.value.title }) : t('cooking.start'),
})

// ---- servings & variant (query → stored session → recipe defaults) ------------------------
const hasVariant = (v: string | null | undefined): v is string =>
  !!v && !!recipe.value?.variants.some((x) => x.id === v)
const queryServings = parseServings(route.query.servings)
const queryVariant = typeof route.query.variant === 'string' ? route.query.variant : null

const servings = ref<number | null>(queryServings ?? recipe.value?.yield?.amount ?? null)
const variantId = ref<string | null>(
  hasVariant(queryVariant) ? queryVariant : recipe.value ? defaultVariantId(recipe.value) : null,
)
const factor = computed(() => (recipe.value ? scaleFactorFor(recipe.value, servings.value) : 1))
const groups = computed(() =>
  recipe.value ? viewIngredientGroups(recipe.value, factor.value, variantId.value, loc.value) : [],
)
const sections = computed(() =>
  recipe.value ? viewSections(recipe.value, factor.value, variantId.value, loc.value) : [],
)
const flat = computed(() =>
  sections.value.flatMap((section) =>
    section.steps.map((step, i) => ({ step, section, firstOfSection: i === 0 })),
  ),
)
const stepIds = computed(() => flat.value.map((x) => x.step.id))
const total = computed(() => flat.value.length)

const yieldLabel = computed(() => {
  const y = recipe.value?.yield
  if (!y || !servings.value) return ''
  const unit = y.label ?? t(`recipe.yieldUnits.${y.unit}`, servings.value)
  return `${servings.value.toLocaleString(locale.value)} ${unit}`
})
const variantLabel = computed(() => {
  const r = recipe.value
  if (!r || r.variants.length < 2) return ''
  const v = r.variants.find((x) => x.id === variantId.value)
  return v ? (v.label ?? VARIANT_KIND_LABELS[v.kind][loc.value]) : ''
})
const subtitle = computed(() => [yieldLabel.value, variantLabel.value].filter(Boolean).join(' · '))

// ---- step state -------------------------------------------------------------------------
const index = ref(0)
const current = computed(() => flat.value[Math.min(index.value, total.value - 1)] ?? null)
const isLast = computed(() => index.value >= total.value - 1)
const finished = ref(false)
const percent = computed(() =>
  finished.value ? 100 : total.value ? ((index.value + 1) / total.value) * 100 : 0,
)

const session = useCookingSession(id)
const { checked, done } = session
const resumeOffer = ref<number | null>(null)
/** The stored session is only overwritten once the user decided whether to resume. */
const tracking = ref(false)

const allIngredientIds = computed(() => groups.value.flatMap((g) => g.ingredients.map((i) => i.id)))
const checkedCount = computed(
  () => allIngredientIds.value.filter((x) => checked.value.includes(x)).length,
)

function persist() {
  if (!tracking.value || finished.value || !current.value) return
  session.saveSession({
    stepId: current.value.step.id,
    stepIndex: index.value,
    servings: servings.value,
    variantId: variantId.value,
  })
}
watch([index, servings, variantId, tracking], persist)

/** Keeps the URL resumable: a reload continues where the cook is instead of asking again. */
function markUrlResumable() {
  const { restart: _restart, ...query } = route.query
  if (query.resume === '1' && _restart === undefined) return
  router.replace({ query: { ...query, resume: '1' } }).catch(() => {})
}

onMounted(() => {
  const s = session.saved.value
  if (queryServings === null && s?.servings && recipe.value?.yield?.scalable !== false) {
    servings.value = s.servings
  }
  if (queryVariant === null && hasVariant(s?.variantId)) variantId.value = s!.variantId
  if (route.query.restart) {
    startOver()
  } else if (isResumable(s, stepIds.value, done.value)) {
    const at = resolveStepIndex(s, stepIds.value)
    if (route.query.resume) {
      index.value = at
      tracking.value = true
      markUrlResumable()
    } else {
      resumeOffer.value = at
    }
  } else {
    tracking.value = true
    markUrlResumable()
  }
})

function continueSession() {
  if (resumeOffer.value === null) return
  const at = resumeOffer.value
  resumeOffer.value = null
  tracking.value = true
  markUrlResumable()
  go(at, true)
}

function startOver() {
  resumeOffer.value = null
  done.value = done.value.filter((x) => !stepIds.value.includes(x))
  finished.value = false
  tracking.value = true
  markUrlResumable()
  go(0, true)
}

// ---- navigation ---------------------------------------------------------------------------
const heading = ref<HTMLElement | null>(null)
const finishedHeading = ref<HTMLElement | null>(null)
const liveMessage = ref('')

async function afterChange() {
  const c = current.value
  liveMessage.value = finished.value
    ? t('cooking.finished.title')
    : c
      ? t('cooking.stepAnnouncement', {
          n: index.value + 1,
          total: total.value,
          title: c.step.title ?? '',
        })
      : ''
  await nextTick()
  window.scrollTo({ top: 0 })
  // Keep focus on the navigation buttons (repeated "Next"); otherwise move it to the new step.
  const active = document.activeElement as HTMLElement | null
  if (!active || active === document.body || !active.closest('[data-cook-nav]')) {
    ;(finished.value ? finishedHeading.value : heading.value)?.focus({ preventScroll: true })
  }
}

function go(target: number, force = false) {
  const i = Math.max(0, Math.min(total.value - 1, target))
  if (resumeOffer.value !== null) {
    // Navigating instead of answering the offer means starting fresh from here.
    resumeOffer.value = null
    tracking.value = true
    markUrlResumable()
  }
  if (i === index.value && !finished.value && !force) return
  finished.value = false
  index.value = i
  void afterChange()
}

function markDone(stepId: string) {
  if (!done.value.includes(stepId)) done.value = [...done.value, stepId]
}
function toggleDone(stepId: string) {
  done.value = done.value.includes(stepId)
    ? done.value.filter((x) => x !== stepId)
    : [...done.value, stepId]
}
function toggleChecked(ingredientId: string) {
  checked.value = checked.value.includes(ingredientId)
    ? checked.value.filter((x) => x !== ingredientId)
    : [...checked.value, ingredientId]
}

/** Next step; on the last step only the explicit "Done" button finishes. */
function advance() {
  if (finished.value || !current.value || isLast.value) return
  markDone(current.value.step.id)
  go(index.value + 1)
}
function next() {
  if (finished.value || !current.value) return
  if (isLast.value) finish()
  else advance()
}
function prev() {
  if (finished.value) {
    finished.value = false
    persist()
    void afterChange()
    return
  }
  if (index.value > 0) go(index.value - 1)
}

const cookedSaved = ref(false)
let cookedSent = false
function finish() {
  if (current.value) markDone(current.value.step.id)
  finished.value = true
  resumeOffer.value = null
  // The recipe is complete: forget where we were and clear the checklist for next time.
  session.clearSession()
  done.value = []
  checked.value = []
  if (!cookedSent) {
    cookedSent = true
    recipeApi
      .updateMe(id, { cooked: true })
      .then(() => (cookedSaved.value = true))
      .catch(() => {
        // Offline or server unreachable – cooking itself is not affected.
      })
  }
  void afterChange()
}

// Keyboard: arrows move between steps (not while typing or inside a dialog).
const ingredientsOpen = ref(false)
const settingsOpen = ref(false)
useEventListener('keydown', (e: KeyboardEvent) => {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
  if (ingredientsOpen.value || settingsOpen.value) return
  const el = e.target as HTMLElement | null
  if (el?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return
  if (e.key === 'ArrowRight') {
    e.preventDefault()
    advance()
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    prev()
  }
})

// Touch: swipe left = next, swipe right = previous.
const stepArea = ref<HTMLElement | null>(null)
useSwipe(stepArea, {
  threshold: 60,
  onSwipeEnd: (_e, direction) => {
    if (direction === 'left') advance()
    else if (direction === 'right') prev()
  },
})

// ---- timers -------------------------------------------------------------------------------
const timers = useTimers()
const currentTimerIds = computed(() => {
  const c = current.value
  if (!c || finished.value) return []
  const sources = stepTimerSpecs(c.step.settings, '').map((s) => s.sourceId)
  return timers.timers.value
    .filter((x) => x.recipeId === id && x.stepId === c.step.id && sources.includes(x.sourceId!))
    .map((x) => x.id)
})
// The sticky ingredient column must end above the footer, which grows with the tray.
const mounted = useMounted()
const trayShown = computed(
  () => mounted.value && timers.timers.value.length > currentTimerIds.value.length,
)

// ---- wake lock ----------------------------------------------------------------------------
const PREFS_KEY = 'mise-cooking-prefs'
const wakeLockWanted = ref(true)
const wake = useWakeLock()
async function applyWakeLock() {
  if (!wake.isSupported.value) return
  try {
    if (wakeLockWanted.value) await wake.request('screen')
    else await wake.release()
  } catch {
    // Refused (e.g. battery saver) – cooking mode works without it.
  }
}
onMounted(() => {
  try {
    wakeLockWanted.value = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}').wakeLock !== false
  } catch {
    // default: on
  }
  void applyWakeLock()
})
watch(wakeLockWanted, (v) => {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ wakeLock: v }))
  } catch {
    // ignore
  }
  void applyWakeLock()
})
// A refused request can succeed after the next interaction.
useEventListener(
  'pointerdown',
  () => {
    if (wakeLockWanted.value && wake.isSupported.value && !wake.isActive.value) void applyWakeLock()
  },
  { passive: true },
)

// ---- PWA update guard -------------------------------------------------------------------
if (import.meta.client) {
  registerUpdateGuard({
    blockingReason: () => (recipe.value && !finished.value ? t('cooking.updateGuard') : null),
    persist: () => {
      persist()
      session.writeProgress()
      timers.persist()
    },
  })
}
</script>

<template>
  <div v-if="recipe" class="flex min-h-dvh flex-col">
    <header
      class="sticky top-0 z-20 border-b border-default bg-default/95 pt-[env(safe-area-inset-top)] backdrop-blur-md"
    >
      <div class="mx-auto flex max-w-6xl items-center gap-1 px-2 pt-2 sm:px-4">
        <UButton
          :to="`/recipes/${id}`"
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          size="xl"
          class="min-h-12 min-w-12 justify-center"
          :aria-label="t('cooking.exit')"
        />
        <div class="min-w-0 flex-1 px-1">
          <p class="truncate font-serif text-lg leading-tight font-semibold text-highlighted">
            {{ recipe.title }}
          </p>
          <p v-if="subtitle" class="truncate text-sm text-muted" data-testid="cook-subtitle">
            {{ subtitle }}
          </p>
        </div>
        <ClientOnly>
          <UButton
            v-if="wake.isSupported.value"
            :icon="wake.isActive.value ? 'i-lucide-sun' : 'i-lucide-sun-dim'"
            color="neutral"
            variant="ghost"
            size="xl"
            class="min-h-12 min-w-12 justify-center"
            :class="wake.isActive.value ? 'text-primary' : 'text-muted'"
            :aria-pressed="wakeLockWanted"
            :aria-label="t('cooking.wakeLock.label')"
            :title="
              wake.isActive.value ? t('cooking.wakeLock.active') : t('cooking.wakeLock.inactive')
            "
            @click="wakeLockWanted = !wakeLockWanted"
          />
        </ClientOnly>
        <UButton
          icon="i-lucide-list-checks"
          color="neutral"
          variant="ghost"
          size="xl"
          class="min-h-12 min-w-12 justify-center lg:hidden"
          :aria-label="t('cooking.allIngredients')"
          @click="ingredientsOpen = true"
        />
        <UButton
          icon="i-lucide-settings-2"
          color="neutral"
          variant="ghost"
          size="xl"
          class="min-h-12 min-w-12 justify-center"
          :aria-label="t('cooking.settings')"
          @click="settingsOpen = true"
        />
      </div>
      <div v-if="total" class="mx-auto max-w-6xl px-4 pt-1 pb-3 sm:px-6">
        <div class="flex items-baseline justify-between gap-3 text-sm">
          <span class="font-semibold text-highlighted tabular-nums" data-testid="cook-progress">
            {{ t('cooking.stepOf', { n: Math.min(index + 1, total), total }) }}
          </span>
          <span v-if="current?.section.title" class="truncate text-muted">
            {{ current.section.title }}
          </span>
        </div>
        <div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <div
            class="h-full rounded-full bg-primary transition-[width] duration-300"
            :style="{ width: `${percent}%` }"
          />
        </div>
      </div>
    </header>

    <p class="sr-only" aria-live="polite" aria-atomic="true">{{ liveMessage }}</p>
    <p class="sr-only" aria-live="assertive" aria-atomic="true">
      {{ timers.announcement.value }}
    </p>

    <div
      class="mx-auto grid w-full max-w-6xl flex-1 gap-10 px-4 pt-6 pb-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:pt-10 xl:grid-cols-[minmax(0,1fr)_22rem]"
    >
      <main id="main" ref="stepArea" class="min-w-0 touch-pan-y touch-pinch-zoom">
        <div
          v-if="resumeOffer !== null"
          class="mb-8 rounded-lg border-2 border-primary bg-primary-subtle p-4 sm:p-5"
          role="region"
          aria-labelledby="cook-resume-title"
        >
          <p id="cook-resume-title" class="text-lg font-semibold text-highlighted">
            {{ t('cooking.resume.title') }}
          </p>
          <p class="mt-1 text-toned">{{ t('cooking.resume.body', { n: resumeOffer + 1 }) }}</p>
          <div class="mt-4 flex flex-wrap gap-2">
            <UButton size="xl" class="min-h-12" icon="i-lucide-play" @click="continueSession">
              {{ t('cooking.resume.continue', { n: resumeOffer + 1 }) }}
            </UButton>
            <UButton
              size="xl"
              class="min-h-12"
              color="neutral"
              variant="outline"
              @click="startOver"
            >
              {{ t('cooking.resume.startOver') }}
            </UButton>
          </div>
        </div>

        <section v-if="finished" class="flex flex-col items-center py-10 text-center sm:py-16">
          <span
            class="flex size-20 items-center justify-center rounded-full bg-primary-subtle text-primary"
            aria-hidden="true"
          >
            <UIcon name="i-lucide-chef-hat" class="size-10" />
          </span>
          <h1
            ref="finishedHeading"
            tabindex="-1"
            class="mt-6 font-serif text-3xl font-semibold text-highlighted outline-none sm:text-4xl"
          >
            {{ t('cooking.finished.title') }}
          </h1>
          <p class="mt-3 text-lg text-toned">{{ t('cooking.finished.body') }}</p>
          <p v-if="cookedSaved" class="mt-1 text-toned" role="status">
            {{ t('cooking.finished.cooked') }}
          </p>
          <div class="mt-8 flex w-full max-w-sm flex-col gap-3">
            <UButton :to="`/recipes/${id}`" size="xl" class="min-h-14 justify-center">
              {{ t('cooking.finished.backToRecipe') }}
            </UButton>
            <UButton
              size="xl"
              color="neutral"
              variant="ghost"
              class="min-h-14 justify-center"
              @click="prev"
            >
              {{ t('cooking.finished.lastStep') }}
            </UButton>
          </div>
        </section>

        <article v-else-if="current" :key="current.step.id" aria-labelledby="cook-step-heading">
          <h1
            id="cook-step-heading"
            ref="heading"
            tabindex="-1"
            class="font-serif text-[1.85rem] leading-tight font-semibold text-highlighted outline-none sm:text-4xl"
          >
            {{ current.step.title ?? t('cooking.stepN', { n: current.step.number }) }}
          </h1>

          <template v-if="current.firstOfSection">
            <AppMarkdown
              v-if="current.section.description"
              :source="current.section.description"
              class="mt-3 text-lg text-toned"
            />
            <div v-if="current.section.alerts.length" class="mt-5 space-y-3">
              <RecipeAlert
                v-for="(a, i) in current.section.alerts"
                :key="a.id ?? i"
                :kind="a.kind"
                :title="a.title"
                :body="a.body"
              />
            </div>
          </template>

          <section
            v-if="current.step.ingredients.length"
            class="mt-6 rounded-lg border border-default bg-surface px-4 py-2"
            aria-labelledby="cook-step-ingredients"
          >
            <h2
              id="cook-step-ingredients"
              class="pt-2 text-sm font-semibold tracking-wide text-muted uppercase"
            >
              {{ t('cooking.stepIngredients') }}
            </h2>
            <ul class="divide-y divide-(--ui-border-muted)">
              <li v-for="ing in current.step.ingredients" :key="ing.ingredientId">
                <label
                  class="flex min-h-12 cursor-pointer items-center gap-3 py-2 text-lg has-focus-visible:outline-2 has-focus-visible:outline-focus"
                >
                  <input
                    type="checkbox"
                    class="peer sr-only"
                    :checked="checked.includes(ing.ingredientId)"
                    @change="toggleChecked(ing.ingredientId)"
                  />
                  <span
                    aria-hidden="true"
                    class="flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-accented transition-colors peer-checked:border-primary peer-checked:bg-primary"
                  >
                    <UIcon
                      v-if="checked.includes(ing.ingredientId)"
                      name="i-lucide-check"
                      class="size-4 text-on-primary"
                    />
                  </span>
                  <span
                    class="min-w-0 flex-1 leading-snug"
                    :class="
                      checked.includes(ing.ingredientId)
                        ? 'text-muted line-through decoration-1'
                        : ''
                    "
                  >
                    <RecipeAmount :amount="ing.amount" /> {{ ing.name }}
                    <span v-if="ing.note" class="text-base text-muted">({{ ing.note }})</span>
                  </span>
                </label>
              </li>
            </ul>
          </section>

          <AppMarkdown
            :source="current.step.body"
            class="mt-6 text-[1.4rem] leading-relaxed text-default sm:text-[1.6rem]"
          />

          <MediaImageGallery
            v-if="current.step.images.some((i) => i.mediaId)"
            variant="inline"
            class="mt-6"
            :images="
              current.step.images.flatMap((i) =>
                i.mediaId ? [{ mediaId: i.mediaId, alt: i.alt, caption: i.caption }] : [],
              )
            "
            :title="current.step.title || recipe.title"
          />

          <CookingStepSettings :settings="current.step.settings" class="mt-6" />

          <CookingStepTimers
            :step="current.step"
            :recipe-id="id"
            :recipe-title="recipe.title"
            class="mt-6"
          />

          <div v-if="current.step.alerts?.length" class="mt-6 space-y-3">
            <RecipeAlert
              v-for="(a, i) in current.step.alerts"
              :key="a.id ?? i"
              :kind="a.kind"
              :title="a.title"
              :body="a.body"
            />
          </div>

          <UButton
            size="xl"
            class="mt-8 min-h-12"
            :color="done.includes(current.step.id) ? 'primary' : 'neutral'"
            :variant="done.includes(current.step.id) ? 'soft' : 'outline'"
            :icon="done.includes(current.step.id) ? 'i-lucide-circle-check' : 'i-lucide-circle'"
            :aria-pressed="done.includes(current.step.id)"
            @click="toggleDone(current.step.id)"
          >
            {{ done.includes(current.step.id) ? t('cooking.isDone') : t('cooking.markDone') }}
          </UButton>
        </article>

        <div v-else class="py-10 text-center">
          <p class="text-lg text-toned">{{ t('cooking.noSteps') }}</p>
          <UButton :to="`/recipes/${id}`" size="xl" class="mt-6">{{ t('cooking.exit') }}</UButton>
        </div>
      </main>

      <aside
        class="hidden lg:sticky lg:top-40 lg:block lg:self-start lg:overflow-y-auto"
        :class="trayShown ? 'lg:max-h-[calc(100dvh-21rem)]' : 'lg:max-h-[calc(100dvh-17rem)]'"
        aria-labelledby="cook-all-ingredients"
      >
        <h2 id="cook-all-ingredients" class="font-serif text-xl font-semibold text-highlighted">
          {{ t('cooking.allIngredients') }}
        </h2>
        <p v-if="allIngredientIds.length" class="mb-3 text-sm text-muted">
          {{
            t('cooking.ingredientsProgress', {
              checked: checkedCount,
              total: allIngredientIds.length,
            })
          }}
        </p>
        <RecipeIngredients v-if="groups.length" v-model:checked="checked" :groups="groups" />
        <p v-else class="text-toned">{{ t('recipe.noIngredients') }}</p>
      </aside>
    </div>

    <footer
      class="sticky bottom-0 z-20 border-t border-default bg-default/95 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md"
    >
      <div class="mx-auto max-w-6xl space-y-3 px-4 pt-3 sm:px-6">
        <ClientOnly>
          <CookingTray :hidden-ids="currentTimerIds" :recipe-id="id" />
        </ClientOnly>
        <nav
          v-if="total && !finished"
          class="flex gap-3"
          data-cook-nav
          :aria-label="t('cooking.stepOf', { n: Math.min(index + 1, total), total })"
        >
          <UButton
            size="xl"
            color="neutral"
            variant="outline"
            icon="i-lucide-chevron-left"
            class="min-h-14 justify-center px-5 sm:min-w-40"
            :disabled="index === 0"
            @click="prev"
          >
            {{ t('cooking.previous') }}
          </UButton>
          <UButton
            size="xl"
            class="min-h-14 flex-1 justify-center text-lg"
            :trailing-icon="isLast ? 'i-lucide-check' : 'i-lucide-chevron-right'"
            @click="next"
          >
            {{ isLast ? t('cooking.finish') : t('cooking.next') }}
          </UButton>
        </nav>
      </div>
    </footer>

    <AppSheet v-model:open="ingredientsOpen" :title="t('cooking.allIngredients')">
      <p v-if="allIngredientIds.length" class="mb-3 text-sm text-muted">
        {{
          t('cooking.ingredientsProgress', {
            checked: checkedCount,
            total: allIngredientIds.length,
          })
        }}
      </p>
      <RecipeIngredients v-if="groups.length" v-model:checked="checked" :groups="groups" />
      <p v-else class="text-toned">{{ t('recipe.noIngredients') }}</p>
    </AppSheet>

    <ClientOnly>
      <CookingSettingsSheet
        v-model:open="settingsOpen"
        v-model:wake-lock="wakeLockWanted"
        :wake-lock-supported="wake.isSupported.value"
        :wake-lock-active="wake.isActive.value"
      />
    </ClientOnly>
  </div>

  <div v-else class="mx-auto max-w-md px-4 py-16 text-center">
    <p class="text-lg text-toned">{{ t('cooking.loadError') }}</p>
    <UButton :to="`/recipes/${id}`" size="xl" class="mt-6">{{ t('cooking.exit') }}</UButton>
  </div>
</template>
