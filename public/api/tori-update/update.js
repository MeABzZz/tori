;(async () => {
  try {
    const registration = await navigator.serviceWorker?.getRegistration('/')
    if (registration) {
      let timer
      let resolveChange
      const changed = new Promise((resolve) => {
        resolveChange = resolve
      })
      const onChange = () => resolveChange()
      navigator.serviceWorker.addEventListener('controllerchange', onChange, { once: true })
      try {
        await registration.update()
        if (registration.installing || registration.waiting) {
          await Promise.race([
            changed,
            new Promise((resolve) => {
              timer = setTimeout(resolve, 6500)
            })
          ])
        }
      } finally {
        clearTimeout(timer)
        navigator.serviceWorker.removeEventListener('controllerchange', onChange)
      }
    }
  } catch {
    // Browsers without a service worker can still return to the main app.
  }
  location.replace('/?build=follow-refresh')
})()
