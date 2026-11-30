import { z } from 'zod'
import {
  approveAuthorization,
  denyRedirect,
  OAuthError,
  validateAuthorizeRequest,
} from '../../../domain/oauth/oauth.service'
import { mcpResourceUrl } from '../../../utils/url'

const Body = z.object({ approve: z.boolean(), params: z.record(z.string(), z.string()) })

/** Consent decision from the signed-in user (session + CSRF origin check). */
export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  if (actor.via !== 'session') throw createError({ statusCode: 403 })
  const { approve, params: q } = await readValidated(event, Body)
  try {
    const request = await validateAuthorizeRequest(
      {
        responseType: q.response_type,
        clientId: q.client_id,
        redirectUri: q.redirect_uri,
        codeChallenge: q.code_challenge,
        codeChallengeMethod: q.code_challenge_method,
        scope: q.scope,
        state: q.state,
        resource: q.resource,
      },
      mcpResourceUrl(event),
    )
    const redirectTo = approve
      ? await approveAuthorization(actor, request)
      : denyRedirect(request.redirectUri, request.state)
    return { redirectTo }
  } catch (error) {
    if (error instanceof OAuthError) {
      throw createError({
        statusCode: 400,
        data: { error: { code: error.error, message: error.description } },
      })
    }
    throw error
  }
})
