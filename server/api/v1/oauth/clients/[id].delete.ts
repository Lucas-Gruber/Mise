import { notFound } from '../../../../domain/errors'
import { revokeAuthorizedClient } from '../../../../domain/oauth/oauth.service'

export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  if (actor.via !== 'session') throw createError({ statusCode: 403 })
  if (!(await revokeAuthorizedClient(actor, uuidParam(event, 'id')))) throw notFound('Grant')
  setResponseStatus(event, 204)
  return null
})
