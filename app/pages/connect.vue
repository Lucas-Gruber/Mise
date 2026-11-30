<script setup lang="ts">
definePageMeta({ layout: 'auth' })

const { t } = useI18n()
const route = useRoute()
const { user } = useAuth()
useHead({ title: () => t('connect.title') })

const params = computed(() => {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(route.query)) if (typeof v === 'string') out[k] = v
  return out
})

type Info =
  | { ok: true; client: { name: string; uri: string | null }; scopes: string[] }
  | { ok: false; error: string; description: string }
const { data: info } = await useFetch<Info>('/api/v1/oauth/authorize-info', { query: params })

const pending = ref<'approve' | 'deny' | null>(null)
const error = ref<string | null>(null)

async function decide(approve: boolean) {
  pending.value = approve ? 'approve' : 'deny'
  error.value = null
  try {
    const { redirectTo } = await $fetch<{ redirectTo: string }>('/api/v1/oauth/authorize', {
      method: 'POST',
      body: { approve, params: params.value },
    })
    // Leaves the app: the client receives the authorization code (or the denial).
    window.location.assign(redirectTo)
  } catch (e) {
    error.value = apiErrorMessage(e, t('auth.errors.generic'))
    pending.value = null
  }
}
</script>

<template>
  <div>
    <template v-if="info?.ok">
      <h1 class="mb-2 text-center font-serif text-2xl font-semibold text-highlighted">
        {{ t('connect.heading', { client: info.client.name }) }}
      </h1>
      <p class="mb-6 text-center text-toned">
        {{ t('connect.intro', { name: user?.displayName ?? '' }) }}
      </p>

      <div class="mb-6 rounded-lg border border-default bg-surface p-4">
        <p class="mb-3 text-sm font-medium text-highlighted">{{ t('connect.permissions') }}</p>
        <ul class="space-y-2">
          <li
            v-for="scope in info.scopes"
            :key="scope"
            class="flex items-start gap-2 text-sm text-toned"
          >
            <UIcon name="i-lucide-check" class="mt-0.5 size-4 shrink-0 text-primary" />
            {{ t(`connect.scopes.${scope.replace(':', '_')}`) }}
          </li>
        </ul>
      </div>
      <p class="mb-6 text-sm text-muted">{{ t('connect.revokeHint') }}</p>

      <p v-if="error" role="alert" class="mb-4 text-sm text-error">{{ error }}</p>
      <div class="flex gap-2">
        <UButton
          color="neutral"
          variant="outline"
          size="xl"
          class="flex-1 justify-center"
          :loading="pending === 'deny'"
          :disabled="pending !== null"
          @click="decide(false)"
        >
          {{ t('connect.deny') }}
        </UButton>
        <UButton
          size="xl"
          class="flex-1 justify-center"
          :loading="pending === 'approve'"
          :disabled="pending !== null"
          @click="decide(true)"
        >
          {{ t('connect.allow') }}
        </UButton>
      </div>
    </template>

    <div v-else class="rounded-lg border border-default bg-surface p-5 text-center">
      <UIcon name="i-lucide-shield-alert" class="mb-2 size-8 text-error" />
      <h1 class="mb-1 font-semibold text-highlighted">{{ t('connect.invalidTitle') }}</h1>
      <p class="text-sm text-toned">
        {{ info && !info.ok ? info.description : t('auth.errors.generic') }}
      </p>
    </div>
  </div>
</template>
