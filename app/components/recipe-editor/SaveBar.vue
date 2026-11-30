<script setup lang="ts">
/**
 * Save bar: fixed above the mobile tab bar (and the safe area), sticky at the bottom of the
 * content on desktop.
 */
const { t } = useI18n()
const editor = useRecipeEditorContext()
const { dirty, saving, isNew } = editor
defineEmits<{ save: []; cancel: [] }>()
</script>

<template>
  <div
    class="fixed inset-x-0 bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom))] z-30 border-t border-default bg-default/95 px-4 py-2.5 backdrop-blur-md lg:sticky lg:inset-x-auto lg:bottom-4 lg:mt-8 lg:rounded-xl lg:border lg:bg-surface/95 lg:shadow-raised"
  >
    <div class="mx-auto flex max-w-5xl items-center gap-2">
      <p class="mr-auto flex min-w-0 items-center gap-1.5 text-sm text-muted" aria-live="polite">
        <UIcon
          :name="dirty ? 'i-lucide-circle-dot' : 'i-lucide-check'"
          class="size-4 shrink-0"
          :class="dirty ? 'text-secondary-text' : 'text-primary'"
        />
        <span class="truncate">
          {{
            dirty
              ? t('editor.save.unsaved')
              : isNew
                ? t('editor.save.empty')
                : t('editor.save.clean')
          }}
        </span>
      </p>
      <UButton
        variant="ghost"
        color="neutral"
        size="lg"
        class="min-h-11"
        :disabled="saving"
        @click="$emit('cancel')"
      >
        {{ t('common.cancel') }}
      </UButton>
      <UButton
        size="lg"
        icon="i-lucide-check"
        class="min-h-11 px-5"
        :loading="saving"
        aria-keyshortcuts="Control+S Meta+S"
        @click="$emit('save')"
      >
        {{ t('common.save') }}
      </UButton>
    </div>
  </div>
</template>
