import type { Event } from 'nostr-tools'

export const TORI_FUNNEL_ENDPOINT = '/api/tori-auth/signup-funnel'
const anonymousStepsSent = new Set<string>()

function respectsOptOut() {
  const browser = navigator as Navigator & { globalPrivacyControl?: boolean }
  return browser.globalPrivacyControl !== true && browser.doNotTrack !== '1'
}

export function markToriSignupStep(step: 'visit' | 'signup_start') {
  if (typeof window === 'undefined' || !respectsOptOut() || anonymousStepsSent.has(step)) return
  const marker = 'tori:funnel:v1:' + step
  try {
    if (sessionStorage.getItem(marker) === '1') return
  } catch {
    /* Storage unavailable; in-memory deduplication still works. */
  }
  anonymousStepsSent.add(step)
  void fetch(TORI_FUNNEL_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ step }),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    keepalive: true
  })
    .then((res) => {
      if (!res.ok) throw new Error('Funnel unavailable')
      try {
        sessionStorage.setItem(marker, '1')
      } catch {
        /* optional marker */
      }
    })
    .catch(() => anonymousStepsSent.delete(step))
}

export function markToriProfileCompleted(event: Event) {
  if (typeof window === 'undefined' || !respectsOptOut()) return
  void fetch('/api/tori-auth/profile-completed', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event }),
    credentials: 'same-origin',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    keepalive: true
  }).catch(() => {
    /* Analytics failure never changes signup success. */
  })
}
