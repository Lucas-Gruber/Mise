import { hash, verify } from '@node-rs/argon2'

// OWASP recommended argon2id parameters (m=19 MiB, t=2, p=1).
export const ARGON2_OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const

export const PASSWORD_MIN_LENGTH = 10
export const PASSWORD_MAX_LENGTH = 256

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS)
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password)
  } catch {
    return false
  }
}

let dummyHash: Promise<string> | undefined
/** Equalises response time when the account does not exist (prevents user enumeration). */
export async function burnPasswordCheck(password: string) {
  dummyHash ??= hashPassword('mise-timing-equaliser')
  await verifyPassword(await dummyHash, password)
}
