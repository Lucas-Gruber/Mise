import { listAuthorizedClients } from '../../../../domain/oauth/oauth.service'

export default defineApiHandler(async (event) => ({
  items: await listAuthorizedClients(useActor(event)),
}))
