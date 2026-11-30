<script setup lang="ts">
/** Ingredient groups with fast-entry rows. */
const { t } = useI18n()
const editor = useRecipeEditorContext()
const draft = editor.draft

async function focusLine(id: string) {
  await nextTick()
  document.getElementById(`editor-${id}-line`)?.focus()
}

function addRow(group: DraftIngredientGroup, at = group.ingredients.length) {
  const row = newDraftIngredient()
  group.ingredients.splice(at, 0, row)
  void focusLine(row.id)
}

function onEnter(group: DraftIngredientGroup, index: number) {
  const next = group.ingredients[index + 1]
  if (next && isBlankIngredient(next)) void focusLine(next.id)
  else addRow(group, index + 1)
}

function onBackspace(group: DraftIngredientGroup, index: number) {
  const row = group.ingredients[index]!
  removeDraftIngredient(draft.value, row.id)
  const previous = group.ingredients[Math.max(0, index - 1)]
  if (previous) void focusLine(previous.id)
}

function onPaste(group: DraftIngredientGroup, index: number, lines: string[]) {
  const current = group.ingredients[index]!
  const rows = lines.map((line, i) => {
    const row = i === 0 && isBlankIngredient(current) ? current : newDraftIngredient()
    applyIngredientLine(row, line, editor.locale.value)
    return row
  })
  group.ingredients.splice(index + 1, 0, ...rows.filter((r) => r !== current))
  void focusLine(rows.at(-1)!.id)
}

/** Moves a row; at a group edge it moves into the neighbouring group. */
function move(gi: number, ii: number, delta: -1 | 1) {
  const groups = draft.value.ingredientGroups
  const group = groups[gi]!
  if (editorMove(group.ingredients, ii, delta)) return
  const neighbour = groups[gi + delta]
  if (!neighbour) return
  const [row] = group.ingredients.splice(ii, 1)
  if (delta < 0) neighbour.ingredients.push(row!)
  else neighbour.ingredients.unshift(row!)
}

function addGroup() {
  const group = newDraftIngredientGroup()
  draft.value.ingredientGroups.push(group)
  void nextTick(() => document.getElementById(`editor-${group.id}-title`)?.focus())
}

const multipleGroups = computed(() => draft.value.ingredientGroups.length > 1)
const isFirst = (gi: number, ii: number) => gi === 0 && ii === 0
const isLast = (gi: number, ii: number) =>
  gi === draft.value.ingredientGroups.length - 1 &&
  ii === draft.value.ingredientGroups[gi]!.ingredients.length - 1
</script>

<template>
  <RecipeEditorSection
    id="editor-ingredients"
    :title="t('editor.sections.ingredients')"
    :description="t('editor.ingredients.hint')"
  >
    <div class="space-y-4">
      <div
        v-for="(group, gi) in draft.ingredientGroups"
        :id="`editor-${group.id}`"
        :key="group.id"
        class="rounded-xl bg-surface px-3 py-2 shadow-soft ring-1 ring-default"
      >
        <div
          v-if="multipleGroups || group.title"
          class="flex items-center gap-1 border-b border-default pb-1"
        >
          <UInput
            :id="`editor-${group.id}-title`"
            v-model="group.title"
            :placeholder="t('editor.ingredients.groupTitlePlaceholder')"
            :aria-label="t('editor.ingredients.groupTitle', { n: gi + 1 })"
            variant="none"
            size="xl"
            class="min-w-0 flex-1"
            :ui="{ base: 'px-1 min-h-11 font-semibold' }"
          />
          <RecipeEditorRowMenu
            :label="t('editor.ingredients.groupMenu', { n: gi + 1 })"
            :can-move-up="gi > 0"
            :can-move-down="gi < draft.ingredientGroups.length - 1"
            :remove-label="t('editor.ingredients.removeGroup')"
            @up="editorMove(draft.ingredientGroups, gi, -1)"
            @down="editorMove(draft.ingredientGroups, gi, 1)"
            @remove="removeDraftIngredientGroup(draft, group.id)"
          />
        </div>
        <ul
          class="divide-y divide-default"
          :aria-label="group.title || t('editor.sections.ingredients')"
        >
          <RecipeEditorIngredientRow
            v-for="(ingredient, ii) in group.ingredients"
            :key="ingredient.id"
            :model-value="ingredient"
            :index="ii"
            :count="group.ingredients.length"
            :can-move-up="!isFirst(gi, ii)"
            :can-move-down="!isLast(gi, ii)"
            @enter="onEnter(group, ii)"
            @backspace="onBackspace(group, ii)"
            @up="move(gi, ii, -1)"
            @down="move(gi, ii, 1)"
            @remove="removeDraftIngredient(draft, ingredient.id)"
            @paste="(lines) => onPaste(group, ii, lines)"
          />
        </ul>
        <UButton
          variant="ghost"
          icon="i-lucide-plus"
          class="mt-1 min-h-11 w-full justify-start"
          @click="addRow(group)"
        >
          {{ t('editor.ingredients.add') }}
        </UButton>
      </div>
      <UButton
        variant="soft"
        color="neutral"
        icon="i-lucide-list-plus"
        class="min-h-11"
        @click="addGroup"
      >
        {{ t('editor.ingredients.addGroup') }}
      </UButton>
    </div>
  </RecipeEditorSection>
</template>
