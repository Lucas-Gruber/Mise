<script setup lang="ts">
definePageMeta({ layout: 'auth' })

const { t } = useI18n()
const route = useRoute()
const { login } = useAuth()
const { data: config } = await useAuthConfig()

useHead({ title: () => t('auth.signIn') })

// First start: create the admin account locally – or via single sign-on when local sign-in is off.
if (config.value?.setupRequired && config.value.localAuthEnabled) await navigateTo('/setup')

const nextPath = computed(() =>
  typeof route.query.next === 'string' && /^\/(?![/\\])/.test(route.query.next)
    ? route.query.next
    : '/',
)
const ssoHref = computed(() => `/api/v1/auth/oidc/start?next=${encodeURIComponent(nextPath.value)}`)
const OIDC_ERRORS = [
  'unavailable',
  'invalid_state',
  'failed',
  'not_allowed',
  'no_account',
  'account_disabled',
] as const
const ssoError = computed(() => {
  const code = typeof route.query.error === 'string' ? route.query.error.replace(/^oidc_/, '') : ''
  return (OIDC_ERRORS as readonly string[]).includes(code) ? t(`auth.sso.errors.${code}`) : null
})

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

    <p v-if="ssoError" role="alert" class="mb-4 text-sm text-error">{{ ssoError }}</p>

    <template v-if="config?.oidc.enabled">
      <UButton
        :to="ssoHref"
        external
        block
        size="xl"
        icon="i-lucide-key-round"
        :variant="config.localAuthEnabled ? 'outline' : 'solid'"
        :color="config.localAuthEnabled ? 'neutral' : 'primary'"
      >
        {{ t('auth.sso.signIn', { provider: config.oidc.providerName }) }}
      </UButton>
      <div v-if="config.localAuthEnabled" class="my-6 flex items-center gap-3 text-sm text-muted">
        <span class="h-px flex-1 bg-(--ui-border)" />
        {{ t('auth.sso.or') }}
        <span class="h-px flex-1 bg-(--ui-border)" />
      </div>
    </template>

    <form
      v-if="config?.localAuthEnabled !== false"
      class="space-y-4"
      data-form="login"
      novalidate
      @submit.prevent="submit"
    >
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
