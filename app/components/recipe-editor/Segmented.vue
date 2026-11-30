<script setup lang="ts" generic="V extends string">
/** iOS-style segmented control built on native radio buttons (keyboard and screen reader ready). */
const model = defineModel<V | null>({ default: null })
defineProps<{ label: string; options: { value: V | null; label: string }[]; name: string }>()
</script>

<template>
  <fieldset class="min-w-0">
    <legend class="mb-1.5 text-sm font-medium text-highlighted">{{ label }}</legend>
    <div class="flex rounded-lg bg-muted p-1">
      <label
        v-for="option in options"
        :key="option.value ?? 'none'"
        class="flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-md px-2 text-center text-sm font-medium transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-focus"
        :class="
          model === option.value
            ? 'bg-elevated text-highlighted shadow-soft'
            : 'text-toned hover:text-highlighted'
        "
      >
        <input v-model="model" type="radio" :name="name" :value="option.value" class="sr-only" />
        {{ option.label }}
      </label>
    </div>
  </fieldset>
</template>
