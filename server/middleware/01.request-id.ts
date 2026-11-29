import { randomUUID } from 'node:crypto'

/** Assigns a request id (or adopts a sane incoming one) for logs, audit events and errors. */
export default defineEventHandler((event) => {
  const incoming = getRequestHeader(event, 'x-request-id')
  const id = incoming && /^[\w.-]{8,100}$/.test(incoming) ? incoming : randomUUID()
  event.context.requestId = id
  setResponseHeader(event, 'X-Request-Id', id)
})
