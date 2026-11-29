export const FONT_SIZES = ['xs', 'sm', 'md', 'lg', 'xl'] as const
export type FontSize = (typeof FONT_SIZES)[number]

/** localStorage key; also read by the inline boot script in nuxt.config.ts to avoid layout shifts. */
export const APPEARANCE_STORAGE_KEY = 'mise-appearance'

interface AppearanceState {
  fontSize: FontSize
  reducedMotion: boolean
}

const defaults: AppearanceState = { fontSize: 'md', reducedMotion: false }

function read(): AppearanceState {
  try {
    const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY)
    if (!raw) return { ...defaults }
    const parsed = JSON.parse(raw) as Partial<AppearanceState>
    return {
      fontSize: FONT_SIZES.includes(parsed.fontSize as FontSize)
        ? (parsed.fontSize as FontSize)
        : defaults.fontSize,
      reducedMotion: parsed.reducedMotion === true,
    }
  } catch {
    return { ...defaults }
  }
}

function apply(state: AppearanceState) {
  const html = document.documentElement
  html.dataset.fontSize = state.fontSize
  if (state.reducedMotion) html.dataset.reducedMotion = 'true'
  else delete html.dataset.reducedMotion
}

/**
 * Device-local appearance settings (font size, reduced motion).
 * Theme is handled by `useColorMode()`, language by `useI18n()`.
 */
export function useAppearance() {
  const state = useState<AppearanceState>('mise-appearance', () => ({ ...defaults }))

  if (import.meta.client) {
    onMounted(() => {
      state.value = read()
    })
  }

  function update(patch: Partial<AppearanceState>) {
    state.value = { ...state.value, ...patch }
    if (import.meta.client) {
      try {
        localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(state.value))
      } catch {
        // Storage unavailable (private mode) – setting still applies for this session.
      }
      apply(state.value)
    }
  }

  return {
    fontSize: computed({
      get: () => state.value.fontSize,
      set: (fontSize: FontSize) => update({ fontSize }),
    }),
    reducedMotion: computed({
      get: () => state.value.reducedMotion,
      set: (reducedMotion: boolean) => update({ reducedMotion }),
    }),
  }
}
