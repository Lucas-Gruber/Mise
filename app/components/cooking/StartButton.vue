<script setup lang="ts">
import { isResumable, resolveStepIndex } from '~/utils/cooking-session'

/**
 * Entry into cooking mode from the recipe page. Carries the selected servings and variant, and
 * offers to continue where the user left off when a cooking session is stored on this device.
 */
const props = defineProps<{
  recipeId: string
  servings: number | null
  variantId: string | null
  stepIds: string[]
}>()
const { t } = useI18n()
const { user } = useAuth()

const resumeStep = ref<number | null>(null)
onMounted(() => {
  if (!user.value) return
  const { session, progress } = readCookingSession(user.value.id, props.recipeId)
  if (isResumable(session, props.stepIds, progress.done)) {
    resumeStep.value = resolveStepIndex(session, props.stepIds) + 1
  }
})

const query = computed(() => ({
  ...(props.servings ? { servings: String(props.servings) } : {}),
  ...(props.variantId ? { variant: props.variantId } : {}),
}))
const base = computed(() => `/recipes/${props.recipeId}/cook`)
</script>

<template>
  <div v-if="stepIds.length" class="flex flex-wrap items-center gap-2">
    <template v-if="resumeStep">
      <UButton
        :to="{ path: base, query: { ...query, resume: '1' } }"
        size="xl"
        icon="i-lucide-chef-hat"
        class="min-h-12"
      >
        {{ t('cooking.resumeAt', { n: resumeStep }) }}
      </UButton>
      <UButton
        :to="{ path: base, query: { ...query, restart: '1' } }"
        size="xl"
        color="neutral"
        variant="ghost"
        class="min-h-12"
      >
        {{ t('cooking.startOver') }}
      </UButton>
    </template>
    <UButton v-else :to="{ path: base, query }" size="xl" icon="i-lucide-chef-hat" class="min-h-12">
      {{ t('cooking.start') }}
    </UButton>
  </div>
</template>
