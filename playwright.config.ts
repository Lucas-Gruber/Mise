import { defineConfig, devices } from '@playwright/test'
import { STORAGE_STATE } from './tests/e2e/fixtures'

const port = Number(process.env.E2E_PORT ?? 3100)
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`
const oidcPort = Number(process.env.E2E_OIDC_PORT ?? 3190)
const databaseUrl = process.env.E2E_DATABASE_URL ?? 'postgres://mise:mise@localhost:5432/mise_e2e'

const launchOptions = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
  : {}

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL, launchOptions },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'iphone',
      use: { ...devices['iPhone 15'], browserName: 'chromium', storageState: STORAGE_STATE },
      dependencies: ['setup'],
    },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], storageState: STORAGE_STATE },
      dependencies: ['setup'],
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : [
        {
          // Test identity provider for the single sign-on tests.
          command: `node scripts/e2e-oidc-provider.mjs`,
          url: `http://localhost:${oidcPort}/.well-known/openid-configuration`,
          reuseExistingServer: false,
          env: { OIDC_PORT: String(oidcPort), MISE_URL: baseURL },
          timeout: 60_000,
        },
        {
          // Fresh database per run: the setup project creates the first (admin) account.
          command: `node scripts/e2e-reset-db.mjs && pnpm build && PORT=${port} node .output/server/index.mjs`,
          url: `${baseURL}/api/health/ready`,
          reuseExistingServer: false,
          env: {
            DATABASE_URL: databaseUrl,
            MISE_REGISTRATION: 'open',
            // The suite signs in and registers far more often than people do.
            MISE_RATE_LIMIT_MULTIPLIER: '20',
            MISE_OIDC_ENABLED: 'true',
            MISE_OIDC_ISSUER_URL: `http://localhost:${oidcPort}`,
            MISE_OIDC_CLIENT_ID: 'mise-e2e',
            MISE_OIDC_CLIENT_SECRET: 'mise-e2e-secret',
            MISE_OIDC_PROVIDER_NAME: 'Test-SSO',
            MISE_OIDC_AUTO_PROVISION: 'true',
            MISE_OIDC_ADMIN_GROUPS: 'mise-admins',
          },
          timeout: 300_000,
        },
      ],
})
