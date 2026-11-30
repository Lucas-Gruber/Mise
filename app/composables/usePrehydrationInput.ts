/**
 * Keeps what was typed or autofilled (password managers!) into a server-rendered form before
 * the app hydrated. Hydration resets v-model inputs to their initial (empty) state, which
 * silently discards such input on slow devices. Captures the DOM values during setup – while
 * the server-rendered form is still in place – and restores them once mounted.
 */
export function usePrehydrationInput<T extends Record<string, string>>(
  form: T,
  formSelector: string,
) {
  if (!import.meta.client) return
  const captured: Partial<Record<keyof T, string>> = {}
  const el = document.querySelector<HTMLFormElement>(formSelector)
  if (el) {
    for (const key of Object.keys(form) as (keyof T & string)[]) {
      const input = el.elements.namedItem(key)
      if (input instanceof HTMLInputElement && input.value) captured[key] = input.value
    }
  }
  onMounted(() => {
    for (const [key, value] of Object.entries(captured) as [keyof T, string][]) {
      if (!form[key]) (form as Record<keyof T, string>)[key] = value
    }
  })
}
