<script setup lang="ts">
import type { RecipeUserData } from '~/composables/useRecipes'
import {
  DIFFICULTY_LABELS,
  EQUIPMENT,
  SOURCE_TYPE_LABELS,
  VARIANT_KIND_LABELS,
} from '#shared/constants'
import { formatDuration, formatTimeSpan } from '#shared/recipe'
import {
  defaultVariantId,
  recipeAlerts,
  scaleFactorFor,
  viewIngredientGroups,
  viewSections,
} from '~/utils/recipe-view'

const route = useRoute()
const { t, locale } = useI18n()
const toast = useToast()
const { user } = useAuth()
const id = computed(() => String(route.params.id))
const loc = computed(() => locale.value as 'de' | 'en')

const { data: recipe, error, refresh } = await useRecipe(id)
if (error.value?.statusCode === 404) {
  throw createError({ statusCode: 404, statusMessage: t('recipe.notFound'), fatal: true })
}
useHead({ title: () => recipe.value?.title ?? t('nav.recipes') })

// ---- private data (favorite, rating, note) -------------------------------
const me = ref<RecipeUserData | null>(null)
const cookbookIds = ref<{ id: string; title: string }[]>([])
async function loadExtras() {
  const [userData, books] = await Promise.all([
    recipeApi.me(id.value),
    recipeApi.cookbooks(id.value),
  ])
  me.value = userData
  cookbookIds.value = books.items
}
onMounted(async () => {
  await loadExtras().catch(() => {})
  recipeApi.updateMe(id.value, { opened: true }).catch(() => {})
})

async function setMe(patch: Partial<RecipeUserData>) {
  try {
    me.value = await recipeApi.updateMe(id.value, patch)
  } catch (e) {
    toast.add({ title: apiErrorMessage(e, t('auth.errors.generic')), color: 'error' })
  }
}
const noteDraft = ref('')
const editingNote = ref(false)
function startNote() {
  noteDraft.value = me.value?.personalNote ?? ''
  editingNote.value = true
}
async function saveNote() {
  await setMe({ personalNote: noteDraft.value.trim() || null })
  editingNote.value = false
}

// ---- servings & variant ---------------------------------------------------
const servings = ref<number>(recipe.value?.yield?.amount ?? 1)
const variantId = ref<string | null>(recipe.value ? defaultVariantId(recipe.value) : null)
watch(recipe, (r) => {
  if (!r) return
  if (!r.variants.some((v) => v.id === variantId.value)) variantId.value = defaultVariantId(r)
})
const factor = computed(() => (recipe.value ? scaleFactorFor(recipe.value, servings.value) : 1))
const groups = computed(() =>
  recipe.value ? viewIngredientGroups(recipe.value, factor.value, variantId.value, loc.value) : [],
)
const sections = computed(() =>
  recipe.value ? viewSections(recipe.value, factor.value, variantId.value, loc.value) : [],
)
const topAlerts = computed(() => (recipe.value ? recipeAlerts(recipe.value, variantId.value) : []))
const yieldLabel = computed(() => {
  const y = recipe.value?.yield
  if (!y) return ''
  if (y.label) return y.label
  return t(`recipe.yieldUnits.${y.unit}`, servings.value)
})

// ---- cooking progress (device-local) --------------------------------------
const progressKey = computed(() => `mise-progress:${user.value?.id}:${id.value}`)
const checked = ref<string[]>([])
const done = ref<string[]>([])
onMounted(() => {
  try {
    const saved = JSON.parse(localStorage.getItem(progressKey.value) ?? '{}')
    checked.value = Array.isArray(saved.checked) ? saved.checked : []
    done.value = Array.isArray(saved.done) ? saved.done : []
  } catch {
    // Storage unavailable – progress just isn't remembered.
  }
})
watch([checked, done], () => {
  try {
    localStorage.setItem(
      progressKey.value,
      JSON.stringify({ checked: checked.value, done: done.value }),
    )
  } catch {
    // ignore
  }
})
function resetProgress() {
  checked.value = []
  done.value = []
}

