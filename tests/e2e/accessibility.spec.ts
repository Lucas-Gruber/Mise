import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { cinnamonRolls } from '../unit/recipe/fixtures'
import { waitForHydration } from './fixtures'

/**
 * Automated WCAG 2.2 AA checks (axe-core) on the main screens, in light and dark mode.
 * axe finds a large share of issues automatically; manual checks (screen reader flow,
 * focus order) remain necessary – see docs/DESIGN.md.
 */
test.use({ locale: 'de-DE' })

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function audit(page: Page, name: string) {
  await waitForHydration(page)
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  const summary = results.violations.map(
    (v) =>
      `${name}: ${v.id} (${v.impact}) – ${v.nodes.length}× ${v.nodes[0]?.target.join(' ')} — ${v.nodes[0]?.html.slice(0, 120)} ` +
      `→ ${(v.nodes[0]?.failureSummary ?? '').replace(/\s+/g, ' ').slice(0, 200)}`,
  )
  return summary
}

for (const scheme of ['light', 'dark'] as const) {
  test(`main screens have no WCAG 2.2 AA violations (${scheme})`, async ({ page, baseURL }) => {
    test.setTimeout(120_000)
    await page.emulateMedia({ colorScheme: scheme })
    const headers = { origin: new URL(baseURL!).origin }
    const book = await (
      await page.request.post('/api/v1/cookbooks', {
        headers,
        data: { title: `A11y ${scheme} ${Date.now()}` },
      })
    ).json()
    const { recipe } = await (
      await page.request.post('/api/v1/recipes', {
        headers,
        data: {
          recipe: { ...cinnamonRolls, title: `A11y Zimtschnecken ${scheme} ${Date.now()}` },
          options: { cookbookId: book.id, duplicatePolicy: 'create' },
        },
      })
    ).json()

    const pages: [string, string][] = [
      ['Start', '/'],
      ['Kochbücher', '/cookbooks'],
      ['Kochbuch', `/cookbooks/${book.id}`],
      ['Rezepte', '/recipes'],
      ['Rezept', `/recipes/${recipe.id}`],
      ['Kochmodus', `/recipes/${recipe.id}/cook`],
      ['Editor', `/recipes/${recipe.id}/edit`],
      ['Einkaufsliste', '/shopping'],
      ['Profil', '/profile'],
    ]
    const violations: string[] = []
    for (const [name, url] of pages) {
      await page.goto(url)
      violations.push(...(await audit(page, name)))
    }
    // Signed-out screen.
    const guest = await page
      .context()
      .browser()!
      .newContext({
        storageState: { cookies: [], origins: [] },
        locale: 'de-DE',
        colorScheme: scheme,
      })
    const login = await guest.newPage()
    await login.goto('/login')
    violations.push(...(await audit(login, 'Anmeldung')))
    await guest.close()

    expect(violations, violations.join('\n')).toEqual([])
  })
}
