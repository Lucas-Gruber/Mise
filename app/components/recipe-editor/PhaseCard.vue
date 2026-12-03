<script setup lang="ts">
import { PHASE_KINDS, PHASE_KIND_LABELS, type PhaseKind } from '#shared/constants'

/** A preparation phase ("Teig", "Backen") holding its own steps. */
const phase = defineModel<DraftPhase>({ required: true })
const props = defineProps<{
  index: number
  count: number
  numbers: Map<string, number>
  firstStepId: string | null
  lastStepId: string | null
}>()
const emit = defineEmits<{ up: []; down: []; remove: [] }>()

const { t } = useI18n()
const editor = useRecipeEditorContext()
const showDescription = ref(Boolean(phase.value.description))

const kindItems = computed<EditorSelectItem<PhaseKind>[]>(() => [
  { value: null, label: t('editor.phases.noKind') },
  ...editorLabelOptions(PHASE_KINDS, PHASE_KIND_LABELS, editor.locale.value),
])
/** Picking a kind fills an empty title with its label. */
const kind = computed({
  get: () => phase.value.kind,
  set: (v: PhaseKind | null) => {
    phase.value.kind = v
    if (v && !phase.value.title.trim() && v !== 'custom') {
      phase.value.title = PHASE_KIND_LABELS[v][editor.locale.value]
    }
  },
})

async function addStep() {
  const step = newDraftStep()
  phase.value.steps.push(step)
  await nextTick()
  document.getElementById(`editor-${step.id}-body`)?.focus()
}
const titleError = computed(() => editor.errorFor(phase.value.id, 'title'))
</script>

<template>
  <li :id="`editor-${phase.id}`" class="scroll-mt-24">
    <div class="rounded-xl bg-muted/70 p-3 ring-1 ring-default sm:p-4">
      <div class="flex items-start gap-2">
        <div class="min-w-0 flex-1 space-y-2">
          <p class="px-1 text-xs font-semibold tracking-wide text-muted uppercase">
            {{ t('editor.phases.phase', { n: props.index + 1 }) }}
          </p>
          <h3 class="sr-only">
            {{ phase.title || t('editor.phases.phase', { n: props.index + 1 }) }}
          </h3>
          <div class="flex flex-col gap-2 sm:flex-row">
            <UFormField :error="titleError" class="min-w-0 flex-1">
              <UInput
                :id="`editor-${phase.id}-title`"
                v-model="phase.title"
                :placeholder="t('editor.phases.titlePlaceholder')"
                :aria-label="t('editor.phases.title', { n: props.index + 1 })"
                size="xl"
                class="w-full"
                :ui="{ base: 'font-serif font-semibold' }"
              />
            </UFormField>
            <RecipeEditorSelect
              v-model="kind"
              :items="kindItems"
              :aria-label="t('editor.phases.kind', { n: props.index + 1 })"
              class="sm:w-48"
            />
          </div>
        </div>
        <RecipeEditorRowMenu
          :label="t('editor.phases.menu', { n: props.index + 1 })"
          :can-move-up="props.index > 0"
          :can-move-down="props.index < props.count - 1"
          :remove-label="t('editor.phases.remove')"
          @up="emit('up')"
          @down="emit('down')"
          @remove="emit('remove')"
        />
      </div>

      <div class="mt-3 space-y-3">
        <UTextarea
          v-if="showDescription"
          v-model="phase.description"
          :placeholder="t('editor.phases.descriptionPlaceholder')"
          :aria-label="t('editor.phases.description', { n: props.index + 1 })"
          :rows="2"
          autoresize
          size="xl"
          class="w-full"
        />
        <UButton
          v-else
          variant="ghost"
          color="neutral"
          icon="i-lucide-text"
          class="min-h-11"
          @click="showDescription = true"
        >
          {{ t('editor.phases.addDescription') }}
        </UButton>

        <RecipeEditorAlerts
          v-model="phase.alerts"
          :add-label="t('editor.phases.addAlert')"
          compact
        />

        <ol
          class="space-y-3"
          :aria-label="phase.title || t('editor.phases.phase', { n: props.index + 1 })"
        >
          <RecipeEditorStepCard
            v-for="step in phase.steps"
            :key="step.id"
            :model-value="step"
            :number="props.numbers.get(step.id) ?? 0"
            :can-move-up="step.id !== props.firstStepId"
            :can-move-down="step.id !== props.lastStepId"
            @up="moveDraftStep(editor.draft.value, step.id, -1)"
            @down="moveDraftStep(editor.draft.value, step.id, 1)"
            @remove="removeDraftStep(editor.draft.value, step.id)"
          />
        </ol>
        <UButton variant="outline" icon="i-lucide-plus" class="min-h-11" @click="addStep">
          {{ t('editor.steps.add') }}
        </UButton>
      </div>
    </div>
  </li>
</template>
