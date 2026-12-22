import { userIdToPubkey } from '@/lib/pubkey'
import { TProfile } from '@/types'
import client from './client.service'

const key = /^[a-f0-9]{64}$/
let cached: Promise<string[]> | undefined
let expiresAt = 0

async function list() {
  const keys = new Set<string>()
  let after = ''
  do {
    const query = after ? `?after=${encodeURIComponent(after)}` : ''
    const r = await fetch('/api/tori-auth/directory' + query, {
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(8000)
    })
    if (!r.ok) throw Error('Tori directory unavailable')
    const { pubkeys, next } = await r.json()
    if (
      !Array.isArray(pubkeys) ||
      pubkeys.length > 100 ||
      pubkeys.some((x) => typeof x !== 'string' || !key.test(x))
    )
      throw Error('Invalid Tori directory')
    if (
      next !== null &&
      (typeof next !== 'string' || !key.test(next) || next <= after || pubkeys.at(-1) !== next)
    )
      throw Error('Invalid Tori directory cursor')
    pubkeys.forEach((p) => keys.add(p))
    after = next ?? ''
  } while (after)
  return [...keys]
}

export function toriDirectory() {
  if (cached && Date.now() < expiresAt) return cached
  const result = list()
  cached = result
  expiresAt = Date.now() + 15_000
  void result.catch(() => {
    if (cached === result) cached = undefined
  })
  return result
}

const normalize = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim()

export async function searchToriProfiles(
  query: string,
  limit: number,
  offset = 0
): Promise<TProfile[]> {
  const normalized = normalize(query)
  if (!normalized) return []
  const keys = await toriDirectory()
  const requested = userIdToPubkey(normalized.replace(/^nostr:/, ''))
  if (requested && key.test(requested)) {
    if (offset || !keys.includes(requested)) return []
    const profile = await client.fetchProfile(requested)
    return profile?.pubkey === requested ? [profile] : []
  }
  const matched: TProfile[] = []
  for (let i = 0; i < keys.length && matched.length < offset + limit; i += 30) {
    const batch = keys.slice(i, i + 30)
    const profiles = await Promise.allSettled(batch.map((p) => client.fetchProfile(p)))
    profiles.forEach((profile, n) => {
      if (profile.status !== 'fulfilled' || profile.value?.pubkey !== batch[n]) return
      const p = profile.value
      if (
        [p.username, p.original_username, p.nip05].some(
          (v) => typeof v === 'string' && normalize(v).includes(normalized)
        )
      )
        matched.push(p)
    })
  }
  return matched.slice(offset, offset + limit)
}
