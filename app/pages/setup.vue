<script setup lang="ts">
definePageMeta({ layout: 'auth' })

const { t } = useI18n()
const { data: config } = await useAuthConfig()
useHead({ title: () => t('auth.setupTitle') })

if (config.value && !config.value.setupRequired) await navigateTo('/login')
</script>

<template>
  <div>
    <h1 class="mb-2 text-center font-serif text-2xl font-semibold text-highlighted">
      {{ t('auth.setupTitle') }}
    </h1>
    <p class="mb-6 text-center text-toned">{{ t('auth.setupDescription') }}</p>
    <AuthRegisterForm :submit-label="t('auth.setupSubmit')" />
  </div>
</template>
