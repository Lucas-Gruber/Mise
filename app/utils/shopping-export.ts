import { formatQuantity, scaleQuantity } from '#shared/quantity'
import type { ShoppingItem } from '#shared/schemas/shopping'
import { SHOPPING_CATEGORIES } from '#shared/shopping/categories'

/**
 * Plain-text export of the open items, one per line ("Mehl (1,4 kg)"), sorted by aisle.
 * Pasting it into apps like Bring! or a note creates one entry per line, so there are no
 * headings or bullets.
 */
export function shoppingListText(items: readonly ShoppingItem[], locale: 'de' | 'en'): string {
  const order = [...SHOPPING_CATEGORIES] as string[]
  const rank = (c: string | null) => {
    const i = order.indexOf(c ?? 'other')
    return i < 0 ? order.length : i
  }
  return items
    .filter((i) => !i.checked && !i.deleted)
    .slice()
    .sort((a, b) => rank(a.category) - rank(b.category) || a.sortKey.localeCompare(b.sortKey))
    .map((i) => {
      if (!i.quantity) return i.name
      const q = formatQuantity(scaleQuantity(i.quantity, 1), { locale })
      const amount = [q.amount, q.unit].filter(Boolean).join(' ')
      return amount ? `${i.name} (${amount})` : i.name
    })
    .join('\n')
}
