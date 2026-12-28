import { SaxesParser } from 'saxes'
import type { NewsId, Story } from '../src/components/ToriNews/channels'
import { mergeNewsStories, parseNewsArchive } from '../src/components/ToriNews/story-security'

const sources = [
  ['starnieuws', 'https://www.starnieuws.com/', 'html'],
  ['de-ware-tijd', 'https://dwtonline.com/feed/', 'xml'],
  ['dagblad-suriname', 'https://www.dbsuriname.com/feed/', 'xml'],
  ['de-west', 'https://dagbladdewest.com/feed/', 'xml'],
  ['parbode', 'https://parbode.com/feed/', 'xml'],
  ['united-news', 'https://unitednews.sr/feed/', 'xml'],
  ['key-news', 'https://keynews.sr/feed/', 'xml'],
  ['suriname-herald', 'https://www.srherald.com/feed/', 'xml'],
  ['al-jazeera', 'https://www.aljazeera.com/xml/rss/all.xml', 'xml'],
  ['cnn', 'https://www.youtube.com/feeds/videos.xml?channel_id=UCupvZG-5ko_eiXAupbDfxWw', 'xml']
] as const satisfies ReadonlyArray<readonly [NewsId, string, string]>

const maxBytes = 2 * 1024 * 1024
const freshMs = 15 * 60 * 1000
const retryMs = 5 * 60 * 1000
const retentionMs = 30 * 24 * 60 * 60 * 1000
const maxPerSource = 150
type Failure = 'fetch' | 'timeout' | 'redirect' | 'http' | 'response' | 'parse' | 'empty'
type Snapshot = {
  checkedAt: number
  lastSuccess: number | null
  ok: boolean
  stories: Story[]
  failure?: Failure
  httpStatus?: number
}
type Source = (typeof sources)[number]
type NewsCache = Pick<Cache, 'match' | 'put'>
type Fetcher = typeof fetch

function cleanTitle(title: string) {
  return title
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function makeStory(channelId: NewsId, title: string, url: string, date: string, now: number) {
  const timestamp = Date.parse(date)
  if (!Number.isFinite(timestamp) || timestamp > now + 5 * 60 * 1000) return []
  return parseNewsArchive([
    {
      channelId,
      title: cleanTitle(title),
      url: url.trim(),
      publishedAt: new Date(timestamp).toISOString()
    }
  ])
}

// Streaming parser; only direct headline, original link and published time are retained.
export function parseXmlFeed(channelId: NewsId, xml: string, now: number): Story[] {
  if (xml.length > maxBytes) throw Error('oversize')
  const items: Story[] = []
  const stack: string[] = []
  let current: Record<string, string> | undefined
  let entryDepth = 0
  let kind = ''
  let field = ''
  let fieldDepth = 0
  const parser = new SaxesParser({ xmlns: true })
  parser.on('doctype', () => {
    throw Error('doctype prohibited')
  })
  parser.on('opentag', (tag) => {
    stack.push(tag.local)
    if (
      !current &&
      ((stack.join('/') === 'rss/channel/item' && tag.uri === '') ||
        (stack.join('/') === 'feed/entry' && tag.uri === 'http://www.w3.org/2005/Atom'))
    ) {
      current = {}
      entryDepth = stack.length
      kind = tag.local
    } else if (current && stack.length === entryDepth + 1) {
      if (kind === 'entry' && tag.local === 'link') {
        const href = tag.attributes.href?.value
        const rel = tag.attributes.rel?.value
        if (href && (!rel || rel === 'alternate')) current.link = href
      } else if (
        (kind === 'item' && tag.uri === '' && ['title', 'link', 'pubDate'].includes(tag.local)) ||
        (kind === 'entry' &&
          tag.uri === 'http://www.w3.org/2005/Atom' &&
          ['title', 'published'].includes(tag.local))
      ) {
        field = tag.local
        fieldDepth = stack.length
        current[field] = ''
      }
    }
  })
  const append = (value: string) => {
    if (current && field && stack.length >= fieldDepth && current[field].length < 4096)
      current[field] += value.slice(0, 4096)
  }
  parser.on('text', append)
  parser.on('cdata', append)
  parser.on('closetag', () => {
    if (current && stack.length === fieldDepth) field = ''
    if (current && stack.length === entryDepth) {
      items.push(
        ...makeStory(
          channelId,
          current.title ?? '',
          current.link ?? '',
          current.pubDate ?? current.published ?? '',
          now
        )
      )
      current = undefined
    }
    stack.pop()
  })
  parser.write(xml).close()
  return mergeNewsStories(items).slice(0, maxPerSource)
}

const months = [
  'januari',
  'februari',
  'maart',
  'april',
  'mei',
  'juni',
  'juli',
  'augustus',
  'september',
  'oktober',
  'november',
  'december'
]
function decodeHtml(value: string) {
  const named: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    rsquo: '’',
    lsquo: '‘',
    ldquo: '“',
    rdquo: '”',
    ndash: '–',
    mdash: '—'
  }
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (original: string, entity: string) => {
    if (!entity.startsWith('#')) return named[entity.toLowerCase()] ?? original
    const number =
      entity[1]?.toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1))
    return number >= 32 && number <= 0x10ffff && !(number >= 0xd800 && number <= 0xdfff)
      ? String.fromCodePoint(number)
      : original
  })
}

