import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { verifyEvent } from 'nostr-tools'
import { handler, type Env } from './tori-auth'

const origin = 'https://tori-staging.example'
function fixture() {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('../migrations/0001_tori_auth.sql', import.meta.url), 'utf8'))
  db.exec(
    readFileSync(new URL('../migrations/0003_tori_preview_directory.sql', import.meta.url), 'utf8')
  )
  db.prepare('INSERT INTO tori_invites(email_hash) VALUES (?)').run(
    createHash('sha256').update('a@example.com').digest('hex')
  )
  const env: Env = {
    TORI_AUTH_ORIGIN: origin,
    TORI_AUTH_ENABLED: '1',
    TORI_SUPABASE_URL: 'https://auth.example',
    TORI_SUPABASE_PUBLIC_KEY: 'test',
    TORI_KEY_ENCRYPTION_KEY: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString(
      'base64'
    ),
    TORI_DB: {
      prepare(sql) {
        return {
          bind(...args) {
            const st = db.prepare(sql)
            return {
              ...this,
              async first<T>() {
                return (st.get(...args) ?? null) as T | null
              },
              async all<T>() {
                return { results: st.all(...args) as T[] }
              },
              async run() {
                return st.run(...args)
              }
            }
          },
          async first<T>() {
            return (db.prepare(sql).get() ?? null) as T | null
          },
          async run() {
            return db.prepare(sql).run()
          }
        }
      }
    }
  }
  const used = new Set<string>()
  const auth = vi.fn<typeof fetch>(async (url, init) => {
    const input = JSON.parse(String(init?.body))
    if (String(url).endsWith('/otp')) {
      expect(input.create_user).toBe(false)
      return new Response('{}', { status: input.email === 'a@example.com' ? 200 : 400 })
    }
    if (
      input.email !== 'a@example.com' ||
      input.type !== 'email' ||
      !['123456', '234567'].includes(input.token) ||
      used.has(input.token)
    )
      return new Response('{}', { status: 400 })
    used.add(input.token)
    return Response.json({
      user: { id: 'verified-user-a', email: input.email, email_confirmed_at: '2026-12-17' }
    })
  })
  const post = (route: string, input: object, cookie = '', requestOrigin = origin) =>
    handler(
      new Request(origin + '/api/tori-auth/' + route, {
        method: 'POST',
        headers: { Origin: requestOrigin, 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify(input)
      }),
      env,
      auth
    )
  return { post, db, auth, env }
}

