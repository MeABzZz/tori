import { verifyEvent, type Event } from 'nostr-tools'

type Statement = {
  bind(...values: (string | number)[]): Statement
  run(): Promise<unknown>
}

type FunnelDb = { prepare(sql: string): Statement }
type Input = Record<string, unknown>

export async function recordAnonymousFunnelStep(db: FunnelDb, input: Input) {
  if (
    Object.keys(input).length !== 1 ||
    (input.step !== 'visit' && input.step !== 'signup_start')
  ) {
    return false
  }
  await db
    .prepare(
      `INSERT INTO tori_signup_funnel(day, step, total)
     VALUES (date('now', '-3 hours'), ?, 1)
     ON CONFLICT(day, step) DO UPDATE SET total = total + 1`
    )
    .bind(input.step)
    .run()
  return true
}

/** Called only after the existing auth handler has validated the request's session. */
export async function recordCompletedToriProfile(db: FunnelDb, pubkey: string, event: unknown) {
  if (typeof event !== 'object' || !event) return false
  const metadata = event as Event
  const now = Math.floor(Date.now() / 1000)
  if (
    metadata.kind !== 0 ||
    metadata.pubkey !== pubkey ||
    typeof metadata.content !== 'string' ||
    !Number.isSafeInteger(metadata.created_at) ||
    Math.abs(now - metadata.created_at) > 600
  )
    return false

  let name: string
  try {
    if (!verifyEvent(metadata)) return false
    const profile = JSON.parse(metadata.content)
    if (typeof profile?.name !== 'string' || profile.display_name !== profile.name) return false
    name = profile.name.trim().normalize('NFC')
  } catch {
    return false
  }
  if (
    !name ||
    Array.from(name).length > 40 ||
    /[\u0000-\u001f\u007f-\u009f]/.test(name) ||
    /[^\s@]+@[^\s@]+\.[^\s@]+/.test(name)
  )
    return false

  await db
    .prepare(
      'UPDATE tori_identities SET funnel_profile_counted=1 WHERE pubkey=? AND disabled=0 AND funnel_profile_counted=0'
    )
    .bind(pubkey)
    .run()
  return true
}