// Starnieuws exposes the exact headline and local clock on its public homepage,
// not a working RSS feed. Reject cards with no date; never use the fetch time.
export function parseStarnieuwsHomepage(html: string, now: number): Story[] {
  if (html.length > maxBytes) throw Error('oversize')
  const result: Story[] = []
  const currentYear = new Date(now - 3 * 3600000).getUTCFullYear()
  for (const match of html.matchAll(
    /<a\s+[^>]*href=["'](https:\/\/www\.starnieuws\.com\/index\.php\/welcome\/index\/nieuwsitem\/\d+)["'][^>]*>([\s\S]*?)<\/a>/gi
  )) {
    const [, url, card] = match
    const title = /<h3[^>]*class=["'][^"']*\bheadline\b[^"']*["'][^>]*>([\s\S]*?)<\/h3>/i.exec(
      card
    )?.[1]
    const date =
      /<li[^>]*class=["'][^"']*\bdate\b[^"']*["'][^>]*>\s*(\d{1,2})\s+([a-z]+)\s+(\d{1,2}):(\d{2})\s*<\/li>/i.exec(
        card
      )
    if (!title || !date) continue
    const [, day, monthName, hours, minutes] = date
    const month = months.indexOf(monthName.toLowerCase())
    if (month < 0) continue
    const localDate = (year: number) =>
      Date.UTC(year, month, Number(day), Number(hours) + 3, Number(minutes))
    let timestamp = localDate(currentYear)
    if (timestamp > now + 5 * 60 * 1000) timestamp = localDate(currentYear - 1)
    // Homepage cards omit the year. Resolve the immediately preceding occurrence
    // only for recent dates, including Dec/Jan rollover; reject impossible dates.
    const check = new Date(timestamp - 3 * 3600000)
    if (
      check.getUTCMonth() !== month ||
      check.getUTCDate() !== Number(day) ||
      check.getUTCHours() !== Number(hours) ||
      check.getUTCMinutes() !== Number(minutes) ||
      now - timestamp > retentionMs
    )
      continue
    result.push(
      ...makeStory('starnieuws', decodeHtml(title), url, new Date(timestamp).toISOString(), now)
    )
  }
  return mergeNewsStories(result).slice(0, maxPerSource)
}

async function boundedText(response: Response) {
  if (!response.ok || !response.body) throw Error('source unavailable')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let size = 0
  let text = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) {
        await reader.cancel()
        throw Error('oversize')
      }
      text += decoder.decode(value, { stream: true })
    }
    return text + decoder.decode()
  } finally {
    reader.releaseLock()
  }
}

