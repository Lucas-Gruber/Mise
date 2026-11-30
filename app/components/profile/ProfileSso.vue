<script setup lang="ts">
/** Linked single sign-on identities: link another one, unlink (never the last sign-in method). */
const { t, locale } = useI18n()
const toast = useToast()
const route = useRoute()
const { data: config } = await useAuthConfig()

interface Identity {
  id: string
  provider: string
  email: string | null
  createdAt: string
  lastUsedAt: string | null
}
const { data, refresh } = await useFetch<{ items: Identity[] }>('/api/v1/auth/identities', {
  key: 'auth-identities',
  default: () => ({ items: [] }),
})
const provider = computed(() => config.value?.oidc.providerName ?? 'SSO')

onMounted(() => {
  const code = route.query.oidcError
  if (typeof code === 'string') {
    toast.add({ title: t(`auth.sso.errors.${code}`, t('auth.errors.generic')), color: 'error' })
  }
})

const date = (iso: string) => new Date(iso).toLocaleDateString(locale.value)

async function unlink(identity: Identity) {
  try {
    await $fetch(`/api/v1/auth/identities/${identity.id}`, { method: 'DELETE' })
    toast.add({ title: t('auth.sso.unlinked'), icon: 'i-lucide-check' })
    await refresh()
  } catch (e) {
    toast.add({
      title:
        apiErrorCode(e) === 'CONFLICT'
          ? t('auth.sso.lastMethod')
          : apiErrorMessage(e, t('auth.errors.generic')),
      color: 'error',
    })
  }
}
</script>

<template>
  <section
    v-if="config?.oidc.enabled || data.items.length"
    aria-labelledby="sso-heading"
    class="mb-8"
  >
    <h2 id="sso-heading" class="px-1 pb-2 text-sm font-semibold tracking-wide text-muted uppercase">
      {{ t('auth.sso.linked') }}
    </h2>
    <div class="rounded-lg border border-default bg-surface p-4">
      <ul v-if="data.items.length" class="mb-3 divide-y divide-default">
        <li v-for="identity in data.items" :key="identity.id" class="flex items-center gap-3 py-2">
          <UIcon name="i-lucide-key-round" class="size-5 shrink-0 text-muted" />
          <div class="min-w-0 flex-1">
            <p class="truncate font-medium text-highlighted">{{ identity.email ?? provider }}</p>
            <p class="text-sm text-toned">
              {{ t('auth.sso.linkedSince', { date: date(identity.createdAt) }) }}
            </p>
          </div>
          <UButton
            variant="ghost"
            color="neutral"
            size="sm"
            :aria-label="t('auth.sso.unlinkFor', { provider })"
            @click="unlink(identity)"
          >
            {{ t('auth.sso.unlink') }}
          </UButton>
        </li>
      </ul>
      <p v-else class="mb-3 text-sm text-toned">
        {{ t('auth.sso.linkedHint', { provider }) }}
      </p>
      <UButton
        v-if="config?.oidc.enabled && !data.items.length"
        to="/api/v1/auth/oidc/link"
        external
        variant="outline"
        icon="i-lucide-link"
      >
        {{ t('auth.sso.link', { provider }) }}
      </UButton>
    </div>
  </section>
</template>
