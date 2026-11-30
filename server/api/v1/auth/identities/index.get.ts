import { listIdentities } from '../../../../domain/auth/oidc'

/** Single sign-on identities linked to the signed-in account. */
export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  if (actor.via !== 'session') throw createError({ statusCode: 403 })
  return { items: await listIdentities(actor.userId) }
})
