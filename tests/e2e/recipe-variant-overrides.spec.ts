import { expect, test, type Page } from '@playwright/test'
import { waitForHydration } from './fixtures'

test.use({ locale: 'de-DE' })

const stepCard = (page: Page, n: number) =>
  page
    .locator('li[id^="editor-"]')
    .filter({ has: page.getByLabel(`Anleitung für Schritt ${n}`, { exact: true }) })

test('step overrides per variant: edit, save, view and cook', async ({ page }) => {
  const title = `Zwiebelsuppe ${test.info().project.name}-${Date.now()}`

  await page.goto('/recipes/new')
  await waitForHydration(page)
  await page.getByLabel('Titel', { exact: true }).fill(title)

  await page.getByLabel('Anleitung für Schritt 1').fill('Zwiebel fein würfeln.')
  await page.getByRole('button', { name: 'Schritt hinzufügen' }).click()
  await page.getByLabel('Anleitung für Schritt 2').fill('Topf auf dem Herd erhitzen.')
  await page.getByRole('button', { name: 'Schritt hinzufügen' }).click()
  await page.getByLabel('Anleitung für Schritt 3').fill('Suppe servieren.')

  // Without variants there is nothing to deviate from.
  await expect(page.getByRole('button', { name: /Abweichungen je Variante/ })).toHaveCount(0)

  // Variants "Klassisch" (base) and "Thermomix".
  const variants = page.locator('#editor-variants')
  await variants.getByRole('button', { name: 'Variante hinzufügen' }).click()
  await variants.getByLabel('Bezeichnung').nth(0).fill('Klassisch')
  await variants.getByRole('button', { name: 'Variante hinzufügen' }).click()
  await variants.getByLabel('Bezeichnung').nth(1).fill('Thermomix')

  // Step 1: other title, text and Thermomix settings.
  const first = stepCard(page, 1)
  await first.getByRole('button', { name: /Abweichungen je Variante/ }).click()
  await first.getByRole('switch', { name: 'Abweichung für Thermomix' }).click()
  await first.getByLabel('Anderer Titel').fill('Zerkleinern')
  await first
    .getByLabel('Anleitung für Thermomix in Schritt 1')
    .fill('Zwiebel in den Mixtopf geben und zerkleinern.')
  await first.getByRole('switch', { name: 'Eigene Einstellungen' }).click()
  await first.getByRole('combobox', { name: 'Gerät' }).click()
  await page.getByRole('option', { name: 'Thermomix TM6', exact: true }).click()
  await first.getByLabel('Dauer', { exact: true }).fill('5 Sek.')
  await first.getByLabel('Stufe', { exact: true }).fill('5')
  await first.getByRole('switch', { name: 'Linkslauf' }).click()

  // Step 2: skipped in the Thermomix variant.
  const second = stepCard(page, 2)
  await second.getByRole('button', { name: /Abweichungen je Variante/ }).click()
  await second.getByRole('switch', { name: 'Abweichung für Thermomix' }).click()
  await second.getByRole('switch', { name: 'In dieser Variante überspringen' }).click()
  await expect(second.getByLabel('Anderer Titel')).toHaveCount(0)

  // Collapsed areas summarise the deviations.
  await first.getByRole('button', { name: /Abweichungen je Variante/ }).click()
  await second.getByRole('button', { name: /Abweichungen je Variante/ }).click()
  await expect(first.getByText('Abweichung: Thermomix')).toBeVisible()
  await expect(second.getByText('Entfällt: Thermomix')).toBeVisible()

  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page).toHaveURL(/\/recipes\/[0-9a-f-]{36}$/)
  const id = new URL(page.url()).pathname.split('/').pop()!

  const saved = await (await page.request.get(`/api/v1/recipes/${id}`)).json()
  const tm = saved.variants.find((v: { label?: string }) => v.label === 'Thermomix')
  expect(saved.variants.find((v: { label?: string }) => v.label === 'Klassisch').isBase).toBe(true)
  expect(saved.steps[0].overrides).toEqual([
    {
      variantId: tm.id,
      title: 'Zerkleinern',
      body: 'Zwiebel in den Mixtopf geben und zerkleinern.',
      settings: {
        duration: { min: 5 },
        appliance: { equipmentKey: 'thermomix_tm6', speed: 5, reverse: true },
      },
      omit: false,
    },
  ])
  expect(saved.steps[1].overrides).toEqual([{ variantId: tm.id, omit: true }])
  expect(saved.steps[2].overrides).toEqual([])

  // Recipe page: the base variant shows the step itself …
  const steps = page.locator('ol').filter({ hasText: 'Suppe servieren.' })
  await expect(steps.getByText('Zwiebel fein würfeln.')).toBeVisible()
  await expect(steps.getByText('Topf auf dem Herd erhitzen.')).toBeVisible()
  // … the Thermomix variant the override, without the skipped step.
  await page.getByRole('radio', { name: 'Thermomix' }).click()
  await expect(steps.getByText('Zwiebel in den Mixtopf geben und zerkleinern.')).toBeVisible()
  await expect(steps.getByText('Zerkleinern', { exact: true })).toBeVisible()
  await expect(steps.getByText('Thermomix TM6')).toBeVisible()
  await expect(steps.getByText(/Stufe 5 · Linkslauf/)).toBeVisible()
  await expect(steps.getByText('Zwiebel fein würfeln.')).toHaveCount(0)
  await expect(steps.getByText('Topf auf dem Herd erhitzen.')).toHaveCount(0)
  await expect(steps.locator(':scope > li')).toHaveCount(2)

  // Cooking mode uses the same variant and overrides.
  await page.getByRole('link', { name: 'Kochmodus starten' }).click()
  await expect(page).toHaveURL(/\/cook\?/)
  const progress = page.getByTestId('cook-progress')
  await expect(progress).toHaveText('Schritt 1 von 2')
  await expect(page.getByText('Zwiebel in den Mixtopf geben und zerkleinern.')).toBeVisible()
  await expect(page.getByText('Thermomix TM6').first()).toBeVisible()
  await page.getByRole('button', { name: 'Weiter' }).click()
  await expect(progress).toHaveText('Schritt 2 von 2')
  await expect(page.getByText('Suppe servieren.')).toBeVisible()
})