// ---- meta ------------------------------------------------------------------
const timeItems = computed(() => {
  const times = recipe.value?.times
  if (!times) return []
  return (['prep', 'cook', 'bake', 'rest', 'chill'] as const)
    .filter((k) => times[k])
    .map((k) => ({
      key: k,
      label: t(`recipe.times.${k}`),
      value: formatTimeSpan(times[k]!, loc.value),
    }))
})
const total = computed(() =>
  recipe.value?.totalTimeMinutes ? formatDuration(recipe.value.totalTimeMinutes, loc.value) : null,
)

// ---- categories & nutrition -----------------------------------------------
const { byId: categoriesById, categoryLabel } = useCategories()
const recipeCategories = computed(() =>
  (recipe.value?.categories ?? []).map((c) => ({
    id: c.id,
    label: categoryLabel(c),
    icon: categoryIcon(categoriesById.value.get(c.id)),
  })),
)

const NUTRIENTS = [
  'energyKcal',
  'energyKj',
  'protein',
  'carbohydrates',
  'sugar',
  'fat',
  'saturatedFat',
  'fiber',
  'salt',
] as const
/** Indented sub-values ("davon Zucker"). */
const SUB_NUTRIENTS = new Set<string>(['sugar', 'saturatedFat'])
const isEstimated = (path: string) => recipe.value?.provenance?.[path]?.status === 'estimated'
const nutritionEstimated = computed(() => isEstimated('nutrition'))
const nutritionRows = computed(() => {
  const n = recipe.value?.nutrition
  if (!n) return []
  const format = new Intl.NumberFormat(loc.value, { maximumFractionDigits: 1 })
  return NUTRIENTS.filter((key) => n[key] !== undefined && n[key] !== null).map((key) => ({
    key,
    label: t(`recipe.nutrients.${key}`),
    value: `${format.format(n[key]!)} ${t(`recipe.nutrientUnits.${key}`)}`,
    sub: SUB_NUTRIENTS.has(key),
    estimated: !nutritionEstimated.value && isEstimated(`nutrition.${key}`),
  }))
})

// ---- actions ---------------------------------------------------------------
const addOpen = ref(false)
const confirmDelete = ref(false)
const busy = ref(false)

async function markReviewed() {
  busy.value = true
  try {
    await recipeApi.patch(
      id.value,
      {},
      { markReviewed: true, expectedRevision: recipe.value!.revision },
    )
    await refresh()
    toast.add({ title: t('recipe.reviewed'), color: 'success', icon: 'i-lucide-check' })
  } catch (e) {
    toast.add({ title: apiErrorMessage(e, t('auth.errors.generic')), color: 'error' })
  } finally {
    busy.value = false
  }
}

async function addToShopping() {
  try {
    const { items } = await shoppingApi.lists()
    const result = await shoppingApi.addRecipe(items[0]!.id, {
      recipeId: id.value,
      servings: recipe.value?.yield ? servings.value : undefined,
      variantId: variantId.value,
    })
    const n = result.added + result.merged
    toast.add({
      title: t('shoppingList.addedRecipe', { n }, n),
      color: 'success',
      icon: 'i-lucide-shopping-basket',
      actions: [{ label: t('nav.shopping'), to: '/shopping' }],
    })
  } catch (e) {
    toast.add({ title: apiErrorMessage(e, t('auth.errors.generic')), color: 'error' })
  }
}

async function duplicate() {
  try {
    const copy = await recipeApi.duplicate(id.value)
    toast.add({ title: t('recipe.duplicated'), color: 'success', icon: 'i-lucide-copy' })
    await navigateTo(`/recipes/${copy.id}`)
  } catch (e) {
    toast.add({ title: apiErrorMessage(e, t('auth.errors.generic')), color: 'error' })
  }
}

async function remove() {
  busy.value = true
  try {
    await recipeApi.remove(id.value)
    toast.add({ title: t('recipe.deleted'), color: 'success', icon: 'i-lucide-check' })
    await navigateTo('/recipes')
  } catch (e) {
    toast.add({ title: apiErrorMessage(e, t('auth.errors.generic')), color: 'error' })
  } finally {
    busy.value = false
    confirmDelete.value = false
  }
}

