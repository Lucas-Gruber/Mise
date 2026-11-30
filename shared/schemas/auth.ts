import { z } from 'zod'

export const PASSWORD_MIN = 10
export const PASSWORD_MAX = 256

export const Password = z
  .string()
  .min(PASSWORD_MIN, `Password must be at least ${PASSWORD_MIN} characters`)
  .max(PASSWORD_MAX)

export const Username = z
  .string()
  .trim()
  .min(3)
  .max(40)
  .regex(/^[a-zA-Z0-9._-]+$/, 'Only letters, numbers, dot, dash and underscore')

export const RegisterInput = z.object({
  displayName: z.string().trim().min(1).max(80),
  email: z.email().max(254),
  username: Username.optional(),
  password: Password,
  invitationToken: z.string().max(200).optional(),
})
export type RegisterInput = z.infer<typeof RegisterInput>

export const LoginInput = z.object({
  /** E-mail address or username. */
  identifier: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(PASSWORD_MAX),
})
export type LoginInput = z.infer<typeof LoginInput>

export const ChangePasswordInput = z.object({
  currentPassword: z.string().min(1).max(PASSWORD_MAX),
  newPassword: Password,
})

export const CreateInvitationInput = z.object({
  /** Optional: only this e-mail address may use the invitation. */
  email: z.email().max(254).nullish(),
  role: z.enum(['admin', 'user']).optional(),
  maxUses: z.number().int().min(1).max(100).optional(),
  expiresInDays: z.number().int().min(1).max(90).optional(),
})
export type CreateInvitationInput = z.infer<typeof CreateInvitationInput>

export interface SessionInfo {
  user: {
    id: string
    displayName: string
    email: string | null
    username: string | null
    role: 'admin' | 'user'
    /** After an administrative reset the user must choose a new password first. */
    mustChangePassword: boolean
    /** false for accounts that only sign in via single sign-on. */
    hasPassword: boolean
  } | null
}

export interface AuthConfigInfo {
  localAuthEnabled: boolean
  registration: 'open' | 'invite' | 'closed'
  /** True while no account exists – the first registered user becomes administrator. */
  setupRequired: boolean
  /** Single sign-on via OpenID Connect, if configured. */
  oidc: { enabled: boolean; providerName: string }
}
