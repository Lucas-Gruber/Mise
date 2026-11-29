import { describe, expect, it } from 'vitest'
import {
  canChangeCookbookVisibility,
  canDeleteCookbook,
  canEditCookbook,
  canLeaveCookbook,
  canManageCookbookMembers,
  canViewCookbook,
  type CookbookAccess,
} from '../../../server/permissions/cookbook'

const access = (
  role: CookbookAccess['role'],
  visibility: CookbookAccess['visibility'] = 'members',
): CookbookAccess => ({ cookbookId: 'c', ownerId: 'o', role, visibility })

describe('cookbook permission matrix', () => {
  const cases = [
    // role, view, edit, members, visibility, delete, leave
    ['owner', true, true, true, true, true, false],
    ['editor', true, true, false, false, false, true],
    ['viewer', true, false, false, false, false, true],
    [null, false, false, false, false, false, false],
  ] as const

  it.each(cases)('%s', (role, view, edit, members, visibility, del, leave) => {
    const a = access(role)
    expect(canViewCookbook(a)).toBe(view)
    expect(canEditCookbook(a)).toBe(edit)
    expect(canManageCookbookMembers(a)).toBe(members)
    expect(canChangeCookbookVisibility(a)).toBe(visibility)
    expect(canDeleteCookbook(a)).toBe(del)
    expect(canLeaveCookbook(a)).toBe(leave)
  })

  it('instance-visible cookbooks are readable but not editable by non-members', () => {
    const a = access(null, 'instance')
    expect(canViewCookbook(a)).toBe(true)
    expect(canEditCookbook(a)).toBe(false)
  })
})
