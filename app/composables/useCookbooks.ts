import type {
  AddMemberInput,
  CookbookDetail,
  CookbookInput,
  CookbookMember,
  CookbookPatch,
  CookbookSummary,
} from '#shared/schemas/cookbook'

export function useCookbookList() {
  return useFetch<{ items: CookbookSummary[] }>('/api/v1/cookbooks', {
    key: 'cookbooks',
    default: () => ({ items: [] }),
  })
}

export function useCookbook(id: MaybeRefOrGetter<string>) {
  return useFetch<CookbookDetail>(() => `/api/v1/cookbooks/${toValue(id)}`, {
    key: `cookbook:${toValue(id)}`,
  })
}

export function useCookbookMembers(id: MaybeRefOrGetter<string>) {
  return useFetch<{ items: CookbookMember[] }>(() => `/api/v1/cookbooks/${toValue(id)}/members`, {
    key: `cookbook-members:${toValue(id)}`,
    default: () => ({ items: [] }),
    lazy: true,
  })
}

/** Write operations; callers refresh the affected lists afterwards. */
export const cookbookApi = {
  create: (input: CookbookInput) =>
    $fetch<CookbookDetail>('/api/v1/cookbooks', { method: 'POST', body: input }),
  update: (id: string, patch: CookbookPatch) =>
    $fetch<CookbookDetail>(`/api/v1/cookbooks/${id}`, { method: 'PATCH', body: patch }),
  remove: (id: string) => $fetch(`/api/v1/cookbooks/${id}`, { method: 'DELETE' }),
  addMember: (id: string, input: AddMemberInput) =>
    $fetch<{ items: CookbookMember[] }>(`/api/v1/cookbooks/${id}/members`, {
      method: 'POST',
      body: input,
    }),
  updateMember: (id: string, userId: string, role: 'editor' | 'viewer') =>
    $fetch<{ items: CookbookMember[] }>(`/api/v1/cookbooks/${id}/members/${userId}`, {
      method: 'PATCH',
      body: { role },
    }),
  removeMember: (id: string, userId: string) =>
    $fetch(`/api/v1/cookbooks/${id}/members/${userId}`, { method: 'DELETE' }),
}