const inFlight = new Map<string, Promise<Snapshot>>()
async function sourceSnapshot(
  origin: string,
  source: Source,
  cache: NewsCache | undefined,
  get: Fetcher,
  now: number
) {
  const [channelId, address, format] = source
  const key = origin + '/api/tori-news-cache/v2/' + channelId
  const work = inFlight.get(key)
  if (work) return work
  const request = (async (): Promise<Snapshot> => {
    let old: Snapshot = { checkedAt: 0, lastSuccess: null, ok: false, stories: [] }
    try {
      const cached = await cache?.match(key)
      if (cached) {
        const data = (await cached.json()) as Snapshot
        if (Number.isFinite(data.checkedAt))
          old = { ...data, stories: parseNewsArchive(data.stories) }
      }
    } catch {
      /* cache failure must not break the whole feed */
    }
    if (now - old.checkedAt < (old.ok ? freshMs : retryMs)) return old
    let snapshot: Snapshot = {
      ...old,
      checkedAt: now,
      ok: false,
      failure: 'fetch',
      httpStatus: undefined
    }
    let failure: Failure = 'fetch'
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 9000)
    try {
      const response = await get(address, {
        // Cloudflare compatibility dates before 2026-12-22 reject redirect:error
        // before any network request. Manual mode keeps the exact fail-closed
        // policy without requiring a runtime-wide flag change.
        redirect: 'manual',
        credentials: 'omit',
        headers: {
          Accept:
            format === 'xml' ? 'application/rss+xml, application/atom+xml, text/xml' : 'text/html',
          'User-Agent': 'ToriNews/1.0 (+https://jointori.app/)'
        },
        signal: controller.signal
      })
      failure = 'http'
      if (!response.ok) {
        snapshot.httpStatus = response.status
        if (response.status >= 300 && response.status < 400) failure = 'redirect'
        await response.body?.cancel()
        throw Error('source unavailable')
      }
      failure = 'response'
      const raw = await boundedText(response)
      failure = 'parse'
      const latest =
        format === 'xml' ? parseXmlFeed(channelId, raw, now) : parseStarnieuwsHomepage(raw, now)
      // Empty/invalid responses must not be recorded as successful or erase the
      // last verified articles; genuine publisher inactivity keeps old dates.
      failure = 'empty'
      if (!latest.length) throw Error('no valid stories')
      snapshot = {
        checkedAt: now,
        lastSuccess: now,
        ok: true,
        stories: mergeNewsStories(latest, old.stories)
          .filter((story) => Date.parse(story.publishedAt) >= now - retentionMs)
          .slice(0, maxPerSource)
      }
    } catch (error) {
      // A bounded enum and numeric HTTP status help operators diagnose edge
      // failures without leaking an upstream URL, response content or error.
      snapshot.failure =
        controller.signal.aborted || (error instanceof Error && error.name === 'TimeoutError')
          ? 'timeout'
          : failure
      /* retry later while serving the previous verified snapshot */
    } finally {
      clearTimeout(timeout)
    }
    try {
      await cache?.put(
        key,
        Response.json(snapshot, {
          headers: { 'Cache-Control': 'public, max-age=604800' }
        })
      )
    } catch {
      /* best-effort edge cache */
    }
    return snapshot
  })()
  inFlight.set(key, request)
  try {
    return await request
  } finally {
    if (inFlight.get(key) === request) inFlight.delete(key)
  }
}

export async function handleToriNews(
  request: Request,
  cache: NewsCache | undefined,
  get: Fetcher = globalThis.fetch.bind(globalThis),
  now = Date.now()
) {
  const headers = {
    'Cache-Control': 'public, max-age=60',
    'X-Content-Type-Options': 'nosniff'
  }
  if (request.method !== 'GET')
    return Response.json(
      { error: 'method_not_allowed' },
      { status: 405, headers: { ...headers, Allow: 'GET' } }
    )
  const url = new URL(request.url)
  // Free Workers allow at most six simultaneously open outbound connections.
  // Cache and refresh per publisher, so a single broken feed can't erase others.
  const output: Snapshot[] = []
  for (let index = 0; index < sources.length; index += 5) {
    output.push(
      ...(await Promise.all(
        sources
          .slice(index, index + 5)
          .map((source) => sourceSnapshot(url.origin, source, cache, get, now))
      ))
    )
  }
  return Response.json(
    {
      stories: mergeNewsStories(...output.map((snapshot) => snapshot.stories)),
      sources: sources.map(([channelId], index) => ({
        channelId,
        status: output[index].ok
          ? 'available'
          : output[index].lastSuccess
            ? 'stale'
            : 'unavailable',
        lastSuccess: output[index].lastSuccess,
        ...(!output[index].ok && output[index].failure ? { failure: output[index].failure } : {}),
        ...(!output[index].ok && output[index].httpStatus
          ? { httpStatus: output[index].httpStatus }
          : {})
      }))
    },
    { headers }
  )
}
