import { expect, test, type Page } from '@playwright/test'
import { cinnamonRolls } from '../unit/recipe/fixtures'

test.use({ locale: 'de-DE' })

async function createRecipe(page: Page, baseURL: string) {
  const title = `Zimtschnecken Kochmodus ${test.info().project.name} ${Date.now()}`
  const res = await page.request.post('/api/v1/recipes', {
    headers: { origin: new URL(baseURL).origin },
    data: { recipe: { ...cinnamonRolls, title }, options: { duplicatePolicy: 'create' } },
  })
  expect(res.ok()).toBe(true)
  const { recipe } = await res.json()
  return { id: recipe.id as string, title }
}

/** Seconds shown on a "mm:ss" / "h:mm:ss" clock. */
function clockSeconds(text: string) {
  return text
    .trim()
    .split(':')
    .map(Number)
    .reduce((acc, n) => acc * 60 + n, 0)
}

test('cooking mode: steps, timers across reloads, resume and finish', async ({ page, baseURL }) => {
  await page.clock.install()
  const { id } = await createRecipe(page, baseURL!)

  // Entry from the recipe page carries servings and variant.
  await page.goto(`/recipes/${id}`)
  const stepper = page.getByRole('group', { name: 'Portionen anpassen' })
  for (let i = 0; i < 12; i++) await stepper.getByRole('button', { name: 'Mehr' }).click()
  await expect(stepper.getByText('24 Zimtschnecken')).toBeVisible()
  await page.getByRole('link', { name: 'Kochmodus starten' }).click()
  await expect(page).toHaveURL(/\/cook\?.*servings=24/)

  const progress = page.getByTestId('cook-progress')
  await expect(progress).toHaveText('Schritt 1 von 6')
  await expect(page.getByTestId('cook-subtitle')).toContainText('24 Zimtschnecken')
  // Same scaled amounts as the recipe page: doubled flour.
  const stepIngredients = page.getByRole('region', { name: 'Zutaten für diesen Schritt' })
  await expect(stepIngredients.getByText('1.000 g', { exact: true })).toBeVisible()
  // No bottom tab bar in cooking mode.
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toHaveCount(0)

  // Button navigation.
  await page.getByRole('button', { name: 'Weiter' }).click()
  await expect(progress).toHaveText('Schritt 2 von 6')
  await expect(page.getByText('Warmer Ort')).toBeVisible()

  // Keyboard navigation.
  await page.keyboard.press('ArrowRight')
  await expect(progress).toHaveText('Schritt 3 von 6')
  await page.keyboard.press('ArrowLeft')
  await expect(progress).toHaveText('Schritt 2 von 6')

  // Start the timer of the rising step.
  await page.getByRole('button', { name: /Timer starten\s*Teig gehen lassen/ }).click()
  const card = page.locator('[data-timer-status]').filter({ hasText: 'Teig gehen lassen' })
  await expect(card).toHaveAttribute('data-timer-status', 'running')
  const clock = card.getByRole('timer')
  await expect(clock).toHaveText(/^\s*(60:00|59:\d\d)\s*$/)

  // Ten minutes pass (e.g. app in background) – then the page is reloaded.
  await page.clock.fastForward('10:00')
  await expect.poll(async () => clockSeconds(await clock.innerText())).toBeLessThanOrEqual(3000)
  await page.reload()
  await expect(progress).toHaveText('Schritt 2 von 6')
  await expect(card).toHaveAttribute('data-timer-status', 'running')
  const afterReload = clockSeconds(await clock.innerText())
  expect(afterReload).toBeGreaterThan(2900)
  expect(afterReload).toBeLessThanOrEqual(3000)

  // Pause, +1 min, resume, cancel.
  await card.getByRole('button', { name: 'Pausieren' }).click()
  await expect(card).toHaveAttribute('data-timer-status', 'paused')
  const paused = clockSeconds(await clock.innerText())
  await page.clock.fastForward('02:00')
  expect(clockSeconds(await clock.innerText())).toBe(paused)
  await card.getByRole('button', { name: /Eine Minute hinzufügen/ }).click()
  await expect.poll(async () => clockSeconds(await clock.innerText())).toBe(paused + 60)
  await card.getByRole('button', { name: 'Fortsetzen' }).click()
  await expect(card).toHaveAttribute('data-timer-status', 'running')

  // Running out: visual "done" state with an explicit stop.
  await page.clock.fastForward('52:00')
  await expect(card).toHaveAttribute('data-timer-status', 'done')
  await expect(card.getByText('Abgelaufen')).toBeVisible()
  await card.getByRole('button', { name: 'Alarm beenden' }).click()
  await expect(card).toHaveCount(0)

  // A started timer on another step stays reachable in the tray.
  await page.getByRole('button', { name: /Timer starten\s*Teig gehen lassen/ }).click()
  await page.getByRole('button', { name: 'Weiter' }).click()
  await expect(progress).toHaveText('Schritt 3 von 6')
  const tray = page.getByRole('region', { name: 'Laufende Timer' })
  await expect(tray.getByText('Teig gehen lassen')).toBeVisible()
  await tray.getByRole('button', { name: 'Timer abbrechen: Teig gehen lassen' }).click()
  await expect(tray).toHaveCount(0)

  // Resume offer on the recipe page.
  await page.getByRole('link', { name: 'Zurück zur Rezeptansicht' }).click()
  const resume = page.getByRole('link', { name: 'Weitermachen bei Schritt 3' })
  await expect(resume).toBeVisible()
  await resume.click()
  await expect(progress).toHaveText('Schritt 3 von 6')

  // Finish the recipe.
  for (const n of [4, 5, 6]) {
    await page.getByRole('button', { name: 'Weiter' }).click()
    await expect(progress).toHaveText(`Schritt ${n} von 6`)
  }
  await page.getByRole('button', { name: 'Fertig' }).click()
  await expect(page.getByRole('heading', { name: 'Fertig – guten Appetit!' })).toBeVisible()
  await expect
    .poll(async () => (await (await page.request.get(`/api/v1/recipes/${id}/me`)).json()).cookCount)
    .toBeGreaterThanOrEqual(1)
  await page.getByRole('link', { name: 'Zur Rezeptansicht', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Kochmodus starten' })).toBeVisible()
})

test('cooking mode offers to resume when opened without resume link', async ({ page, baseURL }) => {
  const { id } = await createRecipe(page, baseURL!)
  await page.goto(`/recipes/${id}/cook`)
  await expect(page.getByTestId('cook-progress')).toHaveText('Schritt 1 von 6')
  await page.getByRole('button', { name: 'Weiter' }).click()
  await page.getByRole('button', { name: 'Weiter' }).click()
  await expect(page.getByTestId('cook-progress')).toHaveText('Schritt 3 von 6')

  await page.goto(`/recipes/${id}/cook`)
  await expect(page.getByText('Du warst zuletzt bei Schritt 3.')).toBeVisible()
  await page.getByRole('button', { name: 'Weitermachen bei Schritt 3' }).click()
  await expect(page.getByTestId('cook-progress')).toHaveText('Schritt 3 von 6')
  // Done steps are shared with the recipe page.
  await page.getByRole('link', { name: 'Zurück zur Rezeptansicht' }).click()
  await expect(
    page.getByRole('button', { name: 'Schritt 1 als erledigt markieren' }),
  ).toHaveAttribute('aria-pressed', 'true')
})

test('cooking mode works offline for a recipe opened before', async ({
  page,
  context,
  baseURL,
}) => {
  const { id } = await createRecipe(page, baseURL!)
  await page.goto('/')
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    const sw = reg.active
    if (sw && sw.state !== 'activated') {
      await new Promise((resolve) => sw.addEventListener('statechange', resolve))
    }
  })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  // Opened once while online → the page lands in the page cache.
  await page.goto(`/recipes/${id}/cook`)
  await expect(page.getByTestId('cook-progress')).toHaveText('Schritt 1 von 6')
  // The service worker stores the page asynchronously – wait until it is cached.
  await expect
    .poll(() =>
      page.evaluate(async (path) => {
        const cache = await caches.open('mise-pages')
        return Boolean(await cache.match(path))
      }, `/recipes/${id}/cook`),
    )
    .toBe(true)

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByTestId('cook-progress')).toHaveText('Schritt 1 von 6')
  await page.getByRole('button', { name: 'Weiter' }).click()
  await expect(page.getByTestId('cook-progress')).toHaveText('Schritt 2 von 6')
  await page.getByRole('button', { name: /Timer starten\s*Teig gehen lassen/ }).click()
  await expect(page.locator('[data-timer-status="running"]')).toBeVisible()
  await context.setOffline(false)
})