describe('Tori Pages email authentication', () => {
  it('advertises availability only if the backing database and configuration are ready', async () => {
    const { env, db, auth } = fixture()
    const status = () => handler(new Request(origin + '/api/tori-auth/status'), env, auth)
    expect(await (await status()).json()).toEqual({ enabled: true })
    db.exec('DROP TABLE tori_rate')
    expect((await status()).status).toBe(503)
    expect(auth).not.toHaveBeenCalled()
  })

  it('starts codes only for pre-provisioned users without disclosing whether an invite exists', async () => {
    const { post, auth } = fixture()
    expect(await (await post('start', { email: ' A@example.com ' })).json()).toEqual({ ok: true })
    expect(await (await post('start', { email: 'unknown@example.com' })).json()).toEqual({
      ok: true
    })
    expect(auth).toHaveBeenCalledTimes(1)
    expect((await post('verify', { email: 'unknown@example.com', code: '123456' })).status).toBe(
      401
    )
  })

  it('creates one identity, recovers it on another device, and signs the same pubkey', async () => {
    const { post, db } = fixture()
    const a = await post('verify', { email: 'a@example.com', code: '123456' })
    expect(a.status).toBe(200)
    const aId = await a.json()
    expect(Object.keys(aId)).toEqual(['pubkey'])
    const aSetCookie = a.headers.get('set-cookie')!
    expect(aSetCookie).toContain('Secure; HttpOnly; SameSite=Strict')
    const aCookie = aSetCookie.split(';')[0]
    expect((await post('verify', { email: 'a@example.com', code: '123456' })).status).toBe(401)
    const b = await post('verify', { email: 'a@example.com', code: '234567' })
    expect(b.status).toBe(200)
    expect(await b.json()).toEqual(aId)
    expect(db.prepare('SELECT COUNT(*) AS count FROM tori_identities').get()?.count).toBe(1)
    const bCookie = b.headers.get('set-cookie')!.split(';')[0]
    expect(bCookie).not.toEqual(aCookie)
    expect(await (await post('session', aId, bCookie)).json()).toEqual(aId)
    const draft = {
      kind: 1,
      content: 'Hallo Tori',
      tags: [],
      created_at: Math.floor(Date.now() / 1000)
    }
    const signed = await post('sign', { ...aId, event: draft }, bCookie)
    expect(signed.status).toBe(200)
    const { event } = await signed.json()
    expect(event).toMatchObject({ ...aId, ...draft })
    expect(verifyEvent(event)).toBe(true)
    expect((await post('sign', { ...aId, event: { ...draft, kind: 4 } }, bCookie)).status).toBe(400)
    expect((await post('sign', { pubkey: 'a'.repeat(64), event: draft }, bCookie)).status).toBe(401)
    expect(
      (await post('sign', { ...aId, event: draft }, bCookie, 'https://wrong.example')).status
    ).toBe(403)
    expect((await post('sign', { ...aId, event: draft })).status).toBe(401)
    await post('logout', aId, bCookie)
    expect((await post('session', aId, bCookie)).status).toBe(401)
    expect((await post('session', aId, aCookie)).status).toBe(200)
    db.exec('UPDATE tori_identities SET disabled=1')
    expect((await post('session', aId, aCookie)).status).toBe(401)
  })

  it('signs only short-lived, one-file media upload grants for the authenticated account', async () => {
    const { post } = fixture()
    const login = await post('verify', { email: 'a@example.com', code: '123456' })
    const { pubkey } = await login.json()
    const cookie = login.headers.get('set-cookie')!.split(';')[0]
    const now = Math.floor(Date.now() / 1000)
    const upload = {
      kind: 24242,
      created_at: now,
      content: 'Uploading media file',
      tags: [
        ['t', 'upload'],
        ['expiration', String(now + 3600)],
        ['x', 'a'.repeat(64)]
      ]
    }
    const request = (event: typeof upload) => post('sign', { pubkey, event }, cookie)
    const signed = await request(upload)
    expect(signed.status).toBe(200)
    const { event } = await signed.json()
    expect(event).toMatchObject({ ...upload, pubkey })
    expect(verifyEvent(event)).toBe(true)
    for (const tags of [
      [['t', 'delete'], ...upload.tags.slice(1)],
      [['t', 'list'], ...upload.tags.slice(1)],
      [upload.tags[0], ['expiration', String(now - 10)], upload.tags[2]],
      [upload.tags[0], ['expiration', String(now + 86400)], upload.tags[2]],
      upload.tags.slice(0, 2),
      [...upload.tags, ['x', 'b'.repeat(64)]]
    ]) {
      expect((await request({ ...upload, tags })).status).toBe(400)
    }
    expect((await post('sign', { pubkey, event: upload })).status).toBe(401)
  })

  it('does not contact email provider past the rate limit or when signups are disabled', async () => {
    const { post, auth, env } = fixture()
    for (let i = 0; i < 5; i++)
      expect((await post('start', { email: 'a@example.com' })).status).toBe(200)
    expect((await post('start', { email: 'a@example.com' })).status).toBe(429)
    expect(auth).toHaveBeenCalledTimes(5)
    env.TORI_AUTH_ENABLED = '0'
    expect((await post('start', { email: 'b@example.com' })).status).toBe(503)
    expect(auth).toHaveBeenCalledTimes(5)
  })
})

