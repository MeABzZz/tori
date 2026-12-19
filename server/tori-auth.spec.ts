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
