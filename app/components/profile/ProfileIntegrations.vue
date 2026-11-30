<script setup lang="ts">
import { TOKEN_SCOPES } from '#shared/schemas/tokens'

interface TokenInfo {
  id: string
  name: string
  tokenPrefix: string
  scopes: string[]
  expiresAt: string | null
  lastUsedAt: string | null
  createdAt: string
}
interface ClientInfo {
  grantId: string
  clientName: string
  scopes: string[]
  createdAt: string
  lastUsedAt: string | null
}

const { t, locale } = useI18n()
const toast = useToast()
const requestUrl = useRequestURL()
const mcpUrl = computed(() => `${requestUrl.origin}/mcp`)

const { data: tokens, refresh: refreshTokens } = await useFetch<{ items: TokenInfo[] }>(
  '/api/v1/tokens',
  { default: () => ({ items: [] }) },
)
const { data: clients, refresh: refreshClients } = await useFetch<{ items: ClientInfo[] }>(
  '/api/v1/oauth/clients',
  { default: () => ({ items: [] }) },
)

const { copy, copied } = useClipboard()
const createOpen = ref(false)
const form = reactive({ name: '', access: 'write' as 'read' | 'write' })
const created = ref<string | null>(null)
const pending = ref(false)

const READ_SCOPES = ['recipes:read', 'cookbooks:read', 'profile:read'] as const

async function createToken() {
  if (!form.name.trim()) return
  pending.value = true
  try {
    const res = await $fetch<{ token: string }>('/api/v1/tokens', {
      method: 'POST',
      body: {
        name: form.name,
        scopes: form.access === 'write' ? TOKEN_SCOPES : READ_SCOPES,
      },
    })
    created.value = res.token
    form.name = ''
    await refreshTokens()
  } catch (e) {
    toast.add({ title: apiErrorMessage(e, t('auth.errors.generic')), color: 'error' })
  } finally {
    pending.value = false
  }
}

async function revokeToken(id: string) {
  await $fetch(`/api/v1/tokens/${id}`, { method: 'DELETE' })
  await refreshTokens()
  toast.add({ title: t('integrations.revoked'), color: 'success', icon: 'i-lucide-check' })
}

async function revokeClient(id: string) {
  await $fetch(`/api/v1/oauth/clients/${id}`, { method: 'DELETE' })
  await refreshClients()
  toast.add({ title: t('integrations.revoked'), color: 'success', icon: 'i-lucide-check' })
}

function closeCreate() {
  createOpen.value = false
  created.value = null
}
const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(locale.value, { dateStyle: 'medium' }) : '–'
</script>

