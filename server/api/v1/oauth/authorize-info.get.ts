import { OAuthError, validateAuthorizeRequest } from '../../../domain/oauth/oauth.service'
import { mcpResourceUrl } from '../../../utils/url'

/** Validates an authorization request for the consent screen. */
export default defineApiHandler(async (event) => {
  useActor(event)
  const q = getQuery(event) as Record<string, string | undefined>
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
    return {
      ok: true as const,
      client: { name: request.client.name, uri: request.client.uri },
      scopes: request.scopes,
    }
  } catch (error) {
    if (error instanceof OAuthError)
      return { ok: false as const, error: error.error, description: error.description }
    throw error
  }
})
