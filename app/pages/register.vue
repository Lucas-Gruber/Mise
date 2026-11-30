<script setup lang="ts">
definePageMeta({ layout: 'auth' })

const { t } = useI18n()
const route = useRoute()
const { data: config } = await useAuthConfig()
useHead({ title: () => t('auth.createAccount') })

if (config.value?.setupRequired) await navigateTo('/setup')

const inviteToken = computed(() =>
  typeof route.query.invite === 'string' ? route.query.invite : undefined,
)
const { data: invitation } = await useFetch<{ valid: boolean; email?: string | null }>(
  '/api/v1/auth/invitation',
  { query: { token: inviteToken }, immediate: Boolean(inviteToken.value) },
)
const canRegister = computed(() =>
  inviteToken.value
    ? invitation.value?.valid === true && config.value?.registration !== 'closed'
    : config.value?.registration === 'open',
)
</script>

<template>
  <div>
    <h1 class="mb-2 text-center font-serif text-2xl font-semibold text-highlighted">
      {{ t('auth.createAccount') }}
    </h1>
    <p v-if="inviteToken && canRegister" class="mb-6 text-center text-toned">
      {{ t('auth.invited') }}
    </p>
    <div v-else class="mb-6" />

    <AuthRegisterForm
      v-if="canRegister"
      :submit-label="t('auth.createAccount')"
      :invitation-token="inviteToken"
      :email="invitation?.email"
    />
    <p v-else class="rounded-lg border border-default bg-surface p-4 text-center text-toned">
      {{ inviteToken ? t('auth.errors.invitationInvalid') : t('auth.errors.registrationClosed') }}
    </p>

    <p class="mt-6 text-center text-sm text-toned">
      {{ t('auth.haveAccount') }}
      <NuxtLink to="/login" class="font-medium text-primary underline-offset-2 hover:underline">
        {{ t('auth.signIn') }}
      </NuxtLink>
    </p>
  </div>
</template>