describe('Tori signup funnel', () => {
  function funnelFixture() {
    const f = fixture()
    f.db.exec(
      readFileSync(new URL('../migrations/0002_tori_signup_funnel.sql', import.meta.url), 'utf8')
    )
    return f
  }

  it('counts anonymous steps without account data and honors opt-out, origin, and rollout controls', async () => {
    const { post, db, env } = funnelFixture()
    expect((await post('signup-funnel', { step: 'visit' })).status).toBe(404)
    env.TORI_FUNNEL_ENABLED = '1'
    expect((await post('signup-funnel', { step: 'visit' })).status).toBe(204)
    expect((await post('signup-funnel', { step: 'signup_start' })).status).toBe(204)
    expect((await post('signup-funnel', { step: 'profile_complete' })).status).toBe(400)
    expect((await post('signup-funnel', { step: 'visit', email: 'a@example.com' })).status).toBe(
      400
    )
    expect(
      (await post('signup-funnel', { step: 'visit' }, '', 'https://wrong.example')).status
    ).toBe(403)
    const gpc = await handler(
      new Request(origin + '/api/tori-auth/signup-funnel', {
        method: 'POST',
        headers: { Origin: origin, 'Content-Type': 'application/json', 'Sec-GPC': '1' },
        body: JSON.stringify({ step: 'visit' })
      }),
      env
    )
    expect(gpc.status).toBe(204)
    expect(db.prepare('SELECT step, total FROM tori_signup_funnel ORDER BY step').all()).toEqual([
      { step: 'signup_start', total: 1 },
      { step: 'visit', total: 1 }
    ])
  })

  it('counts a signed initial profile once across sessions, not OTP, login, or profile signing alone', async () => {
    const { post, db, env } = funnelFixture()
    env.TORI_FUNNEL_ENABLED = '1'
    await post('start', { email: 'a@example.com' })
    const a = await post('verify', { email: 'a@example.com', code: '123456' })
    const aId = await a.json()
    const aCookie = a.headers.get('set-cookie')!.split(';')[0]
    const b = await post('verify', { email: 'a@example.com', code: '234567' })
    const bCookie = b.headers.get('set-cookie')!.split(';')[0]
    const draft = {
      kind: 0,
      content: JSON.stringify({ name: 'Testa', display_name: 'Testa' }),
      tags: [],
      created_at: Math.floor(Date.now() / 1000)
    }
    const signed = await post('sign', { ...aId, event: draft }, aCookie)
    expect(signed.status).toBe(200)
    const { event } = await signed.json()
    expect(db.prepare('SELECT * FROM tori_signup_funnel').all()).toHaveLength(0)
    expect((await post('profile-completed', { event })).status).toBe(401)
    expect(
      (await post('profile-completed', { event: { ...event, content: '{}' } }, aCookie)).status
    ).toBe(400)
    const completion = await Promise.all([
      post('profile-completed', { event }, aCookie),
      post('profile-completed', { event }, bCookie)
    ])
    expect(completion.map((res) => res.status)).toEqual([204, 204])
    expect(db.prepare('SELECT step, total FROM tori_signup_funnel').all()).toEqual([
      { step: 'profile_complete', total: 1 }
    ])
    expect(db.prepare('SELECT funnel_profile_counted FROM tori_identities').get()).toEqual({
      funnel_profile_counted: 1
    })
  })
})

