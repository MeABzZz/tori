import type { ISigner, TDraftEvent } from '@/types'
import { verifyEvent, type VerifiedEvent } from 'nostr-tools'

export const toriEmailEnabled = import.meta.env.VITE_TORI_EMAIL_AUTH === '1'
const pubkeyPattern = /^[a-f0-9]{64}$/

export class ToriEmailError extends Error {
  constructor(readonly code: string) {
    super(code)
  }
}

async function auth<T>(route: string, data: object): Promise<T> {
  try {
    const response = await fetch('/api/tori-auth/' + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      credentials: 'same-origin',
      cache: 'no-store'
    })
    const payload = await response.json()
    if (!response.ok) throw new ToriEmailError(payload.error || 'unavailable')
    return payload as T
  } catch (error) {
    if (error instanceof ToriEmailError) throw error
    throw new ToriEmailError('unavailable')
  }
}
export type ToriAuthStatus = { enabled: boolean; google?: boolean; siteKey?: string }

export async function toriAuthStatus(signal: AbortSignal): Promise<ToriAuthStatus> {
  try {
    const response = await fetch('/api/tori-auth/status', {
      cache: 'no-store',
      credentials: 'same-origin',
      signal
    })
    if (!response.ok) return { enabled: false }
    const result = await response.json()
    return {
      enabled: result.enabled === true,
      google: result.google === true,
      siteKey: typeof result.siteKey === 'string' ? result.siteKey : undefined
    }
  } catch {
    return { enabled: false }
  }
}

export const requestToriCode = (email: string, challenge?: string) =>
  auth('start', { email, challenge })
export const logoutToriEmail = (pubkey: string) => auth('logout', { pubkey })

export class ToriEmailSigner implements ISigner {
  private constructor(private readonly pubkey: string) {}

  static async verify(email: string, code: string, challenge?: string) {
    const { pubkey } = await auth<{ pubkey: string }>('verify', { email, code, challenge })
    if (!pubkeyPattern.test(pubkey)) throw new ToriEmailError('unavailable')
    return new ToriEmailSigner(pubkey)
  }

  static async restore(expected?: string) {
    const { pubkey } = await auth<{ pubkey: string }>('session', { pubkey: expected })
    if (!pubkeyPattern.test(pubkey) || (expected && pubkey !== expected))
      throw new ToriEmailError('session_expired')
    return new ToriEmailSigner(pubkey)
  }

  async getPublicKey() {
    return this.pubkey
  }

  async signEvent(draft: TDraftEvent) {
    const { event } = await auth<{ event: VerifiedEvent }>('sign', {
      pubkey: this.pubkey,
      event: draft
    })
    if (
      event.pubkey !== this.pubkey ||
      event.kind !== draft.kind ||
      event.content !== draft.content ||
      event.created_at !== draft.created_at ||
      JSON.stringify(event.tags) !== JSON.stringify(draft.tags) ||
      !verifyEvent(event)
    )
      throw new ToriEmailError('unavailable')
    return event
  }

  private async pilotPublicOnly(): Promise<string> {
    throw new Error('Privéberichten en privélijsten zijn nog niet beschikbaar met e-mail.')
  }

  nip04Encrypt = this.pilotPublicOnly
  nip04Decrypt = this.pilotPublicOnly
  nip44Encrypt = this.pilotPublicOnly
  nip44Decrypt = this.pilotPublicOnly
}
