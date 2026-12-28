import { describe, expect, it, vi } from 'vitest'
import { handleToriNews, parseStarnieuwsHomepage, parseXmlFeed } from './tori-news'
const now = Date.parse('2026-12-28T19:00:00Z')
const rss = (url: string, date = 'Mon, 28 Dec 2026 17:57:18 +0000') =>
  '<rss version="2.0"><channel><item><title><![CDATA[Een titel & text]]></title><link>' +
  url +
  '</link><pubDate>' +
  date +
  '</pubDate><description>Never copied</description></item></channel></rss>'
const home = (day: string, month = 'December') =>
  '<a href="https://www.starnieuws.com/index.php/welcome/index/nieuwsitem/95537"><header><ul><li class="date">' +
  day +
  ' ' +
  month +
  ' 15:01</li></ul><h3 class="headline">Test &amp; nieuws</h3></header></a>'

describe('official publisher links', () => {
  it('parses actual title, link and published time without body text', () => {
    expect(parseXmlFeed('de-ware-tijd', rss('https://dwtonline.com/voorbeeld/'), now)).toEqual([
      {
        channelId: 'de-ware-tijd',
        title: 'Een titel & text',
        url: 'https://dwtonline.com/voorbeeld/',
        publishedAt: '2026-12-28T17:57:18.000Z'
      }
    ])
  })
  it('rejects external links, invalid dates and future publication times', () => {
    expect(parseXmlFeed('de-ware-tijd', rss('https://external.example/path'), now)).toEqual([])
    expect(
      parseXmlFeed('de-ware-tijd', rss('https://dwtonline.com/example', 'unknown'), now)
    ).toEqual([])
    expect(
      parseXmlFeed(
        'de-ware-tijd',
        rss('https://dwtonline.com/example', 'Wed, 30 Dec 2026 17:57:18 +0000'),
        now
      )
    ).toEqual([])
  })
  it('rejects DTDs and ignores nested fields', () => {
    expect(() =>
      parseXmlFeed(
        'de-ware-tijd',
        '<!DOCTYPE rss [<!ENTITY evil SYSTEM "https://evil.example">]><rss/>',
        now
      )
    ).toThrow()
    expect(
      parseXmlFeed(
        'de-ware-tijd',
        '<rss><channel><item><description><title>Nested</title><link>https://dwtonline.com/example</link><pubDate>2026-12-28T12:00:00Z</pubDate></description></item></channel></rss>',
        now
      )
    ).toEqual([])
  })
  it('uses actual CNN Atom published time, ignoring updated', () => {
    const xml =
      '<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Video</title><link rel="alternate" href="https://www.youtube.com/watch?v=official"/><link rel="self" href="https://invalid.example"/><published>2026-12-28T13:00:00Z</published><updated>2026-12-28T15:00:00Z</updated></entry></feed>'
    expect(parseXmlFeed('cnn', xml, now)).toMatchObject([
      {
        title: 'Video',
        publishedAt: '2026-12-28T13:00:00.000Z',
        url: 'https://www.youtube.com/watch?v=official'
      }
    ])
  })
  it('uses Suriname local clock, including Dec/Jan rollover', () => {
    expect(parseStarnieuwsHomepage(home('28'), now)).toMatchObject([
      { title: 'Test & nieuws', publishedAt: '2026-12-28T18:01:00.000Z' }
    ])
    expect(parseStarnieuwsHomepage(home('31'), Date.parse('2027-01-01T13:00:00Z'))).toMatchObject([
      { publishedAt: '2026-12-31T18:01:00.000Z' }
    ])
    expect(parseStarnieuwsHomepage(home('31', 'February'), now)).toEqual([])
  })
})
describe('Pages public news endpoint', () => {
  function setup() {
    const entries = new Map<string, Response>()
    const cache = {
      match: async (key: RequestInfo | URL) => entries.get(String(key))?.clone(),
      put: async (key: RequestInfo | URL, val: Response) => {
        entries.set(String(key), val.clone())
      }
    }
    let fail = false
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.redirect).toBe('manual')
      expect(init?.credentials).toBe('omit')
      const u = new URL(String(input))
      if (u.hostname === 'www.starnieuws.com') return new Response(home('28'))
      if (u.hostname === 'dwtonline.com' && !fail)
        return new Response(rss('https://dwtonline.com/voorbeeld/'))
      return new Response('unavailable', { status: 502 })
    })
    const request = new Request('https://jointori.app/api/tori-news?url=https://evil.example')
    return {
      cache,
      fetcher,
      request,
      fail: () => {
        fail = true
      }
    }
  }
  it('restricts methods, serves partial success and caches publisher results', async () => {
    const { cache, fetcher, request } = setup()
    expect(
      (
        await handleToriNews(
          new Request('https://jointori.app/api/tori-news', { method: 'POST' }),
          cache,
          fetcher,
          now
        )
      ).status
    ).toBe(405)
    expect(fetcher).not.toHaveBeenCalled()
    const response = await handleToriNews(request, cache, fetcher, now)
    const data = await response.json()
    expect(data.stories).toHaveLength(2)
    expect(data.sources).toContainEqual({
      channelId: 'dagblad-suriname',
      status: 'unavailable',
      lastSuccess: null,
      failure: 'http',
      httpStatus: 502
    })
    expect(fetcher).toHaveBeenCalledTimes(10)
    expect(
      (await (await handleToriNews(request, cache, fetcher, now + 1000)).json()).stories
    ).toEqual(data.stories)
    expect(fetcher).toHaveBeenCalledTimes(10)
  })
  it('binds the default Worker fetch receiver and returns only safe failure diagnostics', async () => {
    const original = globalThis.fetch
    const { cache, request } = setup()
    globalThis.fetch = async function (this: typeof globalThis, input: RequestInfo | URL) {
      if (this !== globalThis) throw new TypeError('Illegal invocation')
      if (String(input).includes('dwtonline.com')) {
        return new Response(rss('https://dwtonline.com/voorbeeld/'))
      }
      throw new Error('https://private.example/secret?token=never-expose')
    } as typeof fetch
    try {
      const response = await handleToriNews(request, cache, undefined, now)
      const data = await response.json()
      expect(data.stories).toHaveLength(1)
      expect(data.sources).toContainEqual({
        channelId: 'dagblad-suriname',
        status: 'unavailable',
        lastSuccess: null,
        failure: 'fetch'
      })
      expect(JSON.stringify(data)).not.toContain('private.example')
      expect(JSON.stringify(data)).not.toContain('never-expose')
    } finally {
      globalThis.fetch = original
    }
  })
  it('supports older Cloudflare redirect handling without following any redirect', async () => {
    const { cache, request } = setup()
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.redirect === 'error') throw new TypeError('Unsupported redirect mode')
      expect(init?.redirect).toBe('manual')
      if (String(input).includes('dwtonline.com')) {
        return new Response(rss('https://dwtonline.com/voorbeeld/'))
      }
      return new Response(null, {
        status: 302,
        headers: { location: 'https://private.example/never-fetch' }
      })
    })
    const data = await (await handleToriNews(request, cache, fetcher, now)).json()
    expect(data.stories).toHaveLength(1)
    expect(data.sources).toContainEqual({
      channelId: 'dagblad-suriname',
      status: 'unavailable',
      lastSuccess: null,
      failure: 'redirect',
      httpStatus: 302
    })
    expect(fetcher).toHaveBeenCalledTimes(10)
    expect(fetcher.mock.calls.some(([url]) => String(url).includes('private.example'))).toBe(false)
    expect(JSON.stringify(data)).not.toContain('private.example')
  })
  it('keeps last verified stories during an upstream outage', async () => {
    const { cache, fetcher, request, fail } = setup()
    await handleToriNews(request, cache, fetcher, now)
    fail()
    const data = await (await handleToriNews(request, cache, fetcher, now + 16 * 60 * 1000)).json()
    expect(
      data.stories.some((story: { channelId: string }) => story.channelId === 'de-ware-tijd')
    ).toBe(true)
    expect(data.sources).toContainEqual({
      channelId: 'de-ware-tijd',
      status: 'stale',
      lastSuccess: now,
      failure: 'http',
      httpStatus: 502
    })
  })
})
