import { isIosDevice } from '~/utils/pwa'

/**
 * "Install the app" support. Chromium browsers fire `beforeinstallprompt`, which lets Mise show
 * its own install button. iOS Safari has no such event – installing works via Share → "Add to
 * Home Screen", so Mise shows short instructions there instead.
 */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const DISMISS_KEY = 'mise-install-hint-dismissed'
let deferred: InstallPromptEvent | null = null
const canPrompt = ref(false)
const installed = ref(false)
let listening = false

function listen() {
  if (listening || !import.meta.client) return
  listening = true
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferred = event as InstallPromptEvent
    canPrompt.value = true
  })
  window.addEventListener('appinstalled', () => {
    installed.value = true
    canPrompt.value = false
    deferred = null
  })
}

export function usePwaInstall() {
  listen()
  const mounted = useMounted()
  const dismissed = ref(false)
  const standalone = ref(false)
  const ios = ref(false)
  onMounted(() => {
    standalone.value =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    ios.value = isIosDevice(navigator.userAgent, navigator.maxTouchPoints ?? 0)
    try {
      dismissed.value = localStorage.getItem(DISMISS_KEY) === '1'
    } catch {
      // ignore
    }
  })

  /** The app can be installed from here (button or iOS instructions). */
  const available = computed(
    () => mounted.value && !standalone.value && !installed.value && (canPrompt.value || ios.value),
  )
  /** Show the unobtrusive hint on the home screen. */
  const showHint = computed(() => available.value && !dismissed.value)

  async function install(): Promise<boolean> {
    if (!deferred) return false
    await deferred.prompt()
    const { outcome } = await deferred.userChoice
    deferred = null
    canPrompt.value = false
    return outcome === 'accepted'
  }

  function dismiss() {
    dismissed.value = true
    try {
      localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      // ignore
    }
  }

  return { available, showHint, ios, canPrompt, install, dismiss }
}
