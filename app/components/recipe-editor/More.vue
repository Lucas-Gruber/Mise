<script setup lang="ts">
import { SOURCE_TYPES, SOURCE_TYPE_LABELS, type SourceType } from '#shared/constants'

/** Tags, source and storage. */
const { t } = useI18n()
const editor = useRecipeEditorContext()
const { draft, locale } = editor

const sourceItems = computed<EditorSelectItem<SourceType>[]>(() => [
  { value: null, label: t('editor.settings.none') },
  ...editorLabelOptions(SOURCE_TYPES, SOURCE_TYPE_LABELS, locale.value),
])
const err = (field: string) => editor.errorFor('recipe', field)
</script>

<template>
  <RecipeEditorSection id="editor-more" :title="t('editor.sections.more')">
    <div class="space-y-5 rounded-xl bg-surface p-4 shadow-soft ring-1 ring-default">
      <UFormField
        :label="t('editor.fields.tags')"
        :help="t('editor.more.tagsHelp')"
        :error="err('tags')"
      >
        <UInputTags
          id="editor-field-tags"
          v-model="draft.tags"
          :placeholder="t('editor.more.tagsPlaceholder')"
          add-on-blur
          add-on-paste
          :max="30"
          size="xl"
          class="w-full"
        />
      </UFormField>

      <fieldset id="editor-field-source" class="space-y-3">
        <legend class="mb-2 text-sm font-medium text-highlighted">
          {{ t('editor.fields.source') }}
        </legend>
        <div class="grid gap-3">
          <UFormField :label="t('editor.more.sourceType')">
            <RecipeEditorSelect v-model="draft.source.type" :items="sourceItems" />
          </UFormField>
          <UFormField :label="t('editor.more.sourceName')" :error="err('source.name')">
            <UInput
              v-model="draft.source.name"
              :placeholder="t('editor.more.sourceNamePlaceholder')"
              size="xl"
              class="w-full"
            />
          </UFormField>
          <UFormField
            :label="t('editor.more.sourceUrl')"
            :error="err('source.url')"
            class="sm:col-span-2"
          >
            <UInput
              v-model="draft.source.url"
              type="url"
              inputmode="url"
              autocapitalize="off"
              placeholder="https://"
              size="xl"
              class="w-full"
            />
          </UFormField>
          <UFormField :label="t('editor.more.sourceAuthor')" :error="err('source.author')">
            <UInput v-model="draft.source.author" size="xl" class="w-full" />
          </UFormField>
        </div>
      </fieldset>

      <fieldset id="editor-field-storage" class="space-y-3">
        <legend class="mb-2 text-sm font-medium text-highlighted">
          {{ t('editor.fields.storage') }}
        </legend>
        <UFormField :label="t('editor.more.storageInstructions')">
          <UTextarea
            v-model="draft.storage.instructions"
            :placeholder="t('editor.more.storagePlaceholder')"
            :rows="2"
            autoresize
            size="xl"
            class="w-full"
          />
        </UFormField>
        <div class="grid grid-cols-2 gap-3">
          <UFormField :label="t('editor.more.shelfLifeText')" :error="err('storage.shelfLifeText')">
            <UInput
              v-model="draft.storage.shelfLifeText"
              :placeholder="t('editor.more.shelfLifePlaceholder')"
              size="xl"
              class="w-full"
            />
          </UFormField>
          <UFormField :label="t('editor.more.shelfLifeDays')" :error="err('storage.shelfLifeDays')">
            <RecipeEditorValueInput
              v-model:min="draft.storage.shelfLifeDays"
              :suffix="t('editor.more.days')"
            />
          </UFormField>
        </div>
      </fieldset>
    </div>
  </RecipeEditorSection>
</template>
