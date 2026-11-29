<script setup lang="ts">
import type { CookbookDetail } from '#shared/schemas/cookbook'

const props = defineProps<{ cookbook: CookbookDetail }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ changed: []; left: [] }>()

const { t } = useI18n()
const toast = useToast()
const { user } = useAuth()
const { data, refresh, status } = useCookbookMembers(() => props.cookbook.id)

watch(open, (isOpen) => {
  if (isOpen) refresh()
})

const canManage = computed(() => props.cookbook.permissions.manageMembers)
const invite = reactive({ identifier: '', role: 'editor' as 'editor' | 'viewer' })
const pending = ref(false)
const error = ref<string | null>(null)

const roleOptions = computed(() => [
  { value: 'editor', label: t('cookbooks.roles.editor') },
  { value: 'viewer', label: t('cookbooks.roles.viewer') },
])

async function add() {
  if (!invite.identifier.trim()) return
  pending.value = true
  error.value = null
  try {
    await cookbookApi.addMember(props.cookbook.id, { ...invite })
    invite.identifier = ''
    await refresh()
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

async function changeRole(userId: string, role: 'editor' | 'viewer') {
  try {
    await cookbookApi.updateMember(props.cookbook.id, userId, role)
    await refresh()
  } catch (e) {
    toast.add({ title: apiErrorMessage(e, t('auth.errors.generic')), color: 'error' })
  }
}

async function remove(userId: string) {
  const self = userId === user.value?.id
  try {
    await cookbookApi.removeMember(props.cookbook.id, userId)
    if (self) {
      open.value = false
      emit('left')
      return
    }
    await refresh()
    emit('changed')
  } catch (e) {
    toast.add({ title: apiErrorMessage(e, t('auth.errors.generic')), color: 'error' })
  }
}
</script>

<template>
  <AppSheet v-model:open="open" :title="t('cookbooks.members.title')">
    <div class="space-y-6">
      <ul class="divide-y divide-default" :aria-busy="status === 'pending'">
        <li v-for="member in data.items" :key="member.userId" class="flex items-center gap-3 py-3">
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
            <p class="text-sm text-toned">{{ t(`cookbooks.roles.${member.role}`) }}</p>
          </div>
          <template v-if="member.role !== 'owner'">
            <USelect
              v-if="canManage"
              :model-value="member.role"
              :items="roleOptions"
              :aria-label="t('cookbooks.members.roleFor', { name: member.displayName })"
              class="w-32"
              @update:model-value="(role) => changeRole(member.userId, role as 'editor' | 'viewer')"
            />
            <UButton
              v-if="canManage || member.userId === user?.id"
              color="neutral"
              variant="ghost"
              icon="i-lucide-user-minus"
              :aria-label="
                member.userId === user?.id
                  ? t('cookbooks.members.leave')
                  : t('cookbooks.members.remove', { name: member.displayName })
              "
              @click="remove(member.userId)"
            />
          </template>
        </li>
      </ul>

      <form v-if="canManage" class="space-y-3" novalidate @submit.prevent="add">
        <h3 class="font-medium text-highlighted">{{ t('cookbooks.members.add') }}</h3>
        <p class="text-sm text-toned">{{ t('cookbooks.members.addHint') }}</p>
        <div class="flex gap-2">
          <UInput
            v-model="invite.identifier"
            :aria-label="t('auth.identifier')"
            :placeholder="t('auth.identifier')"
            autocapitalize="none"
            :spellcheck="false"
            size="lg"
            class="min-w-0 flex-1"
          />
          <USelect
            v-model="invite.role"
            :items="roleOptions"
            :aria-label="t('cookbooks.members.role')"
            size="lg"
            class="w-32"
          />
        </div>
        <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
        <UButton type="submit" block size="lg" icon="i-lucide-user-plus" :loading="pending">
          {{ t('cookbooks.members.share') }}
        </UButton>
      </form>
    </div>
  </AppSheet>
</template>
