import { finalizeEvent, generateSecretKey, getPublicKey, type EventTemplate } from 'nostr-tools'

import { recordAnonymousFunnelStep, recordCompletedToriProfile } from './tori-signup-funnel'

import { FollowError, isToriFollowRoute, toriFollowAction } from './tori-follow'

type Statement = {
  bind(...values: (string | number)[]): Statement
  first<T>(): Promise<T | null>
  all?<T>(): Promise<{ results: T[] }>
  run(): Promise<unknown>
}
export type Env = {
  TORI_DB: { prepare(sql: string): Statement }
  TORI_AUTH_ORIGIN: string
  TORI_AUTH_ENABLED: string
  TORI_FUNNEL_ENABLED?: string
  TORI_PUBLIC_SIGNUP?: string
  TORI_AUTH_OPEN_SIGNUP?: string
  TORI_GOOGLE_ENABLED?: string
  TORI_TURNSTILE_SITE_KEY?: string
  TORI_SUPABASE_URL: string
  TORI_SUPABASE_PUBLIC_KEY: string
  TORI_KEY_ENCRYPTION_KEY: string
}

const cookie = '__Host-tori_session'
const oauthCookie = '__Host-tori_oauth_pkce'
const callbackPath = '/api/tori-auth/oauth/callback'
const continuePath = '/api/tori-auth/oauth/continue'
const maxAge = 7 * 86400
const encoder = new TextEncoder()
const supportedKinds = new Set([0, 1, 3, 5, 6, 7, 16, 1111, 1984, 10002, 10063, 24242])
const blossomUploadKind = 24242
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
  return cookieValue(req, cookie)
}
function cookieValue(req: Request, name: string) {
  const value = req.headers
    .get('Cookie')
    ?.split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(name + '='))
    ?.slice(name.length + 1)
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
  // Expiry must mean removal too; window-scoped counters are not a history.
  // Work is bounded and cleanup failure must not block sign-in.
  if (row.hits === 1) {
    await env.TORI_DB.prepare(
      'DELETE FROM tori_rate WHERE bucket IN (SELECT bucket FROM tori_rate WHERE expires_at<=? ORDER BY expires_at LIMIT 32)'
    )
      .bind(now)
      .run()
      .catch(() => {})
  }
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
async function supabase(
  env: Env,
  route: 'otp' | 'verify' | 'token?grant_type=pkce',
  data: object,
  fetcher: typeof fetch
) {
  const endpoint = new URL('/auth/v1/' + route, env.TORI_SUPABASE_URL)
  if (endpoint.protocol !== 'https:') throw new Error('Invalid auth provider configuration')
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8_000)
  try {
    return await fetcher(endpoint.toString(), {
      method: 'POST',
      // Never forward the auth API key or code to a redirected origin.
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        apikey: env.TORI_SUPABASE_PUBLIC_KEY
      },
      body: JSON.stringify(data)
    })
  } finally {
    clearTimeout(timeout)
  }
}