describe('Recovered public signup paths', () => {
  const publicEnv = {
    TORI_PUBLIC_SIGNUP: '1',
    TORI_GOOGLE_ENABLED: '1',
    TORI_TURNSTILE_SITE_KEY: 'public-test-sitekey'
  }

  it('protects public email signup with Turnstile and verifies eight-digit codes', async () => {
    const { env, db } = fixture()
    Object.assign(env, publicEnv)
    const provider = vi.fn<typeof fetch>(async (url, init) => {
      const path = new URL(String(url)).pathname
      const input = JSON.parse(String(init?.body))
      const captcha = input.gotrue_meta_security?.captcha_token
      if (captcha === 'no') return Response.json({ error_code: 'captcha_failed' }, { status: 400 })
      expect(captcha).toBe(path.endsWith('/otp') ? 'otp-challenge' : 'verify-challenge')
      expect(input.email).toBe('new@example.com')
      if (path === '/auth/v1/otp') {
        expect(input.create_user).toBe(true)
        return Response.json({})
      }
      expect(input.token).toBe('12345678')
      return Response.json({
        user: { id: 'public-fixture', email: input.email, email_confirmed_at: '2026-12-21' }
      })
    })
    const request = (path: string, data: object) =>
      handler(
        new Request(origin + '/api/tori-auth/' + path, {
          method: 'POST',
          headers: { Origin: origin, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'new@example.com', ...data })
        }),
        env,
        provider
      )
    expect((await request('start', {})).status).toBe(400)
    expect(provider).not.toHaveBeenCalled()
    expect((await request('start', { challenge: 'no' })).status).toBe(400)
    expect((await request('start', { challenge: 'otp-challenge' })).status).toBe(200)
    expect(
      (await request('verify', { code: '123456', challenge: 'verify-challenge' })).status
    ).toBe(400)
    const completed = await request('verify', { code: '12345678', challenge: 'verify-challenge' })
    expect(completed.status).toBe(200)
    expect(completed.headers.get('set-cookie')).toContain('__Host-tori_session=')
    expect(db.prepare('SELECT COUNT(*) as n FROM tori_identities').get()?.n).toBe(1)
  })

  it('does not tell people a code was sent or invalid when the public provider throttled', async () => {
    const { env } = fixture()
    Object.assign(env, publicEnv)
    const provider = vi.fn<typeof fetch>(async () => new Response('{}', { status: 429 }))
    for (const route of ['start', 'verify']) {
      const response = await handler(
        new Request(origin + '/api/tori-auth/' + route, {
          method: 'POST',
          headers: { Origin: origin, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'new@example.com', challenge: 'test', code: '12345678' })
        }),
        env,
        provider
      )
      expect(response.status).toBe(429)
      expect(await response.json()).toEqual({ error: 'rate_limited' })
    }
  })

  it('keeps live rate buckets and removes expired ones during normal use', async () => {
    const { env, db, post } = fixture()
    Object.assign(env, publicEnv)
    const insert = db.prepare('INSERT INTO tori_rate (bucket, hits, expires_at) VALUES (?, ?, ?)')
    insert.run('expired-fixture', 1, 1)
    insert.run('active-fixture', 1, Math.floor(Date.now() / 1000) + 3600)
    expect((await post('start', { email: 'a@example.com' })).status).toBe(400)
    expect(
      db.prepare('SELECT 1 FROM tori_rate WHERE bucket=?').get('expired-fixture')
    ).toBeUndefined()
    expect(db.prepare('SELECT 1 FROM tori_rate WHERE bucket=?').get('active-fixture')).toBeDefined()
    // The rejected challenge may consume an IP slot, but not the recipient's quota.
    expect(db.prepare('SELECT COUNT(*) AS n FROM tori_rate').get()?.n).toBe(2)
  })

  it('starts Google with a same-origin POST, redeems PKCE and reuses the verified account', async () => {
    const { env, db, post } = fixture()
    const email = await post('verify', { email: 'a@example.com', code: '123456' })
    const active = await email.json()
    Object.assign(env, publicEnv)
    const request = (path: string, init?: RequestInit) =>
      new Request(origin + '/api/tori-auth/oauth/' + path, init)
    const start = (originHeader: string) =>
      handler(request('start', { method: 'POST', headers: { Origin: originHeader } }), env)
    expect((await start('https://other.example')).status).toBe(403)
    expect((await handler(request('start'), env)).status).toBe(403)
    const started = await start(origin)
    expect(started.status).toBe(303)
    expect(started.headers.get('Location')).toBe('/api/tori-auth/oauth/continue')
    const cookies = started.headers.getSetCookie()
    const pkce = cookies.find((line) => /[a-f0-9]{64}/.test(line))!.split(';')[0]
    const withoutCookie = await handler(request('continue'), env)
    expect(withoutCookie.headers.get('Location')).toBe('/?tori-auth=failed')
    const onward = await handler(request('continue', { headers: { Cookie: pkce } }), env)
    const toProvider = new URL(onward.headers.get('Location')!)
    expect(toProvider.origin).toBe('https://auth.example')
    expect(toProvider.searchParams.get('provider')).toBe('google')
    expect(toProvider.searchParams.get('redirect_to')).toBe(
      origin + '/api/tori-auth/oauth/callback'
    )
    const verifier = pkce.split('=')[1]
    expect(toProvider.searchParams.get('code_challenge')).toBe(
      createHash('sha256').update(verifier).digest('base64url')
    )
    let used = false
    const provider = vi.fn<typeof fetch>(async (url, init) => {
      expect(String(url)).toBe('https://auth.example/auth/v1/token?grant_type=pkce')
      expect(JSON.parse(String(init?.body))).toEqual({
        auth_code: 'one-time-code',
        code_verifier: verifier
      })
      if (used) return new Response('{}', { status: 400 })
      used = true
      return Response.json({
        user: { id: 'verified-user-a', email: 'a@example.com', email_confirmed_at: '2026-12-17' }
      })
    })
    const finish = (cookie: string) =>
      handler(
        request('callback?code=one-time-code', { headers: { Cookie: cookie } }),
        env,
        provider
      )
    expect((await finish('')).headers.get('Location')).toBe('/?tori-auth=failed')
    expect(provider).not.toHaveBeenCalled()
    const completed = await finish(pkce)
    expect(completed.headers.get('Location')).toBe('/?tori-auth=ready')
    const session = completed.headers
      .getSetCookie()
      .find((c) => c.startsWith('__Host-tori_session='))!
      .split(';')[0]
    expect(await (await post('session', active, session)).json()).toEqual(active)
    expect(db.prepare('SELECT COUNT(*) as n FROM tori_identities').get()?.n).toBe(1)
    expect((await finish(pkce)).headers.get('Location')).toBe('/?tori-auth=failed')
  })

  it('only exposes active public keys and honors the cursor', async () => {
    const { env, db } = fixture()
    const first = 'a'.repeat(64),
      hidden = 'b'.repeat(64),
      last = 'c'.repeat(64)
    const add = db.prepare('INSERT INTO tori_preview_members (pubkey) VALUES (?)')
    for (const key of [first, hidden, last]) add.run(key)
    db.prepare(
      'INSERT INTO tori_identities (auth_id,pubkey,sealed_key,disabled) VALUES (?,?,?,?)'
    ).run('private-test-id', hidden, 'test-only', 1)
    const list = (query = '') =>
      handler(new Request(origin + '/api/tori-auth/directory' + query), env)
    expect(await (await list()).json()).toEqual({ pubkeys: [first, last], next: null })
    expect(await (await list('?after=' + first)).json()).toEqual({ pubkeys: [last], next: null })
    expect((await list('?after=invalid')).status).toBe(400)
  })
})
