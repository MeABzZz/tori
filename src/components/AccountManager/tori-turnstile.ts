type Widget = {
  render(
    container: HTMLElement,
    options: {
      sitekey: string
      callback: (token: string) => void
      'expired-callback': () => void
      'error-callback': () => void
    }
  ): string
  remove(widget: string): void
  reset(widget: string): void
}
const getWidget = () => (window as Window & { turnstile?: Widget }).turnstile
let pending: Promise<Widget> | undefined
export async function loadToriTurnstile() {
  const widget = getWidget()
  if (widget) return widget
  pending ??= new Promise<Widget>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.onload = () => {
      const loaded = getWidget()
      if (loaded) resolve(loaded)
      else {
        script.remove()
        reject(Error('Turnstile unavailable'))
      }
    }
    script.onerror = () => {
      script.remove()
      reject(Error('Turnstile unavailable'))
    }
    document.head.append(script)
  }).catch((error) => {
    pending = undefined
    throw error
  })
  return pending
}
