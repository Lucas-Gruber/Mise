import { unlinkIdentity } from '../../../../domain/auth/oidc'

/** Unlinks an identity – refused if it is the account's only way to sign in. */
export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  if (actor.via !== 'session') throw createError({ statusCode: 403 })
  await unlinkIdentity(actor.userId, uuidParam(event, 'id'), requestMeta(event))
  setResponseStatus(event, 204)
  return null
})
