import { describe, expect, it } from 'vitest'
import {
  canDeleteRecipe,
  canEditRecipe,
  canViewRecipe,
  type RecipeAccess,
} from '../../../server/permissions/recipe'

const base: RecipeAccess = {
  recipeId: 'r',
  ownerId: 'o',
  status: 'published',
  deleted: false,
  bestCookbookRole: null,
  instanceVisible: false,
  isOwner: false,
}

describe('recipe permission matrix', () => {
  const cases: Array<[string, Partial<RecipeAccess>, boolean, boolean, boolean]> = [
    // label, access, view, edit, delete
    ['owner', { isOwner: true }, true, true, true],
    ['owner of draft', { isOwner: true, status: 'draft' }, true, true, true],
    ['cookbook owner', { bestCookbookRole: 'owner' }, true, true, false],
    ['cookbook editor', { bestCookbookRole: 'editor' }, true, true, false],
    ['cookbook editor, draft', { bestCookbookRole: 'editor', status: 'draft' }, true, true, false],
    ['cookbook viewer', { bestCookbookRole: 'viewer' }, true, false, false],
    [
      'cookbook viewer, draft',
      { bestCookbookRole: 'viewer', status: 'draft' },
      false,
      false,
      false,
    ],
    ['instance-visible', { instanceVisible: true }, true, false, false],
    ['instance-visible draft', { instanceVisible: true, status: 'draft' }, false, false, false],
    ['stranger', {}, false, false, false],
    ['deleted (owner)', { isOwner: true, deleted: true }, false, false, false],
  ]

  it.each(cases)('%s', (_label, patch, view, edit, del) => {
    const a = { ...base, ...patch }
    expect(canViewRecipe(a)).toBe(view)
    expect(canEditRecipe(a)).toBe(edit)
    expect(canDeleteRecipe(a)).toBe(del)
  })
})
