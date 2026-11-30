<script setup lang="ts">
/** Validation summary (live region) with links to the affected fields. */
const { t, te } = useI18n()
const editor = useRecipeEditorContext()
const { issues, generalError } = editor
const root = ref<HTMLElement | null>(null)

function where(issue: EditorIssue): string {
  if (issue.kind !== 'recipe') return t(`editor.where.${issue.kind}`, { n: issue.n })
  const field = issue.field.split('.')[0] ?? ''
  return te(`editor.fields.${field}`) ? t(`editor.fields.${field}`) : t('editor.where.recipe')
}

function targetId(issue: EditorIssue): string {
  if (issue.kind !== 'recipe') return `editor-${issue.uid}`
  return `editor-field-${issue.field.split('.')[0] ?? 'title'}`
}

async function jump(issue: EditorIssue) {
  await nextTick()
  const el = document.getElementById(targetId(issue))
  if (!el) return
  el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  const focusable = el.matches('input, textarea, button')
    ? el
    : el.querySelector<HTMLElement>(
        '[aria-invalid="true"], textarea, input:not([type="radio"]), button[role="combobox"]',
      )
  focusable?.focus({ preventScroll: true })
}

defineExpose({ focus: () => root.value?.focus() })
</script>

<template>
  <div aria-live="assertive" aria-atomic="false">
    <div
      v-if="issues.length || generalError"
      ref="root"
      tabindex="-1"
      role="alert"
      class="rounded-xl border border-error/40 bg-surface p-4 shadow-soft outline-none"
    >
      <p class="flex items-center gap-2 font-semibold text-error">
        <UIcon name="i-lucide-circle-alert" class="size-5 shrink-0" />
        {{
          issues.length
            ? t('editor.errors.title', { n: issues.length }, issues.length)
            : generalError
        }}
      </p>
      <p v-if="issues.length && generalError" class="mt-1 text-sm text-toned">{{ generalError }}</p>
      <ul v-if="issues.length" class="mt-2 space-y-1">
        <li v-for="(issue, i) in issues.slice(0, 12)" :key="i">
          <button
            type="button"
            class="min-h-9 text-left text-sm text-default underline-offset-2 hover:underline"
            @click="jump(issue)"
          >
            <span class="font-medium">{{ where(issue) }}:</span> {{ issue.text }}
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>
