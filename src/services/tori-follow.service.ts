import { verifyEvent, type Event } from 'nostr-tools'
import { isValidPubkey } from '@/lib/pubkey'

type FollowResponse = { event: Event | null; revision: number }
export type ToriFollowAlert = { actor: string; created_at: number }

async function request<T>(route: string, body: object): Promise<T> {
  const response = await fetch('/api/tori-auth/' + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
    credentials: 'same-origin',
    signal: AbortSignal.timeout(8000)
  })
  if (!response.ok) throw new Error('Tori follow request failed')
  return response.json() as Promise<T>
}

function validateList(data: FollowResponse, pubkey: string) {
  const { event, revision } = data
  if (
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    (event !== null && (event?.pubkey !== pubkey || event.kind !== 3 || !verifyEvent(event)))
  ) {
    throw new Error('Invalid Tori follow list')
  }
  return event
}

export async function loadToriFollowList(pubkey: string) {
  return validateList(await request<FollowResponse>('follow-list', { pubkey }), pubkey)
}

export async function changeToriFollow(
  pubkey: string,
  target: string,
  follow: boolean,
  previous?: Event
) {
  const result = await request<FollowResponse>('follow-change', {
    pubkey,
    target,
    follow,
    previous
  })
  return validateList(result, pubkey)
}

export async function loadToriFollowAlerts(pubkey: string) {
  const { alerts } = await request<{ alerts: ToriFollowAlert[] }>('follow-inbox', { pubkey })
  if (
    !Array.isArray(alerts) ||
    alerts.length > 50 ||
    alerts.some(
      (a) =>
        !a ||
        typeof a.actor !== 'string' ||
        !isValidPubkey(a.actor) ||
        !Number.isSafeInteger(a.created_at) ||
        a.created_at <= 0
    )
  ) {
    throw new Error('Invalid Tori follow alerts')
  }
  return alerts
}
