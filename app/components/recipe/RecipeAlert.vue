<script setup lang="ts">
import { ALERT_KIND_META, type AlertKind } from '#shared/constants'

const props = defineProps<{ kind: AlertKind; title?: string; body: string }>()
const { locale } = useI18n()
const meta = computed(() => ALERT_KIND_META[props.kind])

// Semantic alert tokens (see main.css): accent + background per kind.
const tone: Record<AlertKind, string> = {
  note: 'border-alert-note bg-alert-note-bg [--alert-accent:var(--mise-alert-note)]',
  tip: 'border-alert-tip bg-alert-tip-bg [--alert-accent:var(--mise-alert-tip)]',
  important:
    'border-alert-important bg-alert-important-bg [--alert-accent:var(--mise-alert-important)]',
  warning: 'border-alert-warning bg-alert-warning-bg [--alert-accent:var(--mise-alert-warning)]',
  caution: 'border-alert-caution bg-alert-caution-bg [--alert-accent:var(--mise-alert-caution)]',
}
</script>

<template>
  <aside
    class="flex gap-3 rounded-md border-l-[3px] px-4 py-3"
    :class="tone[kind]"
    :role="kind === 'warning' || kind === 'caution' ? 'note' : undefined"
    :aria-label="meta.labels[locale as 'de' | 'en']"
  >
    <UIcon :name="meta.icon" class="mt-0.5 size-5 shrink-0 text-(--alert-accent)" />
    <div class="min-w-0 text-default">
      <p class="text-sm font-semibold text-(--alert-accent)">
        {{ title ?? meta.labels[locale as 'de' | 'en'] }}
      </p>
      <AppMarkdown :source="body" class="mt-0.5 leading-relaxed" />
    </div>
  </aside>
</template>
