/** Liveness probe: the process is running and able to serve requests. */
export default defineEventHandler(() => ({ status: 'ok' }))
