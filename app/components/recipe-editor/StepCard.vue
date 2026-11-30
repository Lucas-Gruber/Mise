<script setup lang="ts">
import { EQUIPMENT, OVEN_MODE_LABELS } from '#shared/constants'

/** One preparation step: text, used ingredients, collapsible settings and alerts. */
const step = defineModel<DraftStep>({ required: true })
const props = defineProps<{ number: number; canMoveUp: boolean; canMoveDown: boolean }>()
const emit = defineEmits<{ up: []; down: []; remove: [] }>()

const { t } = useI18n()
const editor = useRecipeEditorContext()
const locale = editor.locale
const settingsOpen = ref(false)
const settingsId = computed(() => `editor-${step.value.id}-settings`)

watch(
  () => editor.errorFor(step.value.id, 'settings'),
  (message) => {
    if (message) settingsOpen.value = true
  },
)

const summary = computed(() => {
  const s = step.value.settings
  const chips: string[] = []
  if (s.duration.min !== null) {
    chips.push(editorFormatDuration(s.duration.min, s.duration.max, 'seconds', locale.value))
  }
  const temp = s.temperature
  const tempText = editorFormatNumberRange(
    temp.value ?? temp.min,
    temp.value !== null ? null : temp.max,
    locale.value,
  )
  if (tempText) chips.push(`${tempText} °${temp.unit}`)
  if (s.oven.mode) chips.push(OVEN_MODE_LABELS[s.oven.mode][locale.value])
  if (s.appliance.equipmentKey) {
    const speed = editorFormatNumberRange(s.appliance.speed, s.appliance.speedMax, locale.value)
    chips.push(
      EQUIPMENT[s.appliance.equipmentKey].labels[locale.value] +
        (speed ? ` · ${t('editor.settings.speedShort', { speed })}` : ''),
    )
  }
  if (s.timers.length)
    chips.push(t('editor.settings.timerCount', { n: s.timers.length }, s.timers.length))
  const images = Array.isArray(step.value.extra.images) ? step.value.extra.images.length : 0
  if (images) chips.push(t('media.imageCount', { n: images }, images))
  return chips
})

const variantItems = computed<EditorSelectItem<string>[]>(() => [
  { value: null, label: t('editor.variants.all') },
  ...editor.draft.value.variants.map((v) => ({
    value: v.id,
    label: variantLabel(v, locale.value),
  })),
])
const bodyError = computed(() => editor.errorFor(step.value.id, 'body'))
const hasOverrides = computed(
  () => Array.isArray(step.value.extra.overrides) && step.value.extra.overrides.length > 0,
)
</script>

<template>
  <li
    :id="`editor-${step.id}`"
    class="scroll-mt-24 rounded-xl bg-surface p-3 shadow-soft ring-1 ring-default sm:p-4"
  >
    <div class="flex items-start gap-2">
      <span
        class="mt-2 flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-subtle text-sm font-semibold text-primary tabular-nums"
        aria-hidden="true"
      >
        {{ props.number }}
      </span>
      <h3 class="sr-only">{{ t('editor.steps.step', { n: props.number }) }}</h3>
      <UInput
        v-model="step.title"
        :placeholder="t('editor.steps.titlePlaceholder')"
        :aria-label="t('editor.steps.title', { n: props.number })"
        variant="none"
        size="xl"
        class="min-w-0 flex-1"
        :ui="{ base: 'px-1 min-h-11 font-medium' }"
      />
      <RecipeEditorRowMenu
        :label="t('editor.steps.menu', { n: props.number })"
        :can-move-up="canMoveUp"
        :can-move-down="canMoveDown"
        @up="emit('up')"
        @down="emit('down')"
        @remove="emit('remove')"
      />
    </div>

    <div class="mt-2 space-y-3">
      <UFormField :error="bodyError">
        <UTextarea
          :id="`editor-${step.id}-body`"
          v-model="step.body"
          :placeholder="t('editor.steps.bodyPlaceholder')"
          :aria-label="t('editor.steps.body', { n: props.number })"
          :rows="3"
          autoresize
          size="xl"
          class="w-full"
        />
      </UFormField>

      <RecipeEditorStepIngredients v-model="step" />

      <UFormField
        v-if="editor.draft.value.variants.length"
        :label="t('editor.variants.assignStep')"
        :error="editor.errorFor(step.id, 'variantId')"
      >
        <RecipeEditorSelect v-model="step.variantId" :items="variantItems" />
      </UFormField>
      <p v-if="hasOverrides" class="flex items-center gap-1.5 text-sm text-muted">
        <UIcon name="i-lucide-git-branch" class="size-4" />
        {{ t('editor.steps.hasOverrides') }}
      </p>

      <RecipeEditorAlerts v-model="step.alerts" compact />

      <div class="border-t border-default pt-2">
        <button
          type="button"
          class="flex min-h-11 w-full items-center gap-2 rounded-md px-1 text-left text-sm font-medium text-toned hover:text-highlighted"
          :aria-expanded="settingsOpen"
          :aria-controls="settingsId"
          @click="settingsOpen = !settingsOpen"
        >
          <UIcon name="i-lucide-settings-2" class="size-4 shrink-0" />
          <span>{{ t('editor.steps.settings') }}</span>
          <span v-if="summary.length && !settingsOpen" class="flex min-w-0 flex-wrap gap-1">
            <span
              v-for="chip in summary"
              :key="chip"
              class="rounded-md bg-muted px-1.5 py-0.5 text-xs text-toned"
            >
              {{ chip }}
            </span>
          </span>
          <UIcon
            name="i-lucide-chevron-down"
            class="ml-auto size-4 shrink-0 transition-transform"
            :class="settingsOpen ? 'rotate-180' : ''"
          />
        </button>
        <div v-if="settingsOpen" :id="settingsId" class="pt-3 pb-1">
          <RecipeEditorStepSettings v-model="step.settings" :step-id="step.id" />
          <RecipeEditorStepImages v-model="step" :number="props.number" class="mt-4" />
        </div>
      </div>
    </div>
  </li>
</template>