function publicSignup(env: Env) {
  return (env.TORI_PUBLIC_SIGNUP ?? env.TORI_AUTH_OPEN_SIGNUP) === '1'
}
function googleEnabled(env: Env) {
  return publicSignup(env) && env.TORI_GOOGLE_ENABLED === '1'
}
function assertChallengeConfigured(env: Env) {
  if (publicSignup(env) && !env.TORI_TURNSTILE_SITE_KEY) throw new HttpError(503, 'unavailable')
}
function verifiedByProvider(env: Env, input: Body) {
  if (!publicSignup(env)) return {}
  assertChallengeConfigured(env)
  if (typeof input.challenge !== 'string' || !input.challenge || input.challenge.length > 2048)
    throw new HttpError(400, 'challenge_required')
  // The Supabase project verifies the Turnstile token. It is single-use;
  // do not separately consume it against Cloudflare Siteverify.
  return { gotrue_meta_security: { captcha_token: input.challenge } }
}
async function checkProviderResponse(result: Response, enforceCaptcha: boolean) {
  if (result.status >= 500) throw new HttpError(503, 'unavailable')
  if (!enforceCaptcha || result.ok) return
  if (result.status === 429) throw new HttpError(429, 'rate_limited')
  const detail = (await result
    .clone()
    .json()
    .catch(() => null)) as { code?: string; error_code?: string } | null
  if (detail?.code === 'captcha_failed' || detail?.error_code === 'captcha_failed')
    throw new HttpError(400, 'challenge_required')
}
function redirect(location: string, cookies: string[]) {
  const headers = new Headers({
    Location: location,
    'Cache-Control': 'no-store, private',
    'Referrer-Policy': 'no-referrer'
  })
  for (const value of cookies) headers.append('Set-Cookie', value)
  return new Response(null, { status: 303, headers })
}
function pkceCookie(value: string, age: number) {
  return `${oauthCookie}=${value}; Max-Age=${age}; Path=/; Secure; HttpOnly; SameSite=Lax`
}
async function startGoogle(req: Request, env: Env) {
  if (req.method !== 'POST' || req.headers.get('Origin') !== env.TORI_AUTH_ORIGIN)
    throw new HttpError(403, 'not_allowed')
  await limit(env, 'google-start:' + (req.headers.get('CF-Connecting-IP') || 'unknown'), 20, 900)
  const verifier = hex(crypto.getRandomValues(new Uint8Array(32)))
  // Confirm the first-party cookie survives the same-origin handoff before
  // asking Google to authenticate. A missing verifier must always fail closed.
  return redirect(continuePath, [pkceCookie(verifier, 300)])
}
function googleFailure(env: Env, type: string) {
  const marker =
    env.TORI_AUTH_ORIGIN === 'https://tori-auth-stage.tori-suriname-preview.pages.dev'
      ? '&tori-test=' + encodeURIComponent(type)
      : ''
  return redirect('/?tori-auth=failed' + marker, [pkceCookie('', 0)])
}
async function continueGoogle(req: Request, env: Env) {
  const verifier = cookieValue(req, oauthCookie)
  if (req.method !== 'GET' || !verifier) return googleFailure(env, 'handoff-missing')
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(verifier)))
  const challenge = b64(hash).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  const go = new URL('/auth/v1/authorize', env.TORI_SUPABASE_URL)
  if (go.protocol !== 'https:') throw new HttpError(503, 'unavailable')
  go.search = new URLSearchParams({
    provider: 'google',
    redirect_to: new URL(callbackPath, env.TORI_AUTH_ORIGIN).toString(),
    code_challenge: challenge,
    code_challenge_method: 's256'
  }).toString()
  return redirect(go.toString(), [])
}
async function finishGoogle(req: Request, env: Env, fetcher: typeof fetch) {
  let checkpoint = 'callback-context'
  const cleared = pkceCookie('', 0)
  try {
    const url = new URL(req.url)
    const verifier = cookieValue(req, oauthCookie)
    const code = url.searchParams.get('code')
    if (req.method !== 'GET' || !code || code.length > 250)
      return googleFailure(env, 'missing-code')
    if (!verifier) return googleFailure(env, 'missing-proof')
    checkpoint = 'callback-rate'
    await limit(
      env,
      'google-callback:' + (req.headers.get('CF-Connecting-IP') || 'unknown'),
      40,
      900
    )
    checkpoint = 'callback-exchange'
    const result = await supabase(
      env,
      'token?grant_type=pkce',
      {
        auth_code: code,
        code_verifier: verifier
      },
      fetcher
    )
    if (result.status >= 300 && result.status < 400) return googleFailure(env, 'provider-redirect')
    if (!result.ok) return googleFailure(env, 'provider-rejected')
    checkpoint = 'callback-identity'
    const { user } = (await result.json()) as {
      user?: { id?: string; email?: string; email_confirmed_at?: string }
    }
    if (!user?.id || !user.email || !user.email_confirmed_at)
      return googleFailure(env, 'identity-unverified')
    checkpoint = 'callback-session'
    const { cookie } = await establishSession(req, env, user.id)
    checkpoint = 'callback-response'
    // Keep the callback marker understood by the live and cached PWA shell.
    return redirect('/?tori-auth=ready', [cleared, cookie])
  } catch (error) {
    const type =
      checkpoint === 'callback-exchange' && error instanceof Error
        ? error.name === 'AbortError'
          ? '-timeout'
          : /illegal invocation|not a function/i.test(error.message)
            ? '-runtime'
            : /fetch|network|connect|tls/i.test(error.message)
              ? '-network'
              : '-runtime'
        : ''
    return googleFailure(env, checkpoint + type)
  }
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
async function establishSession(req: Request, env: Env, id: string) {
  const identity = await ensureIdentity(env, id)
  if (identity.disabled) throw new HttpError(401, 'invalid_code')
  const old = sessionToken(req)
  const session = hex(crypto.getRandomValues(new Uint8Array(32)))
  await env.TORI_DB.prepare(
    'INSERT INTO tori_sessions(token_hash,auth_id,expires_at) VALUES(?,?,?)'
  )
    .bind(await digest(session), id, Math.floor(Date.now() / 1000) + maxAge)
    .run()
  if (old)
    await env.TORI_DB.prepare('DELETE FROM tori_sessions WHERE token_hash=?')
      .bind(await digest(old))
      .run()
  return { pubkey: identity.pubkey, cookie: sessionCookie(session, maxAge) }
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
// Blossom upload grants are never arbitrary signing requests. Match the upload
// SDK's one-file, time-limited grant without enabling delete/list/download.
function isBlossomUpload(draft: EventTemplate, now: number) {
  const { tags, created_at } = draft
  if (tags.length !== 3 || tags.some((tag) => tag.length !== 2)) return false
  const values = new Map(tags.map(([name, value]) => [name, value]))
  const expires = values.get('expiration') ?? ''
  return (
    values.get('t') === 'upload' &&
    keyPattern.test(values.get('x') ?? '') &&
    /^\d{1,12}$/.test(expires) &&
    Number(expires) > now &&
    Number(expires) <= created_at + 3600 &&
    created_at >= now - 300
  )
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
    ) ||
    (draft.kind === blossomUploadKind && !isBlossomUpload(draft, now))
  )
    throw new HttpError(400, 'unsupported_event')
  return {
    kind: draft.kind,
    created_at: draft.created_at,
    content: draft.content,
    tags: draft.tags
  }
}

