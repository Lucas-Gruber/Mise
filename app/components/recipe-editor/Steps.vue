<script setup lang="ts">
/** Preparation: a simple step list or phases with steps (switchable without losing steps). */
const { t } = useI18n()
const editor = useRecipeEditorContext()
const draft = editor.draft

const steps = computed(() => allDraftSteps(draft.value))
const numbers = computed(() => new Map(steps.value.map((s, i) => [s.id, i + 1])))
const firstStepId = computed(() => steps.value[0]?.id ?? null)
const lastStepId = computed(() => steps.value.at(-1)?.id ?? null)

const usePhases = computed({
  get: () => draft.value.usePhases,
  set: async (on: boolean) => {
    if (!on && phasesHoldContent(draft.value)) {
      const ok = await editor.askConfirm({
        title: t('editor.phases.disableTitle'),
        message: t('editor.phases.disableMessage'),
        confirmLabel: t('editor.phases.disableConfirm'),
      })
      if (!ok) return
    }
    setDraftUsePhases(draft.value, on, t('editor.phases.defaultTitle'))
  },
})

async function focusStep(id: string) {
  await nextTick()
  document.getElementById(`editor-${id}-body`)?.focus()
}
function addStep() {
  const step = newDraftStep()
  draft.value.steps.push(step)
  void focusStep(step.id)
}
async function addPhase() {
  const phase = newDraftPhase()
  draft.value.phases.push(phase)
  await nextTick()
  document.getElementById(`editor-${phase.id}-title`)?.focus()
}
async function removePhase(phase: DraftPhase) {
  const hasSteps = phase.steps.some((s) => !isBlankStep(s))
  if (hasSteps) {
    const ok = await editor.askConfirm({
      title: t('editor.phases.removeTitle'),
      message: t('editor.phases.removeMessage', { title: phase.title || '…' }),
      confirmLabel: t('editor.phases.remove'),
      danger: true,
    })
    if (!ok) return
  }
  draft.value.phases = draft.value.phases.filter((p) => p.id !== phase.id)
  if (!draft.value.phases.length) setDraftUsePhases(draft.value, false, '')
}
</script>

<template>
  <RecipeEditorSection id="editor-steps" :title="t('editor.sections.steps')">
    <template #actions>
      <USwitch v-model="usePhases" :label="t('editor.phases.use')" class="min-h-11" />
    </template>

    <ol v-if="!draft.usePhases" class="space-y-3" :aria-label="t('editor.sections.steps')">
      <RecipeEditorStepCard
        v-for="(step, si) in draft.steps"
        :key="step.id"
        :model-value="step"
        :number="si + 1"
        :can-move-up="si > 0"
        :can-move-down="si < draft.steps.length - 1"
        @up="moveDraftStep(draft, step.id, -1)"
        @down="moveDraftStep(draft, step.id, 1)"
        @remove="removeDraftStep(draft, step.id)"
      />
    </ol>
    <ol v-else class="space-y-4" :aria-label="t('editor.phases.list')">
      <RecipeEditorPhaseCard
        v-for="(phase, pi) in draft.phases"
        :key="phase.id"
        :model-value="phase"
        :index="pi"
        :count="draft.phases.length"
        :numbers="numbers"
        :first-step-id="firstStepId"
        :last-step-id="lastStepId"
        @up="editorMove(draft.phases, pi, -1)"
        @down="editorMove(draft.phases, pi, 1)"
        @remove="removePhase(phase)"
      />
    </ol>

    <div class="mt-3 flex flex-wrap gap-2">
      <UButton
        v-if="!draft.usePhases"
        variant="soft"
        icon="i-lucide-plus"
        class="min-h-11"
        @click="addStep"
      >
        {{ t('editor.steps.add') }}
      </UButton>
      <UButton
        v-else
        variant="soft"
        color="neutral"
        icon="i-lucide-layers"
        class="min-h-11"
        @click="addPhase"
      >
        {{ t('editor.phases.add') }}
      </UButton>
    </div>
  </RecipeEditorSection>
</template>
