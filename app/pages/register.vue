<script setup lang="ts">
definePageMeta({ layout: 'auth' })

const { t } = useI18n()
const { data: config } = await useAuthConfig()
useHead({ title: () => t('auth.createAccount') })

if (config.value?.setupRequired) await navigateTo('/setup')
</script>

<template>
  <div>
    <h1 class="mb-6 text-center font-serif text-2xl font-semibold text-highlighted">
      {{ t('auth.createAccount') }}
    </h1>

    <AuthRegisterForm
      v-if="config?.registration === 'open'"
      :submit-label="t('auth.createAccount')"
    />
    <p v-else class="rounded-lg border border-default bg-surface p-4 text-center text-toned">
      {{ t('auth.errors.registrationClosed') }}
    </p>

    <p class="mt-6 text-center text-sm text-toned">
      {{ t('auth.haveAccount') }}
      <NuxtLink to="/login" class="font-medium text-primary underline-offset-2 hover:underline">
        {{ t('auth.signIn') }}
      </NuxtLink>
    </p>
  </div>
</template>
