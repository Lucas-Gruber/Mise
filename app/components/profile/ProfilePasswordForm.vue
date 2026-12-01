<script setup lang="ts">
import { PASSWORD_MIN } from '#shared/schemas/auth'

/** Change the own password. After success all other sessions are signed out. */
const props = defineProps<{ formId: string }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const { user, refresh } = useAuth()

const form = reactive({ currentPassword: '', newPassword: '', confirmPassword: '' })
// Keeps what a password manager filled in before the app hydrated.
usePrehydrationInput(form, `form#${props.formId}`)
const error = ref<string | null>(null)
const pending = ref(false)
const hydrated = useMounted()

async function submit() {
  error.value = null
  if (form.newPassword.length < PASSWORD_MIN) {
    error.value = t('auth.errors.passwordTooShort', { min: PASSWORD_MIN })
    return
  }
  if (form.newPassword !== form.confirmPassword) {
    error.value = t('password.mismatch')
    return
  }
  if (form.newPassword === form.currentPassword) {
    error.value = t('password.sameAsCurrent')
    return
  }
  pending.value = true
  try {
    await $fetch('/api/v1/auth/password', {
      method: 'POST',
      body: { currentPassword: form.currentPassword, newPassword: form.newPassword },
    })
    form.currentPassword = form.newPassword = form.confirmPassword = ''
    // Emit first: refreshing the session may unmount this form (forced-change banner).
    emit('changed')
    await refresh()
  } catch (e) {
    const code = apiErrorCode(e)
    error.value =
      code === 'INVALID_CREDENTIALS'
        ? t('password.wrongCurrent')
        : code === 'RATE_LIMITED'
          ? t('auth.errors.rateLimited')
          : t('auth.errors.generic')
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <form :id="props.formId" class="space-y-4" novalidate @submit.prevent="submit">
    <!-- Lets password managers associate the new password with the account. -->
    <input
      type="text"
      autocomplete="username"
      :value="user?.email ?? user?.username ?? ''"
      readonly
      class="hidden"
      aria-hidden="true"
      tabindex="-1"
    />
    <UFormField :label="t('password.current')" name="currentPassword">
      <UInput
        v-model="form.currentPassword"
        type="password"
        autocomplete="current-password"
        required
        size="xl"
        class="w-full"
      />
    </UFormField>
    <UFormField
      :label="t('password.new')"
      :hint="t('auth.passwordHint', { min: PASSWORD_MIN })"
      name="newPassword"
    >
      <UInput
        v-model="form.newPassword"
        type="password"
        autocomplete="new-password"
        required
        :minlength="PASSWORD_MIN"
        size="xl"
        class="w-full"
      />
    </UFormField>
    <UFormField :label="t('password.confirm')" name="confirmPassword">
      <UInput
        v-model="form.confirmPassword"
        type="password"
        autocomplete="new-password"
        required
        size="xl"
        class="w-full"
      />
    </UFormField>
    <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
    <UButton type="submit" block size="xl" :loading="pending" :disabled="!hydrated">
      {{ t('password.submit') }}
    </UButton>
  </form>
</template>
