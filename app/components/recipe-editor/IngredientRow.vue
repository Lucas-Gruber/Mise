<script setup lang="ts">
/**
 * One ingredient in fast-entry mode: a single text field ("250 g Mehl, gesiebt") that is parsed
 * live, with the recognised amount highlighted below. Details open the structured fields.
 */
const ingredient = defineModel<DraftIngredient>({ required: true })
const props = defineProps<{
  index: number
  count: number
  canMoveUp: boolean
  canMoveDown: boolean
}>()
const emit = defineEmits<{
  enter: []
  backspace: []
  up: []
  down: []
  remove: []
  paste: [lines: string[]]
}>()

const { t } = useI18n()
const editor = useRecipeEditorContext()
const locale = editor.locale
const open = ref(false)
const panelId = computed(() => `editor-${ingredient.value.id}-details`)
const previewId = computed(() => `editor-${ingredient.value.id}-preview`)

const error = (field?: string) => editor.errorFor(ingredient.value.id, field)
// Open the details when a structured field has an error.
watch(
  () => error('quantity') ?? error('variantId'),
  (message) => {
    if (message) open.value = true
  },
)

function onLine(value: string | number) {
  applyIngredientLine(ingredient.value, String(value), locale.value)
}

/** Fine edits rewrite the fast-entry line. */
function syncLine() {
  ingredient.value.line = composeIngredientLine(ingredient.value, locale.value)
}
const name = computed({
  get: () => ingredient.value.name,
  set: (v: string) => {
    ingredient.value.name = v
    syncLine()
  },
})
const preparation = computed({
  get: () => ingredient.value.preparation,
  set: (v: string) => {
    ingredient.value.preparation = v
    syncLine()
  },
})

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.isComposing) {
    event.preventDefault()
    emit('enter')
  } else if (event.key === 'Backspace' && ingredient.value.line === '' && props.count > 1) {
    event.preventDefault()
    emit('backspace')
  }
}

function onPaste(event: ClipboardEvent) {
  const text = event.clipboardData?.getData('text/plain') ?? ''
  const lines = text
    .split(/\r?\n/u)
    .map((l) => l.replace(/^\s*(?:[-*•–]|\d+[.)])\s+/u, '').trim())
    .filter(Boolean)
  if (lines.length > 1) {
    event.preventDefault()
    emit('paste', lines)
  }
}

const amount = computed(() => formatDraftQuantity(ingredient.value.quantity, locale.value))
const variantItems = computed<EditorSelectItem<string>[]>(() => [
  { value: null, label: t('editor.variants.all') },
  ...editor.draft.value.variants.map((v) => ({
    value: v.id,
    label: variantLabel(v, locale.value),
  })),
])
const variantName = computed(() => {
  const v = editor.draft.value.variants.find((x) => x.id === ingredient.value.variantId)
  return v ? variantLabel(v, locale.value) : null
})
const lineError = computed(() => error('name') ?? error('quantity') ?? error(''))
</script>

<template>
  <li :id="`editor-${ingredient.id}`" class="scroll-mt-24 py-1.5">
    <div class="flex items-start gap-1">
      <div class="min-w-0 flex-1">
        <UInput
          :id="`editor-${ingredient.id}-line`"
          :model-value="ingredient.line"
          :placeholder="
            index === 0 ? t('editor.ingredients.linePlaceholder') : t('editor.ingredients.lineNext')
          "
          :aria-label="t('editor.ingredients.lineLabel', { n: index + 1 })"
          :aria-describedby="previewId"
          :aria-invalid="lineError ? true : undefined"
          variant="none"
          size="xl"
          enterkeyhint="next"
          autocomplete="off"
          autocapitalize="sentences"
          class="w-full"
          :ui="{ base: 'px-1 min-h-11' }"
          @update:model-value="onLine"
          @keydown="onKeydown"
          @paste="onPaste"
        />
        <p
          :id="previewId"
          class="flex min-h-5 flex-wrap items-center gap-x-1.5 gap-y-1 px-1 pb-1 text-sm"
        >
          <template v-if="ingredient.line.trim() || ingredient.name">
            <span class="sr-only">{{ t('editor.ingredients.understood') }}</span>
            <span
              v-if="amount"
              class="rounded-md bg-primary-subtle px-1.5 py-px font-semibold text-highlighted tabular-nums"
              data-testid="parsed-amount"
            >
              {{ amount }}
            </span>
            <span v-else class="text-muted">{{ t('editor.ingredients.noAmount') }}</span>
            <span class="text-toned">{{ ingredient.name || '…' }}</span>
            <span v-if="ingredient.preparation" class="text-muted"
              >· {{ ingredient.preparation }}</span
            >
            <UBadge v-if="ingredient.optional" color="neutral" variant="soft" size="sm">
              {{ t('editor.ingredients.optional') }}
            </UBadge>
            <UBadge v-if="variantName" color="neutral" variant="outline" size="sm">
              {{ variantName }}
            </UBadge>
          </template>
        </p>
        <p v-if="lineError" class="px-1 pb-1 text-sm text-error">{{ lineError }}</p>
      </div>
      <UButton
        variant="ghost"
        color="neutral"
        icon="i-lucide-sliders-horizontal"
        class="size-11 shrink-0 justify-center"
        :class="open ? 'bg-primary-subtle text-primary' : ''"
        :aria-label="t('editor.ingredients.details', { n: index + 1 })"
        :aria-expanded="open"
        :aria-controls="panelId"
        @click="open = !open"
      />
      <RecipeEditorRowMenu
        :label="t('editor.ingredients.menu', { n: index + 1 })"
        :can-move-up="canMoveUp"
        :can-move-down="canMoveDown"
        @up="emit('up')"
        @down="emit('down')"
        @remove="emit('remove')"
      />
    </div>

    <div v-if="open" :id="panelId" class="mt-1 mb-2 space-y-3 rounded-lg bg-muted p-3 sm:ml-1">
      <div class="grid grid-cols-2 gap-3">
        <UFormField
          :label="t('editor.ingredients.name')"
          :error="error('name')"
          class="col-span-2 sm:col-span-1"
        >
          <UInput v-model="name" size="xl" class="w-full" />
        </UFormField>
        <UFormField :label="t('editor.ingredients.preparation')" class="col-span-2 sm:col-span-1">
          <UInput
            v-model="preparation"
            :placeholder="t('editor.ingredients.preparationPlaceholder')"
            size="xl"
            class="w-full"
          />
        </UFormField>
      </div>
      <RecipeEditorQuantityFields
        v-model="ingredient.quantity"
        :id-prefix="`editor-${ingredient.id}`"
        :error="error"
        @change="syncLine"
      />
      <UFormField :label="t('editor.ingredients.note')">
        <UInput
          v-model="ingredient.note"
          :placeholder="t('editor.ingredients.notePlaceholder')"
          size="xl"
          class="w-full"
        />
      </UFormField>
      <div class="grid grid-cols-2 items-end gap-3">
        <UFormField
          v-if="editor.draft.value.variants.length"
          :label="t('editor.variants.assign')"
          :error="error('variantId')"
          class="col-span-2 sm:col-span-1"
        >
          <RecipeEditorSelect v-model="ingredient.variantId" :items="variantItems" />
        </UFormField>
        <USwitch
          v-model="ingredient.optional"
          :label="t('editor.ingredients.optionalLabel')"
          class="col-span-2 min-h-11 sm:col-span-1"
        />
      </div>
    </div>
  </li>
</template>
