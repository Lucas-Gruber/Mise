<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

/** "…" menu of a list row: move up / down, extra actions and remove (no drag needed). */
const props = defineProps<{
  label: string
  canMoveUp: boolean
  canMoveDown: boolean
  extra?: DropdownMenuItem[]
  removeLabel?: string
}>()
const emit = defineEmits<{ up: []; down: []; remove: [] }>()
const { t } = useI18n()

const items = computed<DropdownMenuItem[][]>(() => [
  [
    {
      label: t('editor.actions.moveUp'),
      icon: 'i-lucide-arrow-up',
      disabled: !props.canMoveUp,
      onSelect: () => emit('up'),
    },
    {
      label: t('editor.actions.moveDown'),
      icon: 'i-lucide-arrow-down',
      disabled: !props.canMoveDown,
      onSelect: () => emit('down'),
    },
  ],
  ...(props.extra?.length ? [props.extra] : []),
  [
    {
      label: props.removeLabel ?? t('editor.actions.remove'),
      icon: 'i-lucide-trash-2',
      color: 'error' as const,
      onSelect: () => emit('remove'),
    },
  ],
])
</script>

<template>
  <UDropdownMenu :items="items" :content="{ align: 'end' }">
    <UButton
      variant="ghost"
      color="neutral"
      icon="i-lucide-ellipsis"
      class="size-11 shrink-0 justify-center"
      :aria-label="label"
    />
  </UDropdownMenu>
</template>
