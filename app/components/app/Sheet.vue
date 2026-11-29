<script setup lang="ts">
/**
 * iOS-style bottom sheet on phones, centred dialog on larger screens.
 * Both are accessible dialogs (focus trap, Escape, labelled by the title).
 */
const open = defineModel<boolean>('open', { default: false })
defineProps<{ title: string; description?: string }>()

const isLarge = useMediaQuery('(min-width: 1024px)')
</script>

<template>
  <UModal v-if="isLarge" v-model:open="open" :title="title" :description="description">
    <template #body>
      <slot />
    </template>
    <template v-if="$slots.footer" #footer>
      <slot name="footer" />
    </template>
  </UModal>
  <UDrawer
    v-else
    v-model:open="open"
    :title="title"
    :description="description"
    :ui="{ content: 'max-h-[92dvh]', body: 'pb-[max(1rem,env(safe-area-inset-bottom))]' }"
  >
    <template #body>
      <slot />
    </template>
    <template v-if="$slots.footer" #footer>
      <div class="pb-[env(safe-area-inset-bottom)]">
        <slot name="footer" />
      </div>
    </template>
  </UDrawer>
</template>
