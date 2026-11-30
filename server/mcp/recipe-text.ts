import { formatQuantity, scaleQuantity } from '#shared/quantity'
import type { RecipeDocument } from '#shared/schemas/recipe'

/** Plain-text rendering of a recipe for clients that only read text (e.g. ChatGPT `fetch`). */
export function recipeToText(doc: RecipeDocument): string {
  const lines: string[] = [`# ${doc.title}`]
  if (doc.description) lines.push('', doc.description)
  if (doc.yield) {
    const unit =
      doc.yield.unit === 'servings'
        ? 'Portionen'
        : doc.yield.unit === 'pieces'
          ? 'Stück'
          : (doc.yield.label ?? '')
    lines.push('', `Menge: ${doc.yield.amount} ${unit}`.trim())
  }
  if (doc.totalTimeMinutes) lines.push(`Gesamtzeit: ${doc.totalTimeMinutes} min`)

  const groups = doc.ingredientGroups ?? []
  if (groups.some((g) => g.ingredients.length)) {
    lines.push('', '## Zutaten')
    for (const group of groups) {
      if (group.title) lines.push('', `### ${group.title}`)
      for (const i of group.ingredients) {
        const q = formatQuantity(scaleQuantity(i.quantity, 1), { locale: 'de' })
        const amount = [q.amount, q.unit].filter(Boolean).join(' ')
        const extra = [i.preparation, i.note, i.optional ? 'optional' : '']
          .filter(Boolean)
          .join(', ')
        lines.push(`- ${[amount, i.name].filter(Boolean).join(' ')}${extra ? ` (${extra})` : ''}`)
      }
    }
  }

  const sections = doc.phases?.length
    ? doc.phases.map((p) => ({ title: p.title, steps: p.steps }))
    : [{ title: undefined as string | undefined, steps: doc.steps ?? [] }]
  if (sections.some((s) => s.steps.length)) {
    lines.push('', '## Zubereitung')
    let n = 0
    for (const section of sections) {
      if (section.title) lines.push('', `### ${section.title}`)
      for (const step of section.steps) {
        n++
        lines.push(`${n}. ${step.title ? `**${step.title}:** ` : ''}${step.body}`)
      }
    }
  }
  if (doc.source?.url || doc.source?.name) {
    lines.push('', `Quelle: ${[doc.source.name, doc.source.url].filter(Boolean).join(' – ')}`)
  }
  return lines.join('\n')
}
