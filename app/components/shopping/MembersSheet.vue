<script setup lang="ts">
import type { ShoppingListSummary } from '#shared/schemas/shopping'

/** Share a shopping list with existing accounts (owner) or leave a shared list (editor). */
const props = defineProps<{ list: ShoppingListSummary }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ changed: []; left: [] }>()

const { t } = useI18n()
const toast = useToast()
const { user } = useAuth()

interface Member {
  userId: string
  displayName: string
  role: 'owner' | 'editor'
}
const members = ref<Member[]>([])
const loading = ref(false)
const base = computed(() => `/api/v1/shopping-lists/${props.list.id}/members`)

async function load() {
  loading.value = true
  try {
    members.value = (await $fetch<{ items: Member[] }>(base.value)).items
  } catch (e) {
    toast.add({ title: apiErrorMessage(e, t('auth.errors.generic')), color: 'error' })
  } finally {
    loading.value = false
  }
}
watch(open, (isOpen) => {
  if (isOpen) load()
})

const isOwner = computed(() => props.list.role === 'owner')
const identifier = ref('')
const pending = ref(false)
const error = ref<string | null>(null)

async function add() {
  if (!identifier.value.trim()) return
  pending.value = true
  error.value = null
  try {
    members.value = (
      await $fetch<{ items: Member[] }>(base.value, {
        method: 'POST',
        body: { identifier: identifier.value.trim() },
      })
    ).items
    identifier.value = ''
    emit('changed')
  } catch (e) {
    const code = apiErrorCode(e)
    error.value =
      code === 'NOT_FOUND'
        ? t('cookbooks.members.notFound')
        : code === 'CONFLICT'
          ? t('cookbooks.members.alreadyMember')
          : apiErrorMessage(e, t('auth.errors.generic'))
  } finally {
    pending.value = false
  }
}

async function remove(member: Member) {
  const self = member.userId === user.value?.id
  try {
    await $fetch(`${base.value}/${member.userId}`, { method: 'DELETE' })
    if (self) {
      open.value = false
      emit('left')
      return
    }
    members.value = members.value.filter((m) => m.userId !== member.userId)
    emit('changed')
  } catch (e) {
    toast.add({ title: apiErrorMessage(e, t('auth.errors.generic')), color: 'error' })
  }
}
</script>

<template>
  <AppSheet
    v-model:open="open"
    :title="t('shoppingList.sharing.title', { name: list.name })"
    :description="t('shoppingList.sharing.hint')"
  >
    <div class="space-y-6">
      <ul class="divide-y divide-default" :aria-busy="loading">
        <li v-for="member in members" :key="member.userId" class="flex items-center gap-3 py-3">
          <div
            class="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-subtle font-semibold text-primary"
            aria-hidden="true"
          >
            {{ member.displayName.slice(0, 1).toUpperCase() }}
          </div>
          <div class="min-w-0 flex-1">
            <p class="truncate font-medium text-highlighted">
              {{ member.displayName }}
              <span v-if="member.userId === user?.id" class="font-normal text-muted">
                ({{ t('cookbooks.members.you') }})
              </span>
            </p>
            <p class="text-sm text-toned">{{ t(`shoppingList.sharing.roles.${member.role}`) }}</p>
          </div>
          <UButton
            v-if="member.role !== 'owner' && (isOwner || member.userId === user?.id)"
            color="neutral"
            variant="ghost"
            icon="i-lucide-user-minus"
            :aria-label="
              member.userId === user?.id
                ? t('shoppingList.sharing.leave')
                : t('cookbooks.members.remove', { name: member.displayName })
            "
            @click="remove(member)"
          />
        </li>
      </ul>

      <form v-if="isOwner" class="space-y-3" novalidate @submit.prevent="add">
        <h3 class="font-medium text-highlighted">{{ t('shoppingList.sharing.add') }}</h3>
        <p class="text-sm text-toned">{{ t('shoppingList.sharing.addHint') }}</p>
        <UInput
          v-model="identifier"
          :aria-label="t('auth.identifier')"
          :placeholder="t('auth.identifier')"
          autocapitalize="none"
          :spellcheck="false"
          size="lg"
          class="w-full"
        />
        <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
        <UButton type="submit" block size="lg" icon="i-lucide-user-plus" :loading="pending">
          {{ t('shoppingList.sharing.submit') }}
        </UButton>
      </form>
    </div>
  </AppSheet>
</template>
