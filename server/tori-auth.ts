import { finalizeEvent, generateSecretKey, getPublicKey, type EventTemplate } from 'nostr-tools'

type Statement = {
  bind(...values: (string | number)[]): Statement
  first<T>(): Promise<T | null>
  run(): Promise<unknown>
}
export type Env = {
  TORI_DB: { prepare(sql: string): Statement }
  TORI_AUTH_ORIGIN: string
  TORI_AUTH_ENABLED: string
  TORI_SUPABASE_URL: string
  TORI_SUPABASE_PUBLIC_KEY: string
  TORI_KEY_ENCRYPTION_KEY: string
}

const cookie = '__Host-tori_session'
const maxAge = 7 * 86400
const encoder = new TextEncoder()
const supportedKinds = new Set([0, 1, 3, 5, 6, 7, 16, 1111, 1984, 10002])
const keyPattern = /^[a-f0-9]{64}$/
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
type Identity = { auth_id: string; pubkey: string; sealed_key: string; disabled: number }
type Body = Record<string, unknown>
class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string
  ) {
    super(code)
  }
}

function json(data: object, status = 200, setCookie?: string) {
  return Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff',
      ...(setCookie ? { 'Set-Cookie': setCookie } : {})
    }
  })
}
function sessionCookie(value: string, age: number) {
  return `${cookie}=${value}; Max-Age=${age}; Path=/; Secure; HttpOnly; SameSite=Strict`
}
function sessionToken(req: Request) {
  const value = req.headers
    .get('Cookie')
    ?.split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(cookie + '='))
    ?.slice(cookie.length + 1)
  return value && keyPattern.test(value) ? value : null
}
const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
async function digest(value: string) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))))
}
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const unb64 = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0))

