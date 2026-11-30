<script setup lang="ts">
import {
  EQUIPMENT,
  EQUIPMENT_KEYS,
  OVEN_MODES,
  OVEN_MODE_LABELS,
  RACK_POSITIONS,
  RACK_POSITION_LABELS,
  type EquipmentKey,
  type OvenMode,
  type RackPosition,
} from '#shared/constants'

/** Structured step settings: duration, timers, temperature, oven and appliance. */
const settings = defineModel<DraftSettings>({ required: true })
const props = defineProps<{ stepId: string }>()
const { t } = useI18n()
const editor = useRecipeEditorContext()
const locale = editor.locale
const err = (field: string) => editor.errorFor(props.stepId, `settings.${field}`)

// Temperature: one input for a value or a range.
type Pair = [number | null, number | null]
const tempPair = (): Pair => {
  const temp = settings.value.temperature
  return temp.value !== null ? [temp.value, null] : [temp.min, temp.max]
}
function setTemp([a, b]: Pair) {
  const temp = settings.value.temperature
  if (b === null || b === a) {
    temp.value = a
    temp.min = null
    temp.max = null
  } else {
    temp.value = null
    temp.min = a
    temp.max = b
  }
}
const tempMin = computed({
  get: () => tempPair()[0],
  set: (v: number | null) => setTemp([v, tempPair()[1]]),
})
const tempMax = computed({
  get: () => tempPair()[1],
  set: (v: number | null) => setTemp([tempPair()[0], v]),
})
const unitOptions = [
  { value: 'C' as const, label: '°C' },
  { value: 'F' as const, label: '°F' },
]
const tempUnit = computed({
  get: () => settings.value.temperature.unit,
  set: (v: 'C' | 'F' | null) => (settings.value.temperature.unit = v ?? 'C'),
})

const ovenItems = computed<EditorSelectItem<OvenMode>[]>(() => [
  { value: null, label: t('editor.settings.none') },
  ...editorLabelOptions(OVEN_MODES, OVEN_MODE_LABELS, locale.value),
])
const rackItems = computed<EditorSelectItem<RackPosition>[]>(() => [
  { value: null, label: t('editor.settings.none') },
  ...editorLabelOptions(RACK_POSITIONS, RACK_POSITION_LABELS, locale.value),
])
const equipmentItems = computed<EditorSelectItem<EquipmentKey>[]>(() => [
  { value: null, label: t('editor.settings.none') },
  ...EQUIPMENT_KEYS.map((key) => ({ value: key, label: EQUIPMENT[key].labels[locale.value] })),
])
const attachmentItems = computed<EditorSelectItem<string>[]>(() => {
  const key = settings.value.appliance.equipmentKey
  const list = key ? EQUIPMENT[key].attachments : []
  const items: EditorSelectItem<string>[] = [
    { value: null, label: t('editor.settings.none') },
    ...list.map((a) => ({ value: a.key, label: a.labels[locale.value] })),
  ]
  const current = settings.value.appliance.attachment
  if (current && !list.some((a) => a.key === current))
    items.push({ value: current, label: current })
  return items
})
const attachment = computed({
  get: () => settings.value.appliance.attachment || null,
  set: (v: string | null) => (settings.value.appliance.attachment = v ?? ''),
})
const preheat = computed({
  get: () => settings.value.oven.preheat ?? false,
  set: (v: boolean) => (settings.value.oven.preheat = v),
})
const reverse = computed({
  get: () => settings.value.appliance.reverse ?? false,
  set: (v: boolean) => (settings.value.appliance.reverse = v),
})

function addTimer(fromDuration = false) {
  const timer = newDraftTimer()
  if (fromDuration) {
    timer.seconds = settings.value.duration.min
    timer.maxSeconds = settings.value.duration.max
  }
  settings.value.timers.push(timer)
}
function removeTimer(uid: string) {
  settings.value.timers = settings.value.timers.filter((x) => x.uid !== uid)
}
const canTimerFromDuration = computed(
  () => settings.value.duration.min !== null && settings.value.timers.length === 0,
)
</script>

