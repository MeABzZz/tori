import { verifyEvent, type Event, type EventTemplate } from 'nostr-tools'

type Statement = {
  bind(...values: (string | number)[]): Statement
  first<T>(): Promise<T | null>
  all?<T>(): Promise<{ results: T[] }>
  run(): Promise<unknown>
}
type Db = { prepare(sql: string): Statement }
type IdentityRef = { pubkey: string }
type Payload = Record<string, unknown>
type FollowRow = { revision: number; event: string | null }
const key = /^[0-9a-f]{64}$/
const routes = new Set(['follow-list', 'follow-change', 'follow-alert', 'follow-inbox'])
export const isToriFollowRoute = (route: string) => routes.has(route)

export class FollowError extends Error {
  constructor(
    readonly status: number,
    readonly code: string
  ) {
    super(code)
  }
}

function followEvent(candidate: unknown, actor: string): Event | null {
  if (!candidate || typeof candidate !== 'object') return null
  const event = candidate as Event
  if (
    event.kind !== 3 ||
    event.pubkey !== actor ||
    !Number.isSafeInteger(event.created_at) ||
    event.created_at < 0 ||
    event.created_at >= Math.floor(Date.now() / 1000) + 300 ||
    typeof event.content !== 'string' ||
    event.content.length > 20_000 ||
    !Array.isArray(event.tags) ||
    event.tags.length > 2000 ||
    event.tags.some(
      (t) =>
        !Array.isArray(t) ||
        t.length === 0 ||
        t.length > 12 ||
        t.some((part) => typeof part !== 'string' || part.length > 4096)
    )
  )
    return null
  try {
    return verifyEvent(event) ? event : null
  } catch {
    return null
  }
}
function storedEvent(row: FollowRow | null, actor: string): Event | null {
  if (!row?.event) return null
  const event = followEvent(JSON.parse(row.event), actor)
  if (!event) throw new FollowError(503, 'unavailable')
  return event
}
function newest(stored: Event | null, prior: Event | null) {
  if (!stored) return prior
  if (!prior) return stored
  if (
    prior.created_at > stored.created_at ||
    (prior.created_at === stored.created_at && prior.id < stored.id)
  )
    return prior
  return stored
}
const hasFollow = (event: Event | null, target: string) =>
  event?.tags.some((tag) => tag[0] === 'p' && tag[1] === target) ?? false

function readFollow(db: Db, actor: string) {
  return db
    .prepare('SELECT revision,event FROM tori_follow_lists WHERE pubkey=?')
    .bind(actor)
    .first<FollowRow>()
}

async function alertCurrentFollow(db: Db, actor: string, target: string, revision: number) {
  await db
    .prepare(
      `
    INSERT INTO tori_follow_alerts(recipient, actor, created_at)
    SELECT ?, i.pubkey, unixepoch() FROM tori_identities i
    JOIN tori_follow_lists l ON l.pubkey = i.pubkey AND l.revision = ?
    JOIN tori_identities recipient ON recipient.pubkey = ? AND recipient.disabled = 0
    WHERE i.pubkey = ? AND i.disabled = 0
    ON CONFLICT(recipient,actor) DO NOTHING
  `
    )
    .bind(target, revision, target, actor)
    .run()
}

export async function toriFollowAction(
  db: Db,
  route: string,
  identity: IdentityRef,
  input: Payload,
  sign: (draft: EventTemplate) => Promise<Event>
) {
  const actor = identity.pubkey
  if (input.pubkey !== actor) throw new FollowError(403, 'not_allowed')
  if (route === 'follow-list') {
    const row = await readFollow(db, actor)
    return { event: storedEvent(row, actor), revision: row?.revision ?? 0 }
  }
  if (route === 'follow-inbox') {
    const statement = db
      .prepare(
        `SELECT f.actor, f.created_at FROM tori_follow_alerts f
      JOIN tori_identities i ON i.pubkey=f.actor AND i.disabled=0
      WHERE f.recipient=? ORDER BY f.created_at DESC, f.actor LIMIT ?`
      )
      .bind(actor, 50)
    if (!statement.all) throw new FollowError(503, 'unavailable')
    return { alerts: (await statement.all<{ actor: string; created_at: number }>()).results }
  }
  const target = input.target
  if (typeof target !== 'string' || !key.test(target) || target === actor)
    throw new FollowError(400, 'invalid_input')
  if (route === 'follow-alert') {
    const event = followEvent(input.event, actor)
    const row = await readFollow(db, actor)
    if (!row || !event || storedEvent(row, actor)?.id !== event.id || !hasFollow(event, target))
      throw new FollowError(400, 'invalid_input')
    await alertCurrentFollow(db, actor, target, row.revision)
    return { ok: true }
  }
  if (route !== 'follow-change' || typeof input.follow !== 'boolean')
    throw new FollowError(400, 'invalid_input')
  const previous = input.previous == null ? null : followEvent(input.previous, actor)
  if (input.previous != null && !previous) throw new FollowError(400, 'invalid_input')

  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await readFollow(db, actor)
    const persisted = storedEvent(row, actor)
    const base = newest(persisted, previous)
    const changed = hasFollow(base, target) !== input.follow
    if (row && persisted?.id === base?.id && !changed) {
      if (!persisted) return { event: null, added: false, revision: row.revision }
      return { event: persisted, added: false, revision: row.revision }
    }
    // On first recovery, preserve a verified relay list rather than recreating it.
    const tags = (base?.tags ?? []).filter((tag) => tag[0] !== 'p' || tag[1] !== target)
    if (input.follow) tags.push(['p', target])
    if (tags.length > 2000) throw new FollowError(400, 'invalid_input')
    const event =
      !changed && base
        ? base
        : await sign({
            kind: 3,
            content: base?.content ?? '',
            tags,
            created_at: Math.max(Math.floor(Date.now() / 1000), (base?.created_at ?? 0) + 1)
          })
    const saved = row
      ? await db
          .prepare(
            `
      UPDATE tori_follow_lists SET revision=revision+1,event=? WHERE pubkey=? AND revision=?
      RETURNING revision
    `
          )
          .bind(JSON.stringify(event), actor, row.revision)
          .first<{ revision: number }>()
      : await db
          .prepare(
            `
        INSERT INTO tori_follow_lists(pubkey,revision,event) VALUES(?,1,?)
        ON CONFLICT(pubkey) DO NOTHING RETURNING revision
      `
          )
          .bind(actor, JSON.stringify(event))
          .first<{ revision: number }>()
    if (!saved) continue
    const added = changed && input.follow
    if (added) {
      // Follow-list consistency does not depend on an in-app notification write.
      await alertCurrentFollow(db, actor, target, saved.revision).catch(() => {})
    }
    return { event, added, revision: saved.revision }
  }
  throw new FollowError(409, 'try_again')
}