async function encryptionKey(env: Env) {
  const raw = unb64(env.TORI_KEY_ENCRYPTION_KEY)
  if (raw.length !== 32) throw new Error('Invalid signing vault configuration')
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}
async function seal(raw: Uint8Array<ArrayBuffer>, id: string, env: Env) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode('tori:v1:' + id) },
    await encryptionKey(env),
    raw
  )
  return `v1.${b64(iv)}.${b64(new Uint8Array(encrypted))}`
}
async function open(identity: Identity, env: Env) {
  const [v, iv, cipher] = identity.sealed_key.split('.')
  if (v !== 'v1' || !iv || !cipher) throw new Error('Unsupported signing vault format')
  return new Uint8Array(
    await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: unb64(iv),
        additionalData: encoder.encode('tori:v1:' + identity.auth_id)
      },
      await encryptionKey(env),
      unb64(cipher)
    )
  )
}
async function body(req: Request): Promise<Body> {
  if (!req.headers.get('Content-Type')?.startsWith('application/json'))
    throw new HttpError(415, 'invalid_input')
  const reader = req.body?.getReader()
  if (!reader) throw new HttpError(400, 'invalid_input')
  const decoder = new TextDecoder()
  let total = 0
  let data = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.length
      if (total > 64 * 1024) {
        await reader.cancel()
        throw new HttpError(413, 'invalid_input')
      }
      data += decoder.decode(value, { stream: true })
    }
    const parsed = JSON.parse(data + decoder.decode())
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error()
    return parsed
  } catch (error) {
    if (error instanceof HttpError) throw error
    throw new HttpError(400, 'invalid_input')
  } finally {
    reader.releaseLock()
  }
}
async function limit(env: Env, key: string, limit: number, seconds: number) {
  const now = Math.floor(Date.now() / 1000)
  const start = Math.floor(now / seconds) * seconds
  const row = await env.TORI_DB.prepare(
    'INSERT INTO tori_rate(bucket,hits,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits'
  )
    .bind(await digest(key + ':' + start), start + seconds)
    .first<{ hits: number }>()
  if (!row || row.hits > limit) throw new HttpError(429, 'rate_limited')
}
function emailFrom(input: Body) {
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  if (email.length > 254 || !emailPattern.test(email)) throw new HttpError(400, 'invalid_input')
  return email
}
async function isInvited(env: Env, email: string) {
  return !!(await env.TORI_DB.prepare('SELECT 1 FROM tori_invites WHERE email_hash=? AND revoked=0')
    .bind(await digest(email))
    .first())
}
async function supabase(env: Env, route: 'otp' | 'verify', data: object, fetcher: typeof fetch) {
  const endpoint = new URL('/auth/v1/' + route, env.TORI_SUPABASE_URL)
  if (endpoint.protocol !== 'https:') throw new Error('Invalid auth provider configuration')
  return fetcher(endpoint, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    headers: {
      'Content-Type': 'application/json',
      apikey: env.TORI_SUPABASE_PUBLIC_KEY
    },
    body: JSON.stringify(data)
  })
}
async function readIdentity(env: Env, id: string) {
  return env.TORI_DB.prepare('SELECT * FROM tori_identities WHERE auth_id=?')
    .bind(id)
    .first<Identity>()
}
async function ensureIdentity(env: Env, id: string) {
  const existing = await readIdentity(env, id)
  if (existing) return existing
  const generated = generateSecretKey()
  const raw = Uint8Array.from(generated)
  generated.fill(0)
  try {
    await env.TORI_DB.prepare(
      'INSERT INTO tori_identities (auth_id,pubkey,sealed_key) VALUES(?,?,?) ON CONFLICT(auth_id) DO NOTHING'
    )
      .bind(id, getPublicKey(raw), await seal(raw, id, env))
      .run()
  } finally {
    raw.fill(0)
  }
  const identity = await readIdentity(env, id)
  if (!identity) throw new Error('Identity was not persisted')
  return identity
}
async function readSession(env: Env, req: Request) {
  const token = sessionToken(req)
  if (!token) throw new HttpError(401, 'session_expired')
  const identity = await env.TORI_DB.prepare(
    'SELECT i.* FROM tori_sessions s JOIN tori_identities i ON i.auth_id=s.auth_id WHERE s.token_hash=? AND s.expires_at>? AND i.disabled=0'
  )
    .bind(await digest(token), Math.floor(Date.now() / 1000))
    .first<Identity>()
  if (!identity) throw new HttpError(401, 'session_expired')
  return identity
}
function checkedDraft(value: unknown): EventTemplate {
  const draft = value as EventTemplate | null
  const now = Math.floor(Date.now() / 1000)
  if (
    !draft ||
    !supportedKinds.has(draft.kind) ||
    !Number.isInteger(draft.created_at) ||
    draft.created_at < now - 86400 ||
    draft.created_at > now + 300 ||
    typeof draft.content !== 'string' ||
    draft.content.length > 20_000 ||
    !Array.isArray(draft.tags) ||
    draft.tags.length > 2000 ||
    !draft.tags.every(
      (tag) =>
        Array.isArray(tag) &&
        tag.length > 0 &&
        tag.length <= 12 &&
        tag.every((part) => typeof part === 'string' && part.length <= 4096)
    )
  )
    throw new HttpError(400, 'unsupported_event')
  return {
    kind: draft.kind,
    created_at: draft.created_at,
    content: draft.content,
    tags: draft.tags
  }
}

