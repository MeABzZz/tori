import { afterEach, expect, it, vi } from 'vitest'
import type { Event } from 'nostr-tools'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it('sends only step names, omits credentials and referrers, and deduplicates within a tab', async () => {
  const values = new Map<string, string>()
  vi.stubGlobal('window', {})
  vi.stubGlobal('navigator', {})
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => values.get(key),
    setItem: (key: string, val: string) => values.set(key, val)
  })
  const fetcher = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetcher)
  const { markToriSignupStep } = await import('./tori-signup-funnel')
  markToriSignupStep('visit')
  markToriSignupStep('visit')
  markToriSignupStep('signup_start')
  await vi.waitFor(() => expect(values.size).toBe(2))
  expect(fetcher).toHaveBeenCalledTimes(2)
  expect(fetcher).toHaveBeenNthCalledWith(
    1,
    '/api/tori-auth/signup-funnel',
    expect.objectContaining({
      body: JSON.stringify({ step: 'visit' }),
      credentials: 'omit',
      referrerPolicy: 'no-referrer'
    })
  )
  expect(fetcher).toHaveBeenNthCalledWith(
    2,
    '/api/tori-auth/signup-funnel',
    expect.objectContaining({ body: JSON.stringify({ step: 'signup_start' }) })
  )
  expect([...values.values()]).toEqual(['1', '1'])
})

it('does not send any event when global privacy control is set', async () => {
  vi.stubGlobal('window', {})
  vi.stubGlobal('navigator', { globalPrivacyControl: true })
  const fetcher = vi.fn()
  vi.stubGlobal('fetch', fetcher)
  const { markToriSignupStep, markToriProfileCompleted } = await import('./tori-signup-funnel')
  markToriSignupStep('visit')
  markToriProfileCompleted({ kind: 0 } as Event)
  expect(fetcher).not.toHaveBeenCalled()
})
