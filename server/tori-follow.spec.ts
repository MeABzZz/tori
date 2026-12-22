import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { finalizeEvent, generateSecretKey, getPublicKey, type EventTemplate } from 'nostr-tools'
import { describe, expect, it } from 'vitest'
import { toriFollowAction } from './tori-follow'

function fixture() {
  const sql = new DatabaseSync(':memory:')
  for (const name of ['0001_tori_auth.sql', '0004_tori_follow_state.sql']) {
    sql.exec(readFileSync(new URL('../migrations/' + name, import.meta.url), 'utf8'))
  }
  const secret = generateSecretKey()
  const actor = getPublicKey(secret)
  const first = getPublicKey(generateSecretKey())
  const second = getPublicKey(generateSecretKey())
  for (const [i, key] of [actor, first, second].entries()) {
    sql
      .prepare('INSERT INTO tori_identities (auth_id,pubkey,sealed_key) VALUES (?,?,?)')
      .run('fixture-' + i, key, 'test-fixture')
  }
  function bind(query: string, params: (string | number)[] = []) {
    return {
      async first<T>() {
        return (sql.prepare(query).get(...params) ?? null) as T | null
      },
      async all<T>() {
        return { results: sql.prepare(query).all(...params) as T[] }
      },
      async run() {
        return sql.prepare(query).run(...params)
      },
      bind: (...values: (string | number)[]) => bind(query, values)
    }
  }
  const db = { prepare: bind }
  const sign = async (draft: EventTemplate) => finalizeEvent(draft, secret)
  const call = (route: string, input: object = {}, key = actor) =>
    toriFollowAction(db, route, { pubkey: key }, { pubkey: key, ...input }, sign)
  return { actor, first, second, sign, call, sql }
}

describe('Tori managed follow lists', () => {
  it('keeps one list and one alert through repeat follow, then removes only the selected follow', async () => {
    const { actor, first, second, call, sql } = fixture()
    expect(await call('follow-list')).toMatchObject({ event: null, revision: 0 })
    const one = await call('follow-change', { target: first, follow: true })
    expect(one).toMatchObject({
      event: { pubkey: actor, tags: [['p', first]] },
      revision: 1,
      added: true
    })
    expect(await call('follow-change', { target: first, follow: true })).toMatchObject({
      revision: 1,
      added: false
    })
    await call('follow-change', { target: second, follow: true })
    const three = await call('follow-change', { target: second, follow: false })
    expect(three).toMatchObject({ event: { tags: [['p', first]] }, revision: 3, added: false })
    expect(await call('follow-list')).toMatchObject({ event: three.event })
    expect(sql.prepare('SELECT COUNT(*) as n FROM tori_follow_lists').get()?.n).toBe(1)
    expect(await call('follow-inbox', {}, first)).toMatchObject({ alerts: [{ actor }] })
    expect(await call('follow-inbox')).toEqual({ alerts: [] })
  })

  it('keeps signed relay contacts without trusting another user as the previous state', async () => {
    const { first, second, sign, call } = fixture()
    const previous = await sign({
      kind: 3,
      created_at: Math.floor(Date.now() / 1000) - 20,
      content: 'hello',
      tags: [
        ['p', first, 'wss://example.com', 'a friend'],
        ['label', 'preserve']
      ]
    })
    expect(await call('follow-change', { target: second, follow: true, previous })).toMatchObject({
      event: {
        content: 'hello',
        tags: [
          ['p', first, 'wss://example.com', 'a friend'],
          ['label', 'preserve'],
          ['p', second]
        ]
      }
    })
    expect(await call('follow-list', { pubkey: first }).catch((e) => e.code)).toBe('not_allowed')
    expect(
      await call('follow-change', {
        target: first,
        follow: true,
        previous: { ...previous, pubkey: second }
      }).catch((e) => e.code)
    ).toBe('invalid_input')
  })

  it('retains both distinct updates through overlapping requests on the same list', async () => {
    const { first, second, call } = fixture()
    await Promise.all([
      call('follow-change', { target: first, follow: true }),
      call('follow-change', { target: second, follow: true })
    ])
    const result = await call('follow-list')
    expect(result.revision).toBe(2)
    expect(result.event?.tags).toEqual(
      expect.arrayContaining([
        ['p', first],
        ['p', second]
      ])
    )
  })
})
