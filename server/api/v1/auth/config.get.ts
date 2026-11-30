import type { AuthConfigInfo } from '#shared/schemas/auth'
import { useMiseConfig } from '../../../config'
import { isSetupRequired } from '../../../domain/auth/auth.service'

/** Public: tells the login screen which options to offer. */
export default defineApiHandler(async (): Promise<AuthConfigInfo> => {
  const config = useMiseConfig()
  return {
    localAuthEnabled: config.localAuthEnabled,
    registration: config.registration,
    setupRequired: await isSetupRequired(),
    oidc: { enabled: config.oidc.enabled, providerName: config.oidc.providerName },
  }
})
