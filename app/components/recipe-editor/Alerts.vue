<script setup lang="ts">
import { ALERT_KINDS, ALERT_KIND_META, type AlertKind } from '#shared/constants'

/** Alerts (NOTE/TIP/IMPORTANT/WARNING/CAUTION) of the recipe, a phase or a step. */
const alerts = defineModel<DraftAlert[]>({ required: true })
withDefaults(defineProps<{ addLabel?: string; compact?: boolean }>(), {
  addLabel: undefined,
  compact: false,
})

const { t } = useI18n()
const editor = useRecipeEditorContext()

const TONE: Record<AlertKind, string> = {
  note: 'border-alert-note bg-alert-note-bg',
  tip: 'border-alert-tip bg-alert-tip-bg',
  important: 'border-alert-important bg-alert-important-bg',
  warning: 'border-alert-warning bg-alert-warning-bg',
  caution: 'border-alert-caution bg-alert-caution-bg',
}
const ICON_TONE: Record<AlertKind, string> = {
  note: 'text-alert-note',
  tip: 'text-alert-tip',
  important: 'text-alert-important',
  warning: 'text-alert-warning',
  caution: 'text-alert-caution',
}

const kindItems = computed<EditorSelectItem<AlertKind>[]>(() =>
  ALERT_KINDS.map((kind) => ({
    value: kind,
    label: ALERT_KIND_META[kind].labels[editor.locale.value],
    icon: ALERT_KIND_META[kind].icon,
  })),
)

async function add() {
  const alert = newDraftAlert('tip')
  alerts.value.push(alert)
  await nextTick()
  document.getElementById(`editor-${alert.uid}-body`)?.focus()
}
function remove(uid: string) {
  const index = alerts.value.findIndex((a) => a.uid === uid)
  if (index >= 0) alerts.value.splice(index, 1)
}
</script>

<template>
  <div class="space-y-3">
    <div
      v-for="(alert, ai) in alerts"
      :id="`editor-${alert.uid}`"
      :key="alert.uid"
      class="scroll-mt-24 space-y-2 rounded-lg border-l-4 p-3"
      :class="TONE[alert.kind]"
    >
      <div class="flex items-center gap-2">
        <UIcon
          :name="ALERT_KIND_META[alert.kind].icon"
          class="size-5 shrink-0"
          :class="ICON_TONE[alert.kind]"
        />
        <RecipeEditorSelect
          :model-value="alert.kind"
          :items="kindItems"
          :aria-label="t('editor.alerts.kind', { n: ai + 1 })"
          class="max-w-44"
          @update:model-value="(v: AlertKind | null) => (alert.kind = v ?? 'note')"
        />
        <UButton
          variant="ghost"
          color="neutral"
          icon="i-lucide-trash-2"
          class="ml-auto size-11 justify-center"
          :aria-label="t('editor.alerts.remove', { n: ai + 1 })"
          @click="remove(alert.uid)"
        />
      </div>
      <UInput
        v-model="alert.title"
        :placeholder="t('editor.alerts.titlePlaceholder')"
        :aria-label="t('editor.alerts.title', { n: ai + 1 })"
        size="xl"
        class="w-full"
      />
      <UFormField :error="editor.errorFor(alert.uid, 'body')">
        <UTextarea
          :id="`editor-${alert.uid}-body`"
          v-model="alert.body"
          :placeholder="t('editor.alerts.bodyPlaceholder')"
          :aria-label="t('editor.alerts.body', { n: ai + 1 })"
          :rows="2"
          autoresize
          size="xl"
          class="w-full"
        />
      </UFormField>
    </div>
    <UButton
      variant="ghost"
      icon="i-lucide-message-square-plus"
      :size="compact ? 'md' : 'lg'"
      class="min-h-11"
      @click="add"
    >
      {{ addLabel ?? t('editor.alerts.add') }}
    </UButton>
  </div>
</template>
