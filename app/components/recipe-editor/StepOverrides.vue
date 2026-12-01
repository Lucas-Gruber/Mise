<script setup lang="ts">
import { EQUIPMENT } from '#shared/constants'

/**
 * Per-variant deviations of a shared step (`StepVariantOverride`): skip the step in a variant or
 * replace its title, text or settings there. Applied by app/utils/recipe-view.ts.
 */
const step = defineModel<DraftStep>({ required: true })
const props = defineProps<{ number: number }>()

const { t } = useI18n()
const editor = useRecipeEditorContext()
const { draft, locale } = editor
const open = ref(false)
const panelId = computed(() => `editor-${step.value.id}-overrides`)

const labelOf = (variantId: string) => {
  const variant = draft.value.variants.find((v) => v.id === variantId)
  return variant ? variantLabel(variant, locale.value) : variantId
}
const overrideFor = (variantId: string) =>
  step.value.overrides.find((o) => o.variantId === variantId)

/**
 * Variants a deviation makes sense for: a step limited to one variant needs none, and the base
 * variant shows the step itself. Existing overrides always stay visible so they can be removed.
 */
const rows = computed(() =>
  draft.value.variants
    .filter(
      (v) =>
        overrideFor(v.id) ||
        (step.value.variantId === null && !v.isBase && draft.value.variants.length >= 2),
    )
    .map((v) => ({ id: v.id, label: variantLabel(v, locale.value), override: overrideFor(v.id) })),
)

const summary = computed(() =>
  step.value.overrides
    .filter((o) => !isBlankOverride(o))
    .map((o) =>
      o.omit
        ? t('editor.overrides.chipOmit', { variant: labelOf(o.variantId) })
        : t('editor.overrides.chip', { variant: labelOf(o.variantId) }),
    ),
)

const hasErrors = computed(() =>
  step.value.overrides.some(
    (o) => editor.errorFor(o.uid) || o.settings.timers.some((timer) => editor.errorFor(timer.uid)),
  ),
)
watch(hasErrors, (value) => {
  if (value) open.value = true
})

async function setEnabled(variantId: string, on: boolean) {
  const existing = overrideFor(variantId)
  if (on && !existing) {
    step.value.overrides.push(newDraftOverride(variantId))
    await nextTick()
    document.getElementById(`editor-${step.value.overrides.at(-1)!.uid}-omit`)?.focus()
    return
  }
  if (!on && existing) {
    if (!isBlankOverride(existing)) {
      const ok = await editor.askConfirm({
        title: t('editor.overrides.removeTitle'),
        message: t('editor.overrides.removeMessage', { variant: labelOf(variantId) }),
        confirmLabel: t('editor.overrides.remove'),
        danger: true,
      })
      if (!ok) return
    }
    step.value.overrides = step.value.overrides.filter((o) => o.uid !== existing.uid)
  }
}

/**
 * Own settings start as a copy of the step settings (plus the variant's device, if any);
 * switching them off and on again keeps what was entered before.
 */
function setOwnSettings(variantId: string, on: boolean) {
  const override = overrideFor(variantId)
  if (!override) return
  const untouched = JSON.stringify(override.settings) === JSON.stringify(emptyDraftSettings())
  if (on && !override.hasSettings && untouched) {
    const settings = cloneDraftSettings(step.value.settings)
    const key = draft.value.variants.find((v) => v.id === override.variantId)?.equipmentKey
    if (
      key &&
      settings.appliance.equipmentKey === null &&
      !['oven', 'stove'].includes(EQUIPMENT[key].variantKind)
    ) {
      settings.appliance.equipmentKey = key
    }
    override.settings = settings
  }
  override.hasSettings = on
}
</script>

<template>
  <div v-if="rows.length" class="border-t border-default pt-2">
    <button
      type="button"
      class="flex min-h-11 w-full items-center gap-2 rounded-md px-1 text-left text-sm font-medium text-toned hover:text-highlighted"
      :aria-expanded="open"
      :aria-controls="panelId"
      @click="open = !open"
    >
      <UIcon name="i-lucide-git-branch" class="size-4 shrink-0" />
      <span class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 py-1">
        <span>{{ t('editor.overrides.title') }}</span>
        <template v-if="!open">
          <span
            v-for="chip in summary"
            :key="chip"
            class="rounded-md bg-primary-subtle px-1.5 py-0.5 text-xs whitespace-nowrap text-primary"
          >
            {{ chip }}
          </span>
        </template>
      </span>
      <UIcon
        name="i-lucide-chevron-down"
        class="ml-auto size-4 shrink-0 transition-transform"
        :class="open ? 'rotate-180' : ''"
      />
    </button>

    <div v-if="open" :id="panelId" class="space-y-3 pt-2 pb-1">
      <p class="text-sm text-muted">{{ t('editor.overrides.hint') }}</p>
      <div
        v-for="row in rows"
        :id="row.override ? `editor-${row.override.uid}` : undefined"
        :key="row.id"
        class="scroll-mt-24 space-y-3 rounded-lg bg-muted/40 p-3 ring-1 ring-default"
      >
        <USwitch
          :model-value="!!row.override"
          :label="t('editor.overrides.enable', { variant: row.label })"
          class="min-h-11"
          :ui="{ label: 'font-medium text-highlighted' }"
          @update:model-value="(v: boolean) => setEnabled(row.id, v)"
        />
        <div v-if="row.override" class="space-y-3">
          <USwitch
            :id="`editor-${row.override.uid}-omit`"
            v-model="row.override.omit"
            :label="t('editor.overrides.omit')"
            :description="t('editor.overrides.omitHelp', { variant: row.label })"
            class="min-h-11"
          />
          <template v-if="!row.override.omit">
            <UFormField
              :label="t('editor.overrides.altTitle')"
              :error="editor.errorFor(row.override.uid, 'title')"
            >
              <UInput
                v-model="row.override.title"
                :placeholder="step.title || t('editor.overrides.sameAsStep')"
                size="xl"
                class="w-full"
              />
            </UFormField>
            <UFormField
              :label="t('editor.overrides.altBody')"
              :help="t('editor.overrides.altBodyHelp')"
              :error="editor.errorFor(row.override.uid, 'body')"
            >
              <UTextarea
                :id="`editor-${row.override.uid}-body`"
                v-model="row.override.body"
                :placeholder="t('editor.overrides.sameAsStep')"
                :aria-label="
                  t('editor.overrides.bodyLabel', { variant: row.label, n: props.number })
                "
                :rows="3"
                autoresize
                size="xl"
                class="w-full"
              />
            </UFormField>
            <USwitch
              :model-value="row.override.hasSettings"
              :label="t('editor.overrides.ownSettings')"
              :description="t('editor.overrides.ownSettingsHelp')"
              class="min-h-11"
              @update:model-value="(v: boolean) => setOwnSettings(row.id, v)"
            />
            <div v-if="row.override.hasSettings" class="border-l-2 border-primary/40 pl-3">
              <RecipeEditorStepSettings
                v-model="row.override.settings"
                :step-id="row.override.uid"
              />
            </div>
          </template>
          <p v-if="editor.errorFor(row.override.uid, 'variantId')" class="text-sm text-error">
            {{ editor.errorFor(row.override.uid, 'variantId') }}
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