export async function handler(req: Request, env: Env, fetcher: typeof fetch = fetch) {
  try {
    const url = new URL(req.url)
    if (env.TORI_AUTH_ENABLED !== '1' || !env.TORI_DB || url.origin !== env.TORI_AUTH_ORIGIN)
      return json({ error: 'unavailable' }, 503)
    const route = url.pathname.replace(/^\/api\/tori-auth\//, '')
    if (req.method === 'GET' && route === 'status') {
      if (
        !env.TORI_SUPABASE_PUBLIC_KEY?.trim() ||
        new URL(env.TORI_SUPABASE_URL).protocol !== 'https:'
      ) {
        throw new HttpError(503, 'unavailable')
      }
      await encryptionKey(env)
      // A bound database without its migration must not advertise live sign-in.
      await env.TORI_DB.prepare(
        'SELECT (SELECT 1 FROM tori_invites LIMIT 1), (SELECT 1 FROM tori_identities LIMIT 1), (SELECT 1 FROM tori_sessions LIMIT 1), (SELECT 1 FROM tori_rate LIMIT 1)'
      ).first()
      return json({ enabled: true })
    }
    if (req.method !== 'POST') return json({ error: 'not_found' }, 404)
    if (req.headers.get('Origin') !== env.TORI_AUTH_ORIGIN)
      return json({ error: 'not_allowed' }, 403)
    const input = await body(req)
    const ip = req.headers.get('CF-Connecting-IP') || 'unknown'
    if (route === 'start') {
      const email = emailFrom(input)
      await limit(env, 'start-ip:' + ip, 20, 3600)
      await limit(env, 'start-email:' + email, 5, 3600)
      // Only back-office provisioned users may request a code.
      if (!(await isInvited(env, email))) return json({ ok: true })
      const result = await supabase(env, 'otp', { email, create_user: false }, fetcher)
      if (result.status >= 500) throw new HttpError(503, 'unavailable')
      return json({ ok: true })
    }
    if (route === 'verify') {
      const email = emailFrom(input)
      const token = typeof input.code === 'string' ? input.code : ''
      if (!/^\d{6}$/.test(token)) throw new HttpError(400, 'invalid_input')
      await limit(env, 'verify-ip:' + ip, 40, 3600)
      await limit(env, 'verify-email:' + email, 10, 900)
      if (!(await isInvited(env, email))) throw new HttpError(401, 'invalid_code')
      const result = await supabase(env, 'verify', { email, token, type: 'email' }, fetcher)
      if (result.status >= 500) throw new HttpError(503, 'unavailable')
      if (!result.ok) throw new HttpError(401, 'invalid_code')
      const verified = (await result.json()) as {
        user?: { id?: string; email?: string; email_confirmed_at?: string }
      }
      const user = verified.user
      if (!user?.id || !user.email_confirmed_at || user.email?.toLowerCase() !== email)
        throw new HttpError(401, 'invalid_code')
      const identity = await ensureIdentity(env, user.id)
      if (identity.disabled) throw new HttpError(401, 'invalid_code')
      const old = sessionToken(req)
      if (old)
        await env.TORI_DB.prepare('DELETE FROM tori_sessions WHERE token_hash=?')
          .bind(await digest(old))
          .run()
      const session = hex(crypto.getRandomValues(new Uint8Array(32)))
      await env.TORI_DB.prepare(
        'INSERT INTO tori_sessions(token_hash,auth_id,expires_at) VALUES(?,?,?)'
      )
        .bind(await digest(session), user.id, Math.floor(Date.now() / 1000) + maxAge)
        .run()
      return json({ pubkey: identity.pubkey }, 200, sessionCookie(session, maxAge))
    }
    if (route === 'logout') {
      const token = sessionToken(req)
      if (token) {
        const identity = await readSession(env, req).catch((error) => {
          if (error instanceof HttpError && error.status === 401) return null
          throw error
        })
        if (identity && input.pubkey !== identity.pubkey) return json({ ok: true })
        await env.TORI_DB.prepare('DELETE FROM tori_sessions WHERE token_hash=?')
          .bind(await digest(token))
          .run()
      }
      return json({ ok: true }, 200, sessionCookie('', 0))
    }
    if (route === 'session' || route === 'sign') {
      const identity = await readSession(env, req)
      if (input.pubkey && input.pubkey !== identity.pubkey)
        throw new HttpError(401, 'session_expired')
      if (route === 'session') return json({ pubkey: identity.pubkey })
      if (input.pubkey !== identity.pubkey) throw new HttpError(400, 'invalid_input')
      await limit(env, 'sign:' + identity.auth_id, 90, 60)
      const draft = checkedDraft(input.event)
      const raw = await open(identity, env)
      try {
        if (getPublicKey(raw) !== identity.pubkey)
          throw new Error('Signing vault identity mismatch')
        return json({ event: finalizeEvent(draft, raw) })
      } finally {
        raw.fill(0)
      }
    }
    return json({ error: 'not_found' }, 404)
  } catch (error) {
    return error instanceof HttpError
      ? json({ error: error.code }, error.status)
      : json({ error: 'unavailable' }, 503)
  }
}