<template>
  <section aria-labelledby="integrations-heading" class="mt-8">
    <h2
      id="integrations-heading"
      class="px-1 pb-2 text-sm font-semibold tracking-wide text-muted uppercase"
    >
      {{ t('integrations.title') }}
    </h2>
    <div class="divide-y divide-default rounded-lg border border-default bg-surface">
      <div class="p-4">
        <p class="font-medium text-highlighted">{{ t('integrations.mcpTitle') }}</p>
        <p class="mt-1 text-sm text-toned">{{ t('integrations.mcpHint') }}</p>
        <div class="mt-3 flex items-center gap-2">
          <code
            class="min-w-0 flex-1 truncate rounded-md bg-muted px-3 py-2 font-mono text-sm text-highlighted"
          >
            {{ mcpUrl }}
          </code>
          <UButton
            color="neutral"
            variant="outline"
            :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
            :aria-label="t('integrations.copy')"
            @click="copy(mcpUrl)"
          />
        </div>
      </div>

      <div class="p-4">
        <p class="font-medium text-highlighted">{{ t('integrations.connectedApps') }}</p>
        <p v-if="!clients.items.length" class="mt-1 text-sm text-toned">
          {{ t('integrations.noApps') }}
        </p>
        <ul v-else class="mt-2 divide-y divide-(--ui-border-muted)">
          <li v-for="c in clients.items" :key="c.grantId" class="flex items-center gap-3 py-2.5">
            <UIcon name="i-lucide-plug" class="size-5 shrink-0 text-primary" />
            <div class="min-w-0 flex-1">
              <p class="truncate font-medium text-highlighted">{{ c.clientName }}</p>
              <p class="text-xs text-muted">
                {{ t('integrations.connectedSince', { date: fmt(c.createdAt) }) }} ·
                {{ t('integrations.lastUsed', { date: fmt(c.lastUsedAt) }) }}
              </p>
            </div>
            <UButton size="sm" color="error" variant="ghost" @click="revokeClient(c.grantId)">
              {{ t('integrations.revoke') }}
            </UButton>
          </li>
        </ul>
      </div>

      <div class="p-4">
        <div class="flex items-center justify-between gap-3">
          <div>
            <p class="font-medium text-highlighted">{{ t('integrations.tokens') }}</p>
            <p class="mt-1 text-sm text-toned">
              {{ t('integrations.tokensHint') }}
              <a
                href="/api/v1/openapi.json"
                target="_blank"
                rel="noopener"
                class="font-medium text-primary underline-offset-2 hover:underline"
              >
                {{ t('integrations.apiDocs') }}
              </a>
            </p>
          </div>
          <UButton size="sm" icon="i-lucide-plus" variant="outline" @click="createOpen = true">
            {{ t('integrations.newToken') }}
          </UButton>
        </div>
        <ul v-if="tokens.items.length" class="mt-2 divide-y divide-(--ui-border-muted)">
          <li v-for="tok in tokens.items" :key="tok.id" class="flex items-center gap-3 py-2.5">
            <UIcon name="i-lucide-key-round" class="size-5 shrink-0 text-primary" />
            <div class="min-w-0 flex-1">
              <p class="truncate font-medium text-highlighted">{{ tok.name }}</p>
              <p class="truncate font-mono text-xs text-muted">{{ tok.tokenPrefix }}…</p>
              <p class="text-xs text-muted">
                {{ t('integrations.lastUsed', { date: fmt(tok.lastUsedAt) }) }}
              </p>
            </div>
            <UButton size="sm" color="error" variant="ghost" @click="revokeToken(tok.id)">
              {{ t('integrations.revoke') }}
            </UButton>
          </li>
        </ul>
      </div>
    </div>

    <AppSheet
      :open="createOpen"
      :title="t('integrations.newToken')"
      @update:open="(o: boolean) => (o ? (createOpen = true) : closeCreate())"
    >
      <div v-if="created" class="space-y-3">
        <p class="text-sm text-toned">{{ t('integrations.copyOnce') }}</p>
        <div class="flex items-center gap-2">
          <code
            class="min-w-0 flex-1 rounded-md bg-muted px-3 py-2 font-mono text-sm break-all text-highlighted"
          >
            {{ created }}
          </code>
          <UButton
            color="neutral"
            variant="outline"
            :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
            :aria-label="t('integrations.copy')"
            @click="copy(created)"
          />
        </div>
        <UButton block @click="closeCreate">{{ t('common.close') }}</UButton>
      </div>
      <form v-else class="space-y-4" novalidate @submit.prevent="createToken">
        <UFormField :label="t('integrations.tokenName')" name="name">
          <UInput
            v-model="form.name"
            :placeholder="t('integrations.tokenNamePlaceholder')"
            size="xl"
            class="w-full"
          />
        </UFormField>
        <URadioGroup
          v-model="form.access"
          :legend="t('integrations.access')"
          :items="[
            { value: 'write', label: t('integrations.accessWrite') },
            { value: 'read', label: t('integrations.accessRead') },
          ]"
        />
        <UButton type="submit" block size="lg" :loading="pending" :disabled="!form.name.trim()">
          {{ t('integrations.create') }}
        </UButton>
      </form>
    </AppSheet>
  </section>
</template>
