import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { waitForHydration } from './fixtures'

test.use({ locale: 'de-DE' })

/** Waits until the current service worker controls the page. */
async function waitForServiceWorker(page: Page) {
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    const sw = reg.active
    if (sw && sw.state !== 'activated') {
      await new Promise((resolve) => sw.addEventListener('statechange', resolve))
    }
  })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
}

/**
 * Publishes a "new version" like a deployment would: the built sw.js changes on disk (the test
 * server serves .output/public), the browser checks for updates, then the file is restored as
 * soon as the new worker is installed so parallel tests are not affected.
 */
async function publishNewVersion(page: Page) {
  const file = join(process.cwd(), '.output/public/sw.js')
  const original = await readFile(file, 'utf8')
  try {
    // Same length (the server announces the build-time size): change one revision hash.
    const changed = original.replace(
      /revision:([`"])([0-9a-f])/,
      (_, q: string, c: string) => `revision:${q}${c === 'a' ? 'b' : 'a'}`,
    )
    expect(changed).not.toBe(original)
    await writeFile(file, changed)
    // No conditional request with the old ETag (that would answer 304 Not Modified).
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Network.clearBrowserCache')
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update())
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const reg = await navigator.serviceWorker.getRegistration()
          return Boolean(reg?.waiting)
        }),
      )
      .toBe(true)
  } finally {
    await writeFile(file, original)
  }
}

const banner = (page: Page) =>
  page.getByRole('status').filter({ hasText: 'Eine neue Version von Mise ist verfügbar.' })

test('a new version is only applied after confirmation; unsaved editor work survives', async ({
  page,
}) => {
  test.skip(test.info().project.name !== 'iphone', 'service worker update; run once')
  test.skip(Boolean(process.env.E2E_BASE_URL), 'needs the locally built server')
  await page.goto('/')
  await waitForServiceWorker(page)
  const firstWorker = await page.evaluate(
    async () => (await navigator.serviceWorker.getRegistration())?.active?.scriptURL,
  )

  // Unsaved work in the editor.
  await page.goto('/recipes/new')
  await waitForHydration(page)
  const title = `Update-Entwurf ${Date.now()}`
  await page.getByLabel('Titel', { exact: true }).fill(title)

  await publishNewVersion(page)
  await expect(banner(page)).toBeVisible({ timeout: 15_000 })
  // Nothing happens without the user: the old worker still controls the page.
  await expect(page.getByLabel('Titel', { exact: true })).toHaveValue(title)

  // "Later" hides the hint for now.
  await banner(page).getByRole('button', { name: 'Später' }).click()
  await expect(banner(page)).toHaveCount(0)

  // Coming back to it (next page load): the waiting update is offered again.
  await page.reload()
  await waitForHydration(page)
  await expect(banner(page)).toBeVisible({ timeout: 15_000 })
  // The reload restored the draft from local storage first.
  const restore = page.getByRole('button', { name: 'Wiederherstellen' })
  if (await restore.isVisible().catch(() => false)) await restore.click()
  await expect(page.getByLabel('Titel', { exact: true })).toHaveValue(title)

  // Updating names what will be saved and asks again before reloading.
  await banner(page).getByRole('button', { name: 'Jetzt aktualisieren' }).click()
  await expect(banner(page)).toContainText('Ungespeicherte Änderungen im Rezepteditor')
  await banner(page).getByRole('button', { name: 'Sichern und aktualisieren' }).click()

  // The page reloads under the new worker; the draft is offered for restore.
  await expect
    .poll(
      () =>
        page
          .evaluate(async () => {
            const reg = await navigator.serviceWorker.getRegistration()
            return Boolean(reg?.active && !reg.waiting && navigator.serviceWorker.controller)
          })
          .catch(() => false), // the page is reloading
      { timeout: 15_000 },
    )
    .toBe(true)
  await page.waitForLoadState('load')
  await waitForHydration(page)
  await expect(banner(page)).toHaveCount(0)
  const restoreAfter = page.getByRole('button', { name: 'Wiederherstellen' })
  if (await restoreAfter.isVisible().catch(() => false)) await restoreAfter.click()
  await expect(page.getByLabel('Titel', { exact: true })).toHaveValue(title)
  expect(firstWorker).toBeTruthy()
})