export async function handler(
  req: Request,
  env: Env,
  fetcher: typeof fetch = globalThis.fetch.bind(globalThis)
) {
  try {
    const url = new URL(req.url)
    if (env.TORI_AUTH_ENABLED !== '1' || !env.TORI_DB || url.origin !== env.TORI_AUTH_ORIGIN)
      return json({ error: 'unavailable' }, 503)
    const route = url.pathname.replace(/^\/api\/tori-auth\//, '')
    if (route === 'oauth/start' || route === 'oauth/continue' || route === 'oauth/callback') {
      if (!googleEnabled(env)) throw new HttpError(404, 'not_found')
      assertChallengeConfigured(env)
      if (route === 'oauth/start') return await startGoogle(req, env)
      if (route === 'oauth/continue') return await continueGoogle(req, env)
      return await finishGoogle(req, env, fetcher)
    }
    if (req.method === 'GET' && route === 'directory') {
      const after = url.searchParams.get('after') ?? ''
      if (after && !keyPattern.test(after)) throw new HttpError(400, 'invalid_input')
      await limit(env, 'directory:' + (req.headers.get('CF-Connecting-IP') || 'unknown'), 120, 60)
      const statement = env.TORI_DB.prepare(
        `
        SELECT pubkey FROM (
          SELECT pubkey FROM tori_identities WHERE disabled=0 AND pubkey>?
          UNION
          SELECT p.pubkey FROM tori_preview_members p WHERE p.disabled=0 AND p.pubkey>?
            AND NOT EXISTS (SELECT 1 FROM tori_identities i WHERE i.pubkey=p.pubkey AND i.disabled=1)
        ) ORDER BY pubkey LIMIT ?
      `
      ).bind(after, after, 101)
      if (!statement.all) throw new HttpError(503, 'unavailable')
      const { results } = await statement.all<{ pubkey: string }>()
      const pubkeys = results.slice(0, 100).map((row) => row.pubkey)
      return json({ pubkeys, next: results.length > 100 ? pubkeys[99] : null })
    }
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
      assertChallengeConfigured(env)
      return json({
        enabled: true,
        ...(publicSignup(env)
          ? { siteKey: env.TORI_TURNSTILE_SITE_KEY, google: googleEnabled(env) }
          : {})
      })
    }
    if (req.method !== 'POST') return json({ error: 'not_found' }, 404)
    if (req.headers.get('Origin') !== env.TORI_AUTH_ORIGIN)
      return json({ error: 'not_allowed' }, 403)
    const input = await body(req)
    if (route === 'signup-funnel' || route === 'profile-completed') {
      if (env.TORI_FUNNEL_ENABLED !== '1') return json({ error: 'not_found' }, 404)
      if (req.headers.get('Sec-GPC') === '1' || req.headers.get('DNT') === '1') {
        return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
      }
      const accepted =
        route === 'signup-funnel'
          ? await recordAnonymousFunnelStep(env.TORI_DB, input)
          : await recordCompletedToriProfile(
              env.TORI_DB,
              (await readSession(env, req)).pubkey,
              input.event
            )
      if (!accepted) return json({ error: 'invalid_input' }, 400)
      return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
    }

    const ip = req.headers.get('CF-Connecting-IP') || 'unknown'
    if (route === 'start') {
      const email = emailFrom(input)
      await limit(env, 'start-ip:' + ip, 20, 3600)
      const challenge = verifiedByProvider(env, input)
      if (!publicSignup(env)) {
        await limit(env, 'start-email:' + email, 5, 3600)
        if (!(await isInvited(env, email))) return json({ ok: true })
      }
      const result = await supabase(
        env,
        'otp',
        { email, create_user: publicSignup(env), ...challenge },
        fetcher
      )
      await checkProviderResponse(result, publicSignup(env))
      return json({ ok: true })
    }
    if (route === 'verify') {
      const email = emailFrom(input)
      const token = typeof input.code === 'string' ? input.code : ''
      if (!(publicSignup(env) ? /^\d{8}$/ : /^\d{6}$/).test(token))
        throw new HttpError(400, 'invalid_input')
      await limit(env, 'verify-ip:' + ip, 40, 3600)
      const challenge = verifiedByProvider(env, input)
      if (!publicSignup(env)) {
        await limit(env, 'verify-email:' + email, 10, 900)
        if (!(await isInvited(env, email))) throw new HttpError(401, 'invalid_code')
      }
      const result = await supabase(
        env,
        'verify',
        { email, token, type: 'email', ...challenge },
        fetcher
      )
      await checkProviderResponse(result, publicSignup(env))
      if (!result.ok) throw new HttpError(401, 'invalid_code')
      const verified = (await result.json()) as {
        user?: { id?: string; email?: string; email_confirmed_at?: string }
      }
      const user = verified.user
      if (!user?.id || !user.email_confirmed_at || user.email?.toLowerCase() !== email)
        throw new HttpError(401, 'invalid_code')
      const created = await establishSession(req, env, user.id)
      return json({ pubkey: created.pubkey }, 200, created.cookie)
    }
    if (isToriFollowRoute(route)) {
      const identity = await readSession(env, req)
      await limit(env, route + ':' + identity.auth_id, route === 'follow-change' ? 30 : 120, 60)
      try {
        return json(
          await toriFollowAction(env.TORI_DB, route, identity, input, async (draft) => {
            const raw = await open(identity, env)
            try {
              if (getPublicKey(raw) !== identity.pubkey)
                throw new Error('Signing vault identity mismatch')
              return finalizeEvent(checkedDraft(draft), raw)
            } finally {
              raw.fill(0)
            }
          })
        )
      } catch (error) {
        if (error instanceof FollowError) throw new HttpError(error.status, error.code)
        throw error
      }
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
