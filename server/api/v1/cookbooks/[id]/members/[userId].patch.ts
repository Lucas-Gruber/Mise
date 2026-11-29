import { UpdateMemberInput } from '#shared/schemas/cookbook'
import { updateMemberRole } from '../../../../../domain/cookbooks/cookbook.service'

export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const { role } = await readValidated(event, UpdateMemberInput)
  const items = await updateMemberRole(
    actor,
    uuidParam(event, 'id'),
    uuidParam(event, 'userId'),
    role,
  )
  return { items }
})