const menuItems = computed(() => {
  const r = recipe.value
  if (!r) return []
  return [
    [
      ...(r.permissions.edit
        ? [{ label: t('common.edit'), icon: 'i-lucide-pencil', to: `/recipes/${r.id}/edit` }]
        : []),
      {
        label: t('recipe.addToCookbook'),
        icon: 'i-lucide-library-big',
        onSelect: () => (addOpen.value = true),
      },
      {
        label: t('shoppingList.addRecipe'),
        icon: 'i-lucide-shopping-basket',
        onSelect: addToShopping,
      },
      { label: t('recipe.duplicate'), icon: 'i-lucide-copy', onSelect: duplicate },
      ...(done.value.length || checked.value.length
        ? [
            {
              label: t('recipe.resetProgress'),
              icon: 'i-lucide-rotate-ccw',
              onSelect: resetProgress,
            },
          ]
        : []),
    ],
    ...(r.permissions.delete
      ? [
          [
            {
              label: t('common.delete'),
              icon: 'i-lucide-trash-2',
              color: 'error' as const,
              onSelect: () => (confirmDelete.value = true),
            },
          ],
        ]
      : []),
  ]
})
const cover = computed(() => recipe.value?.images.find((i) => i.role === 'cover') ?? null)
const gallery = computed(() =>
  (recipe.value?.images ?? [])
    .filter((i) => i.role !== 'cover')
    .flatMap((i) => (i.mediaId ? [{ mediaId: i.mediaId, alt: i.alt, caption: i.caption }] : [])),
)
</script>

