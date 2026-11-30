import { listApiTokens } from '../../../domain/tokens/api-tokens'

export default defineApiHandler(async (event) => ({ items: await listApiTokens(useActor(event)) }))
