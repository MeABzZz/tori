export type InstallRoute = 'native-prompt' | 'iphone-guide' | 'android-guide' | 'hidden'

export function installRoute(options: {
  installed: boolean
  hasPrompt: boolean
  userAgent: string
  platform: string
  touchPoints: number
}): InstallRoute {
  if (options.installed) return 'hidden'
  if (options.hasPrompt) return 'native-prompt'
  if (
    /iPhone|iPod|iPad/i.test(options.userAgent) ||
    (options.platform === 'MacIntel' && options.touchPoints > 1)
  )
    return 'iphone-guide'
  if (/Android/i.test(options.userAgent)) return 'android-guide'
  return 'hidden'
}

type BrowserInstallEvent = Event & {
  prompt(): Promise<unknown>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
let promptEvent: BrowserInstallEvent | null = null
let installed = false
let initialized = false
const changes = new Set<() => void>()
function notify() {
  changes.forEach((listener) => listener())
}

// Register before the lazy app bootstrap so a fast install event isn't lost.
export function captureToriInstallPrompt() {
  if (initialized) return
  initialized = true
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    promptEvent = event as BrowserInstallEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    installed = true
    promptEvent = null
    notify()
  })
  window.matchMedia('(display-mode: standalone)').addEventListener('change', notify)
}

export function subscribeInstall(listener: () => void) {
  changes.add(listener)
  return () => {
    changes.delete(listener)
  }
}

export function getInstallRoute(): InstallRoute {
  if (typeof window === 'undefined') return 'hidden'
  const nav = window.navigator as Navigator & { standalone?: boolean }
  return installRoute({
    installed:
      installed ||
      nav.standalone === true ||
      window.matchMedia('(display-mode: standalone)').matches,
    hasPrompt: !!promptEvent,
    userAgent: nav.userAgent,
    platform: nav.platform,
    touchPoints: nav.maxTouchPoints
  })
}

export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const event = promptEvent
  if (!event) return 'unavailable'
  promptEvent = null
  try {
    await event.prompt()
    const { outcome } = await event.userChoice
    if (outcome === 'accepted') installed = true
    return outcome
  } catch {
    return 'unavailable'
  } finally {
    notify()
  }
}
