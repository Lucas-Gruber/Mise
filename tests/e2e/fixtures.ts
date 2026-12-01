export const STORAGE_STATE = 'test-results/.auth/admin.json'

export const ADMIN = {
  displayName: 'Ada Admin',
  email: 'ada@mise.test',
  password: 'e2e correct horse battery',
}

/** Waits until Nuxt has hydrated the page (input typed earlier would be reset by hydration). */
export async function waitForHydration(page: import('@playwright/test').Page) {
  await page.waitForFunction(() => {
    const app = (
      document.querySelector('#__nuxt') as {
        __vue_app__?: { $nuxt?: { isHydrating?: boolean } }
      } | null
    )?.__vue_app__
    return Boolean(app?.$nuxt) && app!.$nuxt!.isHydrating === false
  })
}
