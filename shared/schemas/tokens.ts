import { z } from 'zod'

export const TOKEN_SCOPES = [
  'recipes:read',
  'recipes:write',
  'cookbooks:read',
  'cookbooks:write',
  'shopping:write',
  'profile:read',
] as const

export const CreateApiTokenInput = z.object({
  name: z.string().trim().min(1).max(80),
  scopes: z.array(z.enum(TOKEN_SCOPES)).min(1),
  expiresInDays: z.number().int().min(1).max(3650).nullish(),
})
export type CreateApiTokenInput = z.infer<typeof CreateApiTokenInput>
