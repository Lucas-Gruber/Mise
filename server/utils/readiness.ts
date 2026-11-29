/** Process-wide readiness: false until startup tasks (config validation, migrations) finished. */
const state = { ready: false, reason: 'starting' as string }

export function markReady() {
  state.ready = true
  state.reason = 'ok'
}

export function markNotReady(reason: string) {
  state.ready = false
  state.reason = reason
}

export function readiness() {
  return { ...state }
}