<template>
  <article v-if="recipe" class="pb-8">
    <div class="mb-3 flex items-center justify-between">
      <UButton
        to="/recipes"
        variant="ghost"
        color="neutral"
        icon="i-lucide-chevron-left"
        class="-ml-2"
      >
        {{ t('nav.recipes') }}
      </UButton>
      <div class="flex items-center gap-1">
        <UButton
          variant="ghost"
          color="neutral"
          :icon="me?.favorite ? 'i-lucide-heart' : 'i-lucide-heart'"
          :class="me?.favorite ? 'text-secondary' : ''"
          :aria-pressed="me?.favorite ?? false"
          :aria-label="me?.favorite ? t('recipe.unfavorite') : t('recipe.favorite')"
          :disabled="!me"
          @click="setMe({ favorite: !me?.favorite })"
        />
        <UDropdownMenu :items="menuItems" :content="{ align: 'end' }">
          <UButton
            variant="ghost"
            color="neutral"
            icon="i-lucide-ellipsis"
            :aria-label="t('common.more')"
          />
        </UDropdownMenu>
      </div>
    </div>

    <figure v-if="cover?.mediaId" class="mise-hero -mx-4 mb-6 sm:mx-0 sm:mb-8">
      <MediaResponsiveImage
        :media-id="cover.mediaId"
        :alt="cover.alt ?? ''"
        :aspect="null"
        eager
        sizes="(min-width: 1024px) 60rem, (min-width: 640px) calc(100vw - 3rem), 100vw"
        class="aspect-[4/3] sm:aspect-[16/9] sm:rounded-2xl sm:shadow-raised sm:ring-1 sm:ring-default"
        data-testid="recipe-hero"
      />
      <figcaption v-if="cover.caption" class="mt-2 px-4 text-sm text-muted sm:px-0">
        {{ cover.caption }}
      </figcaption>
    </figure>

    <header class="mb-6 max-w-3xl">
      <div v-if="recipe.status === 'draft'" class="mb-2">
        <UBadge color="neutral" variant="subtle">{{ t('recipe.draft') }}</UBadge>
      </div>
      <h1
        class="font-serif text-[2rem] leading-tight font-semibold tracking-tight text-highlighted sm:text-[2.5rem]"
      >
        {{ recipe.title }}
      </h1>
      <AppMarkdown
        v-if="recipe.description"
        :source="recipe.description"
        class="mt-3 text-lg leading-relaxed text-toned"
      />

      <dl
        v-if="total || timeItems.length || recipe.difficulty"
        class="mt-5 flex flex-wrap gap-x-6 gap-y-3 text-sm"
      >
        <div v-if="total">
          <dt class="text-muted">{{ t('recipe.times.total') }}</dt>
          <dd class="font-semibold text-highlighted">{{ total }}</dd>
        </div>
        <div v-for="item in timeItems" :key="item.key">
          <dt class="text-muted">{{ item.label }}</dt>
          <dd class="font-medium text-highlighted">{{ item.value }}</dd>
        </div>
        <div v-if="recipe.difficulty">
          <dt class="text-muted">{{ t('recipe.difficulty') }}</dt>
          <dd class="font-medium text-highlighted">
            {{ DIFFICULTY_LABELS[recipe.difficulty][loc] }}
          </dd>
        </div>
      </dl>

      <ul
        v-if="recipeCategories.length"
        class="mt-5 flex flex-wrap gap-2"
        :aria-label="t('recipe.categories')"
        data-testid="recipe-categories"
      >
        <li v-for="c in recipeCategories" :key="c.id">
          <NuxtLink
            :to="{ path: '/recipes', query: { category: c.id } }"
            class="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-primary-subtle px-3 text-sm font-medium text-highlighted hover:bg-hover"
          >
            <UIcon :name="c.icon" class="size-4 shrink-0 text-primary" />{{ c.label }}
          </NuxtLink>
        </li>
      </ul>
    </header>

    <div
      v-if="recipe.needsReview"
      class="mb-6 flex flex-col gap-3 rounded-lg border border-default bg-muted p-4 sm:flex-row sm:items-center"
      role="status"
    >
      <UIcon name="i-lucide-sparkles" class="size-5 shrink-0 text-secondary-text" />
      <p class="flex-1 text-sm text-toned">{{ t('recipe.needsReview') }}</p>
      <UButton
        v-if="recipe.permissions.edit"
        size="sm"
        variant="outline"
        :loading="busy"
        @click="markReviewed"
      >
        {{ t('recipe.markReviewed') }}
      </UButton>
    </div>

    <div v-if="topAlerts.length" class="mb-6 max-w-3xl space-y-3">
      <RecipeAlert
        v-for="(a, i) in topAlerts"
        :key="a.id ?? i"
        :kind="a.kind"
        :title="a.title"
        :body="a.body"
      />
    </div>

    <div
      v-if="recipe.yield || recipe.variants.length > 1"
      class="mb-8 flex flex-wrap items-center gap-3"
    >
      <RecipeServingsStepper
        v-if="recipe.yield"
        v-model="servings"
        :base="recipe.yield.amount"
        :label="yieldLabel"
      />
      <div
        v-if="recipe.variants.length > 1"
        class="flex flex-wrap gap-1 rounded-full bg-muted p-1"
        role="radiogroup"
        :aria-label="t('recipe.variant')"
      >
        <button
          v-for="v in recipe.variants"
          :key="v.id"
          type="button"
          role="radio"
          :aria-checked="variantId === v.id"
          class="min-h-9 rounded-full px-3.5 text-sm font-medium transition-colors"
          :class="
            variantId === v.id
              ? 'bg-surface text-highlighted shadow-soft'
              : 'text-toned hover:text-highlighted'
          "
          @click="variantId = v.id"
        >
          {{ v.label ?? VARIANT_KIND_LABELS[v.kind][loc] }}
        </button>
      </div>
      <p v-if="recipe.yield?.scalable === false" class="w-full text-sm text-muted">
        {{ t('recipe.notScalable') }}
      </p>
      <p v-else-if="recipe.scalingNote && factor !== 1" class="w-full text-sm text-muted">
        {{ recipe.scalingNote }}
      </p>
    </div>

    <CookingStartButton
      class="mb-8"
      :recipe-id="recipe.id"
      :servings="recipe.yield ? servings : null"
      :variant-id="variantId"
      :step-ids="sections.flatMap((s) => s.steps.map((step) => step.id))"
    />

    <div class="grid gap-10 lg:grid-cols-[minmax(16rem,22rem)_1fr] lg:gap-14">
      <section aria-labelledby="ingredients-heading" class="lg:sticky lg:top-8 lg:self-start">
        <h2
          id="ingredients-heading"
          class="mb-4 font-serif text-2xl font-semibold text-highlighted"
        >
          {{ t('recipe.ingredients') }}
        </h2>
        <RecipeIngredients v-if="groups.length" v-model:checked="checked" :groups="groups" />
        <p v-else class="text-toned">{{ t('recipe.noIngredients') }}</p>

        <div v-if="recipe.tools.length" class="mt-8">
          <h3 class="mb-2 text-sm font-semibold tracking-wide text-muted uppercase">
            {{ t('recipe.tools') }}
          </h3>
          <ul class="space-y-1.5 text-toned" data-testid="recipe-tools">
            <li v-for="(tool, i) in recipe.tools" :key="i" class="flex gap-2">
              <UIcon name="i-lucide-utensils" class="mt-1 size-4 shrink-0 text-muted" />
              <span>
                {{ tool.name
                }}<span
                  v-if="tool.equipmentKey && EQUIPMENT[tool.equipmentKey].labels[loc] !== tool.name"
                  class="text-muted"
                >
                  ({{ EQUIPMENT[tool.equipmentKey].labels[loc] }})</span
                ><span v-if="tool.note" class="text-muted"> – {{ tool.note }}</span>
              </span>
            </li>
          </ul>
        </div>
      </section>

      <section aria-labelledby="steps-heading" class="min-w-0">
        <h2 id="steps-heading" class="mb-4 font-serif text-2xl font-semibold text-highlighted">
          {{ t('recipe.preparation') }}
        </h2>
        <RecipeSteps
          v-if="sections.some((s) => s.steps.length)"
          v-model:done="done"
          :sections="sections"
        />
        <p v-else class="text-toned">{{ t('recipe.noSteps') }}</p>
      </section>
    </div>

    <section v-if="gallery.length" aria-labelledby="gallery-heading" class="mt-12">
      <h2 id="gallery-heading" class="mb-4 font-serif text-2xl font-semibold text-highlighted">
        {{ t('media.galleryHeading') }}
      </h2>
      <MediaImageGallery :images="gallery" :title="recipe.title" />
    </section>

    <div class="mt-12 grid gap-8 border-t border-default pt-8 md:grid-cols-2">
      <section aria-labelledby="note-heading">
        <h2 id="note-heading" class="mb-2 font-semibold text-highlighted">
          {{ t('recipe.personalNote') }}
        </h2>
        <p class="mb-3 text-sm text-muted">{{ t('recipe.personalNoteHint') }}</p>
        <template v-if="editingNote">
          <UTextarea
            v-model="noteDraft"
            :rows="4"
            autoresize
            class="w-full"
            :aria-label="t('recipe.personalNote')"
          />
          <div class="mt-2 flex gap-2">
            <UButton size="sm" @click="saveNote">{{ t('common.save') }}</UButton>
            <UButton size="sm" variant="ghost" color="neutral" @click="editingNote = false">{{
              t('common.cancel')
            }}</UButton>
          </div>
        </template>
        <template v-else>
          <AppMarkdown v-if="me?.personalNote" :source="me.personalNote" class="text-default" />
          <UButton
            size="sm"
            variant="outline"
            class="mt-2"
            icon="i-lucide-pencil"
            :disabled="!me"
            @click="startNote"
          >
            {{ me?.personalNote ? t('common.edit') : t('recipe.addNote') }}
          </UButton>
        </template>

        <div class="mt-6">
          <p id="rating-label" class="mb-1 text-sm font-medium text-highlighted">
            {{ t('recipe.rating') }}
          </p>
          <div class="flex gap-1" role="radiogroup" aria-labelledby="rating-label">
            <button
              v-for="n in 5"
              :key="n"
              type="button"
              role="radio"
              :aria-checked="me?.rating === n"
              :aria-label="t('recipe.stars', { n }, n)"
              class="flex size-10 items-center justify-center rounded-md hover:bg-hover"
              :disabled="!me"
              @click="setMe({ rating: me?.rating === n ? null : n })"
            >
              <UIcon
                name="i-lucide-star"
                class="size-6"
                :class="(me?.rating ?? 0) >= n ? 'text-secondary' : 'text-dimmed'"
              />
            </button>
          </div>
        </div>
      </section>

      <section class="space-y-6 text-sm">
        <div v-if="recipe.storage">
          <h2 class="mb-1 font-semibold text-highlighted">{{ t('recipe.storage') }}</h2>
          <AppMarkdown
            v-if="recipe.storage.instructions"
            :source="recipe.storage.instructions"
            class="text-toned"
          />
          <p v-if="recipe.storage.shelfLifeText" class="text-toned">
            {{ t('recipe.shelfLife') }}: {{ recipe.storage.shelfLifeText }}
          </p>
        </div>
        <div v-if="recipe.nutrition && nutritionRows.length" data-testid="recipe-nutrition">
          <h2 id="nutrition-heading" class="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span class="font-semibold text-highlighted">{{ t('recipe.nutrition') }}</span>
            <span class="text-muted">{{
              t(`recipe.nutritionBasis.${recipe.nutrition.basis}`)
            }}</span>
            <UBadge
              v-if="nutritionEstimated"
              color="neutral"
              variant="subtle"
              icon="i-lucide-sparkles"
              :title="recipe.provenance?.nutrition?.note ?? t('recipe.nutritionEstimated')"
            >
              {{ t('recipe.estimated') }}
            </UBadge>
          </h2>
          <p v-if="nutritionEstimated" class="sr-only">{{ t('recipe.nutritionEstimated') }}</p>
          <table class="w-full max-w-sm text-toned" aria-labelledby="nutrition-heading">
            <thead class="sr-only">
              <tr>
                <th scope="col">{{ t('recipe.nutritionNutrient') }}</th>
                <th scope="col">{{ t('recipe.nutritionAmount') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-(--ui-border-muted)">
              <tr v-for="row in nutritionRows" :key="row.key">
                <th
                  scope="row"
                  class="py-1.5 pr-3 text-left font-normal"
                  :class="row.sub ? 'pl-4 text-muted' : ''"
                >
                  {{ row.label }}
                </th>
                <td class="py-1.5 text-right font-medium text-highlighted tabular-nums">
                  {{ row.value
                  }}<span v-if="row.estimated" class="ml-1 font-normal text-muted"
                    >({{ t('recipe.estimated') }})</span
                  >
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="recipe.source || recipe.authorName || recipe.origin">
          <h2 class="mb-1 font-semibold text-highlighted">{{ t('recipe.source') }}</h2>
          <p class="text-toned">
            <template v-if="recipe.source?.type"
              >{{ SOURCE_TYPE_LABELS[recipe.source.type][loc] }} ·
            </template>
            <a
              v-if="recipe.source?.url"
              :href="recipe.source.url"
              target="_blank"
              rel="noopener noreferrer nofollow"
              class="text-primary underline underline-offset-2"
              >{{ recipe.source.name ?? recipe.source.url }}</a
            >
            <template v-else-if="recipe.source?.name">{{ recipe.source.name }}</template>
            <template v-if="recipe.authorName"> · {{ recipe.authorName }}</template>
            <template v-if="recipe.origin"> · {{ recipe.origin }}</template>
          </p>
        </div>
        <div v-if="cookbookIds.length">
          <h2 class="mb-1 font-semibold text-highlighted">{{ t('recipe.inCookbooks') }}</h2>
          <ul class="flex flex-wrap gap-2">
            <li v-for="c in cookbookIds" :key="c.id">
              <NuxtLink
                :to="`/cookbooks/${c.id}`"
                class="inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1.5 text-toned hover:text-highlighted"
              >
                <UIcon name="i-lucide-library-big" class="size-4" />{{ c.title }}
              </NuxtLink>
            </li>
          </ul>
        </div>
        <div v-if="recipe.tags.length">
          <h2 class="mb-1 font-semibold text-highlighted">{{ t('recipe.tags') }}</h2>
          <ul class="flex flex-wrap gap-1.5">
            <li
              v-for="tag in recipe.tags"
              :key="tag"
              class="rounded-full border border-default px-2.5 py-0.5 text-toned"
            >
              #{{ tag }}
            </li>
          </ul>
        </div>
      </section>
    </div>

    <RecipeAddToCookbookSheet
      v-model:open="addOpen"
      :recipe-id="recipe.id"
      :in-cookbooks="cookbookIds.map((c) => c.id)"
      @changed="loadExtras"
    />
    <AppSheet v-model:open="confirmDelete" :title="t('recipe.deleteTitle')">
      <p class="text-toned">{{ t('recipe.deleteDescription', { title: recipe.title }) }}</p>
      <template #footer>
        <div class="flex w-full gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            size="lg"
            class="flex-1 justify-center"
            @click="confirmDelete = false"
            >{{ t('common.cancel') }}</UButton
          >
          <UButton
            color="error"
            size="lg"
            class="flex-1 justify-center"
            :loading="busy"
            @click="remove"
            >{{ t('common.delete') }}</UButton
          >
        </div>
      </template>
    </AppSheet>
  </article>
</template>
