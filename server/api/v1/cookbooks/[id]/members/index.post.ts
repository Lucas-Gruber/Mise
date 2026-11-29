import { AddMemberInput } from '#shared/schemas/cookbook'
import { addMember } from '../../../../../domain/cookbooks/cookbook.service'

export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const id = uuidParam(event, 'id')
  const items = await addMember(actor, id, await readValidated(event, AddMemberInput))
  setResponseStatus(event, 201)
  return { items }
})
