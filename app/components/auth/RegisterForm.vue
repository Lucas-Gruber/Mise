<script setup lang="ts">
import { PASSWORD_MIN } from '#shared/schemas/auth'

const props = defineProps<{
  submitLabel: string
  invitationToken?: string
  email?: string | null
}>()

const { t } = useI18n()
const { register } = useAuth()

const form = reactive({ displayName: '', email: props.email ?? '', password: '' })
usePrehydrationInput(form, 'form[data-form="register"]')
const error = ref<string | null>(null)
const pending = ref(false)
// Submitting before hydration would bypass client-side handling.
const hydrated = useMounted()

const passwordTooShort = computed(
  () => form.password.length > 0 && form.password.length < PASSWORD_MIN,
)

async function submit() {
  error.value = null
  if (form.password.length < PASSWORD_MIN) {
    error.value = t('auth.errors.passwordTooShort', { min: PASSWORD_MIN })
    return
  }
  pending.value = true
  try {
    await register({
      ...form,
      ...(props.invitationToken ? { invitationToken: props.invitationToken } : {}),
    })
    await navigateTo('/')
  } catch (e) {
    const code = apiErrorCode(e)
    error.value =
      code === 'CONFLICT'
        ? t('auth.errors.taken')
        : code === 'REGISTRATION_CLOSED'
          ? t('auth.errors.registrationClosed')
          : code === 'VALIDATION'
            ? t('auth.errors.invalidInput')
            : apiErrorMessage(e, t('auth.errors.generic'))
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <form class="space-y-4" data-form="register" novalidate @submit.prevent="submit">
    <UFormField :label="t('auth.displayName')" name="displayName">
      <UInput v-model="form.displayName" autocomplete="name" required size="xl" class="w-full" />
    </UFormField>
    <UFormField :label="t('auth.email')" name="email">
      <UInput
        v-model="form.email"
        type="email"
        autocomplete="email"
        autocapitalize="none"
        :spellcheck="false"
        required
        size="xl"
        class="w-full"
      />
    </UFormField>
    <UFormField
      :label="t('auth.password')"
      name="password"
      :hint="t('auth.passwordHint', { min: PASSWORD_MIN })"
      :error="passwordTooShort ? t('auth.errors.passwordTooShort', { min: PASSWORD_MIN }) : false"
    >
      <UInput
        v-model="form.password"
        type="password"
        autocomplete="new-password"
        required
        size="xl"
        class="w-full"
      />
    </UFormField>

    <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>

    <UButton type="submit" block size="xl" :loading="pending" :disabled="!hydrated">{{
      props.submitLabel
    }}</UButton>
  </form>
</template>
