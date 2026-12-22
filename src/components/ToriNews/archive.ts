import { channels, type Story, type NewsId } from './catalog'

const hosts = new Map<NewsId, string[]>(
  channels.map(({ id, site }) => [id, [new URL(site).hostname]])
)
hosts.set('parbode', ['www.parbode.com', 'parbode.com'])
hosts.set('cnn', ['edition.cnn.com', 'www.youtube.com'])
hosts.set('surifesta', ['surifesta.com', 'www.facebook.com'])
hosts.set('owru-yari-fest', ['owruyarifest.com', 'gov.sr'])

export function allowedStoryUrl(channelId: NewsId, address: string) {
  try {
    const url = new URL(address)
    if (
      url.protocol !== 'https:' ||
      url.port ||
      url.username ||
      url.password ||
      !hosts.get(channelId)?.includes(url.hostname)
    )
      return false
    if (url.hostname === 'www.facebook.com')
      return channelId === 'surifesta' && url.pathname.startsWith('/share/p/')
    if (url.hostname === 'www.youtube.com')
      return channelId === 'cnn' && /^\/(watch|shorts\/)/.test(url.pathname)
    return true
  } catch {
    return false
  }
}

export function parseNewsArchive(value: unknown) {
  if (!Array.isArray(value) || value.length > 7000) throw Error('Invalid Tori news archive')
  const seen = new Set<string>()
  const approved: Story[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const { channelId, title, url, publishedAt } = item
    if (
      !hosts.has(channelId) ||
      typeof title !== 'string' ||
      !title.trim() ||
      title.length > 500 ||
      typeof url !== 'string' ||
      url.length > 2048 ||
      !allowedStoryUrl(channelId, url) ||
      typeof publishedAt !== 'string' ||
      !Number.isFinite(Date.parse(publishedAt)) ||
      seen.has(channelId + ' ' + url)
    )
      continue
    seen.add(channelId + ' ' + url)
    approved.push({ channelId, title, url, publishedAt })
  }
  return approved
}

let cache: Promise<Story[]> | undefined
export function fetchNewsArchive() {
  if (cache) return cache
  const request = (async () => {
    const result = await fetch('/news/december-2026.json.gz', {
      credentials: 'omit',
      signal: AbortSignal.timeout(8000)
    })
    if (!result.ok || !result.body) throw Error('News archive unavailable')
    const decoded = result.body.pipeThrough(new DecompressionStream('gzip'))
    const value = await new Response(decoded).json()
    return parseNewsArchive(value)
  })()
  cache = request
  void request.catch(() => {
    if (cache === request) cache = undefined
  })
  return request
}
