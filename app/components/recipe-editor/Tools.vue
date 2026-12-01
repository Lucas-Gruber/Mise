<script setup lang="ts">
import { EQUIPMENT, EQUIPMENT_KEYS, type EquipmentKey } from '#shared/constants'

/** Utensils (Utensilien): name, optional device and note. */
const { t } = useI18n()
const editor = useRecipeEditorContext()
const { draft, locale } = editor

const equipmentItems = computed<EditorSelectItem<EquipmentKey>[]>(() => [
  { value: null, label: t('editor.settings.none') },
  ...EQUIPMENT_KEYS.map((key) => ({ value: key, label: EQUIPMENT[key].labels[locale.value] })),
])

async function add() {
  const tool = newDraftTool()
  draft.value.tools.push(tool)
  await nextTick()
  document.getElementById(`editor-${tool.uid}-name`)?.focus()
}

function remove(index: number) {
  draft.value.tools.splice(index, 1)
}
</script>

<template>
  <RecipeEditorSection
    id="editor-tools"
    :title="t('editor.sections.tools')"
    :description="t('editor.tools.hint')"
  >
    <div id="editor-field-tools" class="space-y-3">
      <div
        v-for="(tool, ti) in draft.tools"
        :id="`editor-${tool.uid}`"
        :key="tool.uid"
        class="scroll-mt-24 rounded-xl bg-surface p-3 shadow-soft ring-1 ring-default"
        data-testid="editor-tool"
      >
        <div class="flex items-start gap-2">
          <div class="grid min-w-0 flex-1 grid-cols-2 gap-3">
            <UFormField
              :label="t('editor.tools.name', { n: ti + 1 })"
              :error="editor.errorFor(tool.uid, 'name')"
              class="col-span-2"
            >
              <UInput
                :id="`editor-${tool.uid}-name`"
                v-model="tool.name"
                :placeholder="t('editor.tools.namePlaceholder')"
                :maxlength="120"
                size="xl"
                class="w-full"
              />
            </UFormField>
            <UFormField :label="t('editor.tools.note')" :error="editor.errorFor(tool.uid, 'note')">
              <UInput
                v-model="tool.note"
                :placeholder="t('editor.tools.notePlaceholder')"
                :maxlength="300"
                size="xl"
                class="w-full"
              />
            </UFormField>
            <UFormField :label="t('editor.tools.equipment')">
              <RecipeEditorSelect v-model="tool.equipmentKey" :items="equipmentItems" />
            </UFormField>
          </div>
          <RecipeEditorRowMenu
            :label="t('editor.tools.menu', { n: ti + 1 })"
            :can-move-up="ti > 0"
            :can-move-down="ti < draft.tools.length - 1"
            @up="editorMove(draft.tools, ti, -1)"
            @down="editorMove(draft.tools, ti, 1)"
            @remove="remove(ti)"
          />
        </div>
      </div>
      <p v-if="editor.errorFor('recipe', 'tools')" class="text-sm text-error">
        {{ editor.errorFor('recipe', 'tools') }}
      </p>
      <UButton
        variant="soft"
        color="neutral"
        icon="i-lucide-plus"
        class="min-h-11"
        :disabled="draft.tools.length >= 30"
        @click="add"
      >
        {{ t('editor.tools.add') }}
      </UButton>
    </div>
  </RecipeEditorSection>
</template>
