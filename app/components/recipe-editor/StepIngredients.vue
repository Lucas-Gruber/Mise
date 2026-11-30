<script setup lang="ts">
/** Ingredients used in a step, with full / fractional / explicit / remaining amounts. */
const step = defineModel<DraftStep>({ required: true })
const { t } = useI18n()
const editor = useRecipeEditorContext()
const locale = editor.locale

type AmountChoice = 'full' | 'half' | 'third' | 'quarter' | 'fraction' | 'quantity' | 'remaining'
const PRESETS: Partial<Record<AmountChoice, number>> = { half: 1 / 2, third: 1 / 3, quarter: 1 / 4 }
const near = (a: number | null, b: number) => a !== null && Math.abs(a - b) < 1e-6

function choiceOf(r: DraftStepIngredient): AmountChoice {
  if (r.mode !== 'fraction') return r.mode
  for (const [choice, value] of Object.entries(PRESETS)) {
    if (near(r.fraction, value)) return choice as AmountChoice
  }
  return 'fraction'
}

function setChoice(r: DraftStepIngredient, choice: AmountChoice | null) {
  const value = choice ?? 'full'
  const preset = PRESETS[value]
  if (preset !== undefined) {
    r.mode = 'fraction'
    r.fraction = preset
  } else if (value === 'fraction') {
    r.mode = 'fraction'
    r.fraction = null
  } else {
    r.mode = value as DraftAmountMode
  }
}

const amountItems = computed<EditorSelectItem<AmountChoice>[]>(() =>
  (['full', 'half', 'third', 'quarter', 'fraction', 'quantity', 'remaining'] as const).map(
    (choice) => ({ value: choice, label: t(`editor.stepIngredients.amounts.${choice}`) }),
  ),
)

const ingredientsById = computed(
  () => new Map(allDraftIngredients(editor.draft.value).map((i) => [i.id, i])),
)
const label = (id: string) => {
  const ingredient = ingredientsById.value.get(id)
  if (!ingredient) return t('editor.stepIngredients.unknown')
  return composeIngredientLine(ingredient, locale.value) || t('editor.stepIngredients.unnamed')
}

const addChoice = ref<string | null>(null)
const addItems = computed<EditorSelectItem<string>[]>(() => {
  const used = new Set(step.value.ingredients.map((r) => r.ingredientId))
  const items: EditorSelectItem<string>[] = []
  for (const group of editor.draft.value.ingredientGroups) {
    const free = group.ingredients.filter((i) => !used.has(i.id) && !isBlankIngredient(i))
    if (!free.length) continue
    if (group.title.trim()) items.push({ type: 'label', label: group.title.trim() })
    for (const i of free) items.push({ value: i.id, label: label(i.id) })
  }
  return items
})
watch(addChoice, (id) => {
  if (!id) return
  step.value.ingredients.push(newDraftStepIngredient(id))
  addChoice.value = null
})

function setQuantityLine(r: DraftStepIngredient, text: string | number) {
  r.quantityLine = String(text)
  r.quantity = parseDraftQuantity(r.quantityLine, locale.value)
}
function remove(uid: string) {
  step.value.ingredients = step.value.ingredients.filter((r) => r.uid !== uid)
}
</script>

<template>
  <div class="space-y-2">
    <ul
      v-if="step.ingredients.length"
      class="space-y-2"
      :aria-label="t('editor.stepIngredients.title')"
    >
      <li
        v-for="r in step.ingredients"
        :id="`editor-${r.uid}`"
        :key="r.uid"
        class="scroll-mt-24 rounded-lg bg-muted p-2"
      >
        <div class="flex items-center gap-2">
          <span class="line-clamp-2 min-w-0 flex-1 px-1 text-sm font-medium text-highlighted">
            {{ label(r.ingredientId) }}
          </span>
          <RecipeEditorSelect
            :model-value="choiceOf(r)"
            :items="amountItems"
            :aria-label="t('editor.stepIngredients.amountFor', { name: label(r.ingredientId) })"
            class="w-32 shrink-0 sm:w-40"
            @update:model-value="(v) => setChoice(r, v)"
          />
          <UButton
            variant="ghost"
            color="neutral"
            icon="i-lucide-x"
            class="size-11 shrink-0 justify-center"
            :aria-label="t('editor.stepIngredients.remove', { name: label(r.ingredientId) })"
            @click="remove(r.uid)"
          />
        </div>
        <div v-if="r.mode === 'fraction' && choiceOf(r) === 'fraction'" class="mt-2">
          <UFormField
            :label="t('editor.stepIngredients.fraction')"
            :error="editor.errorFor(r.uid, 'amount')"
          >
            <RecipeEditorValueInput
              v-model:min="r.fraction"
              :placeholder="t('editor.stepIngredients.fractionPlaceholder')"
            />
          </UFormField>
        </div>
        <div v-else-if="r.mode === 'quantity'" class="mt-2">
          <UFormField
            :label="t('editor.stepIngredients.quantity')"
            :error="editor.errorFor(r.uid, 'amount')"
          >
            <UInput
              :model-value="r.quantityLine"
              :placeholder="t('editor.stepIngredients.quantityPlaceholder')"
              size="xl"
              class="w-full"
              @update:model-value="(v) => setQuantityLine(r, v)"
            />
          </UFormField>
        </div>
        <p v-if="editor.errorFor(r.uid, 'ingredientId')" class="mt-1 px-1 text-sm text-error">
          {{ editor.errorFor(r.uid, 'ingredientId') }}
        </p>
      </li>
    </ul>
    <RecipeEditorSelect
      v-if="addItems.length"
      v-model="addChoice"
      :items="addItems"
      :placeholder="t('editor.stepIngredients.add')"
      :aria-label="t('editor.stepIngredients.add')"
      icon="i-lucide-plus"
    />
  </div>
</template>
