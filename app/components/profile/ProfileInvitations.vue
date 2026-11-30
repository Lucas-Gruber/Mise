<script setup lang="ts">
interface InvitationInfo {
  id: string
  email: string | null
  role: 'admin' | 'user'
  maxUses: number
  useCount: number
  expiresAt: string
}

const { t, locale } = useI18n()
const toast = useToast()
const { copy, copied } = useClipboard()
const { data, refresh } = await useFetch<{ items: InvitationInfo[] }>('/api/v1/invitations', {
  default: () => ({ items: [] }),
})

const open = ref(false)
const form = reactive({ email: '', role: 'user' as 'admin' | 'user' })
const link = ref<string | null>(null)
const pending = ref(false)

async function create() {
  pending.value = true
  try {
    const res = await $fetch<{ url: string }>('/api/v1/invitations', {
      method: 'POST',
      body: { email: form.email.trim() || null, role: form.role },
    })
    link.value = res.url
    await refresh()
  } catch (e) {
    toast.add({ title: apiErrorMessage(e, t('auth.errors.generic')), color: 'error' })
  } finally {
    pending.value = false
  }
}

async function revoke(id: string) {
  await $fetch(`/api/v1/invitations/${id}`, { method: 'DELETE' })
  await refresh()
}

function close() {
  open.value = false
  link.value = null
  form.email = ''
  form.role = 'user'
}
const fmt = (iso: string) => new Date(iso).toLocaleDateString(locale.value, { dateStyle: 'medium' })
</script>

<template>
  <section aria-labelledby="invitations-heading" class="mt-8">
    <h2
      id="invitations-heading"
      class="px-1 pb-2 text-sm font-semibold tracking-wide text-muted uppercase"
    >
      {{ t('invitations.title') }}
    </h2>
    <div class="rounded-lg border border-default bg-surface p-4">
      <div class="flex items-center justify-between gap-3">
        <p class="text-sm text-toned">{{ t('invitations.hint') }}</p>
        <UButton size="sm" icon="i-lucide-user-plus" variant="outline" @click="open = true">
          {{ t('invitations.create') }}
        </UButton>
      </div>
      <ul v-if="data.items.length" class="mt-3 divide-y divide-(--ui-border-muted)">
        <li v-for="inv in data.items" :key="inv.id" class="flex items-center gap-3 py-2.5">
          <UIcon name="i-lucide-mail" class="size-5 shrink-0 text-primary" />
          <div class="min-w-0 flex-1">
            <p class="truncate font-medium text-highlighted">
              {{ inv.email ?? t('invitations.anyone') }}
            </p>
            <p class="text-xs text-muted">
              {{ t('invitations.validUntil', { date: fmt(inv.expiresAt) }) }}
              <template v-if="inv.role === 'admin'"> · {{ t('settings.admin') }}</template>
            </p>
          </div>
          <UButton size="sm" color="error" variant="ghost" @click="revoke(inv.id)">
            {{ t('integrations.revoke') }}
          </UButton>
        </li>
      </ul>
    </div>

    <AppSheet
      :open="open"
      :title="t('invitations.create')"
      @update:open="(o: boolean) => (o ? (open = true) : close())"
    >
      <div v-if="link" class="space-y-3">
        <p class="text-sm text-toned">{{ t('invitations.linkHint') }}</p>
        <div class="flex items-center gap-2">
          <code
            class="min-w-0 flex-1 rounded-md bg-muted px-3 py-2 font-mono text-sm break-all text-highlighted"
          >
            {{ link }}
          </code>
          <UButton
            color="neutral"
            variant="outline"
            :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
            :aria-label="t('integrations.copy')"
            @click="copy(link)"
          />
        </div>
        <UButton block @click="close">{{ t('common.close') }}</UButton>
      </div>
      <form v-else class="space-y-4" novalidate @submit.prevent="create">
        <UFormField :label="t('invitations.email')" :hint="t('invitations.emailHint')" name="email">
          <UInput v-model="form.email" type="email" size="xl" class="w-full" />
        </UFormField>
        <URadioGroup
          v-model="form.role"
          :legend="t('invitations.role')"
          :items="[
            { value: 'user', label: t('invitations.roleUser') },
            { value: 'admin', label: t('settings.admin') },
          ]"
        />
        <UButton type="submit" block size="lg" :loading="pending">
          {{ t('invitations.createLink') }}
        </UButton>
      </form>
    </AppSheet>
  </section>
</template>
