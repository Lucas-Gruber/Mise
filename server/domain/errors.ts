/**
 * Transport-independent domain errors. REST maps them to HTTP status codes, MCP to tool errors.
 * Messages must be safe to show to the caller (no internals, no secrets).
 */
export interface DomainIssue {
  path: (string | number)[]
  code: string
  message: string
}

export type DomainErrorCode =
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'UNAUTHENTICATED'
  | 'CONFLICT'
  | 'VALIDATION'
  | 'RATE_LIMITED'
  | 'REGISTRATION_CLOSED'
  | 'INVALID_CREDENTIALS'

export class DomainError extends Error {
  constructor(
    readonly code: DomainErrorCode,
    message: string,
    readonly details: { issues?: DomainIssue[]; retryAfterSeconds?: number; reason?: string } = {},
  ) {
    super(message)
    this.name = 'DomainError'
  }
}

export const notFound = (what = 'Resource') => new DomainError('NOT_FOUND', `${what} not found`)
export const forbidden = (message = 'You are not allowed to do this') =>
  new DomainError('FORBIDDEN', message)
export const unauthenticated = () => new DomainError('UNAUTHENTICATED', 'Authentication required')
export const conflict = (message: string, reason?: string) =>
  new DomainError('CONFLICT', message, { reason })
export const validationError = (issues: DomainIssue[], message = 'Invalid input') =>
  new DomainError('VALIDATION', message, { issues })
export const rateLimited = (retryAfterSeconds: number) =>
  new DomainError('RATE_LIMITED', 'Too many requests, please try again later', {
    retryAfterSeconds,
  })

export const HTTP_STATUS: Record<DomainErrorCode, number> = {
  NOT_FOUND: 404,
  FORBIDDEN: 403,
  UNAUTHENTICATED: 401,
  CONFLICT: 409,
  VALIDATION: 422,
  RATE_LIMITED: 429,
  REGISTRATION_CLOSED: 403,
  INVALID_CREDENTIALS: 401,
}
