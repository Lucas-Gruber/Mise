<script setup lang="ts">
import type { FormattedAmount } from '~/utils/recipe-view'

defineProps<{ amount: FormattedAmount | null }>()
const { t } = useI18n()
</script>

<template>
  <span
    v-if="amount && (amount.amount || amount.unit)"
    class="font-semibold text-highlighted tabular-nums"
  >
    <span v-if="amount.approximate" class="font-normal text-muted">{{ t('recipe.approx') }} </span>
    {{ amount.amount }}<template v-if="amount.unit">&nbsp;{{ amount.unit }}</template>
  </span>
</template>