<template>
  <div class="space-y-5">
    <div class="grid gap-3 sm:grid-cols-2">
      <UFormField
        :label="t('editor.settings.duration')"
        :error="err('duration')"
        :help="t('editor.settings.durationHelp')"
      >
        <RecipeEditorValueInput
          v-model:min="settings.duration.min"
          v-model:max="settings.duration.max"
          kind="seconds"
          range
          :placeholder="t('editor.settings.durationPlaceholder')"
        />
      </UFormField>
      <div class="flex gap-2">
        <UFormField
          :label="t('editor.settings.temperature')"
          :error="err('temperature')"
          class="flex-1"
        >
          <RecipeEditorValueInput
            v-model:min="tempMin"
            v-model:max="tempMax"
            range
            :placeholder="t('editor.settings.temperaturePlaceholder')"
          />
        </UFormField>
        <div class="w-28 shrink-0">
          <RecipeEditorSegmented
            v-model="tempUnit"
            :label="t('editor.settings.temperatureUnit')"
            :options="unitOptions"
            :name="`${stepId}-temp-unit`"
          />
        </div>
      </div>
    </div>

    <fieldset class="space-y-3">
      <legend class="mb-2 flex items-center gap-2 text-sm font-semibold text-highlighted">
        <UIcon name="i-lucide-heater" class="size-4 text-muted" />
        {{ t('editor.settings.oven') }}
      </legend>
      <div class="grid gap-3 sm:grid-cols-2">
        <UFormField :label="t('editor.settings.ovenMode')" :error="err('oven')">
          <RecipeEditorSelect v-model="settings.oven.mode" :items="ovenItems" />
        </UFormField>
        <UFormField :label="t('editor.settings.rack')">
          <RecipeEditorSelect v-model="settings.oven.rack" :items="rackItems" />
        </UFormField>
      </div>
      <USwitch v-model="preheat" :label="t('editor.settings.preheat')" class="min-h-11" />
    </fieldset>

    <fieldset class="space-y-3">
      <legend class="mb-2 flex items-center gap-2 text-sm font-semibold text-highlighted">
        <UIcon name="i-lucide-cooking-pot" class="size-4 text-muted" />
        {{ t('editor.settings.appliance') }}
      </legend>
      <div class="grid gap-3 sm:grid-cols-2">
        <UFormField :label="t('editor.settings.equipment')" :error="err('appliance')">
          <RecipeEditorSelect v-model="settings.appliance.equipmentKey" :items="equipmentItems" />
        </UFormField>
        <UFormField :label="t('editor.settings.attachment')">
          <RecipeEditorSelect v-model="attachment" :items="attachmentItems" />
        </UFormField>
        <UFormField :label="t('editor.settings.speed')" :help="t('editor.settings.speedHelp')">
          <RecipeEditorValueInput
            v-model:min="settings.appliance.speed"
            v-model:max="settings.appliance.speedMax"
            range
            :placeholder="t('editor.settings.speedPlaceholder')"
          />
        </UFormField>
        <USwitch
          v-model="reverse"
          :label="t('editor.settings.reverse')"
          class="min-h-11 self-end"
        />
      </div>
    </fieldset>

    <fieldset class="space-y-3">
      <legend class="mb-2 flex items-center gap-2 text-sm font-semibold text-highlighted">
        <UIcon name="i-lucide-timer" class="size-4 text-muted" />
        {{ t('editor.settings.timers') }}
      </legend>
      <div
        v-for="(timer, ti) in settings.timers"
        :id="`editor-${timer.uid}`"
        :key="timer.uid"
        class="flex scroll-mt-24 flex-wrap items-start gap-2"
      >
        <UInput
          v-model="timer.label"
          :placeholder="t('editor.settings.timerLabelPlaceholder')"
          :aria-label="t('editor.settings.timerLabel', { n: ti + 1 })"
          size="xl"
          class="min-w-0 flex-1 basis-36"
        />
        <div class="min-w-0 flex-1 basis-36">
          <RecipeEditorValueInput
            v-model:min="timer.seconds"
            v-model:max="timer.maxSeconds"
            kind="seconds"
            range
            :placeholder="t('editor.settings.timerDurationPlaceholder')"
            :aria-label="t('editor.settings.timerDuration', { n: ti + 1 })"
          />
          <p v-if="editor.errorFor(timer.uid)" class="mt-1 text-sm text-error">
            {{ editor.errorFor(timer.uid) }}
          </p>
        </div>
        <UButton
          variant="ghost"
          color="neutral"
          icon="i-lucide-trash-2"
          class="size-11 justify-center"
          :aria-label="t('editor.settings.removeTimer', { n: ti + 1 })"
          @click="removeTimer(timer.uid)"
        />
      </div>
      <div class="flex flex-wrap gap-2">
        <UButton variant="ghost" icon="i-lucide-plus" class="min-h-11" @click="addTimer()">
          {{ t('editor.settings.addTimer') }}
        </UButton>
        <UButton
          v-if="canTimerFromDuration"
          variant="ghost"
          color="neutral"
          icon="i-lucide-timer-reset"
          class="min-h-11"
          @click="addTimer(true)"
        >
          {{ t('editor.settings.timerFromDuration') }}
        </UButton>
      </div>
    </fieldset>
  </div>
</template>
