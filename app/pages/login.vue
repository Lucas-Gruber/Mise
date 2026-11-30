<script setup lang="ts">
definePageMeta({ layout: 'auth' })

const { t } = useI18n()
const route = useRoute()
const { login } = useAuth()
const { data: config } = await useAuthConfig()

useHead({ title: () => t('auth.signIn') })

if (config.value?.setupRequired) await navigateTo('/setup')

const form = reactive({ identifier: '', password: '' })
usePrehydrationInput(form, 'form[data-form="login"]')
const error = ref<string | null>(null)
const pending = ref(false)
// Submitting before hydration would bypass client-side handling.
const hydrated = useMounted()

async function submit() {
  error.value = null
  pending.value = true
  try {
    await login({ ...form })
    const next = typeof route.query.next === 'string' && /^\/(?![/\\])/.test(route.query.next)
    await navigateTo(next ? (route.query.next as string) : '/')
  } catch (e) {
    const code = apiErrorCode(e)
    error.value =
      code === 'RATE_LIMITED'
        ? t('auth.errors.rateLimited')
        : code === 'INVALID_CREDENTIALS' || code === 'VALIDATION'
          ? t('auth.errors.invalidCredentials')
          : t('auth.errors.generic')
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <div>
    <h1 class="mb-6 text-center font-serif text-2xl font-semibold text-highlighted">
      {{ t('auth.welcomeBack') }}
    </h1>

    <form class="space-y-4" data-form="login" novalidate @submit.prevent="submit">
      <UFormField :label="t('auth.identifier')" name="identifier">
        <UInput
          v-model="form.identifier"
          autocomplete="username"
          autocapitalize="none"
          :spellcheck="false"
          required
          size="xl"
          class="w-full"
        />
      </UFormField>
      <UFormField :label="t('auth.password')" name="password">
        <UInput
          v-model="form.password"
          type="password"
          autocomplete="current-password"
          required
          size="xl"
          class="w-full"
        />
      </UFormField>

      <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>

      <UButton type="submit" block size="xl" :loading="pending" :disabled="!hydrated">{{
        t('auth.signIn')
      }}</UButton>
    </form>

    <p v-if="config?.registration === 'open'" class="mt-6 text-center text-sm text-toned">
      {{ t('auth.noAccount') }}
      <NuxtLink to="/register" class="font-medium text-primary underline-offset-2 hover:underline">
        {{ t('auth.createAccount') }}
      </NuxtLink>
    </p>
  </div>
</template>
