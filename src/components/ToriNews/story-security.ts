import type { NewsId, Story } from './channels'

// Fixed publisher allowlist, shared by the client and Pages news endpoint.
const hosts: Record<NewsId, readonly string[]> = {
  starnieuws: ['www.starnieuws.com'],
  'de-ware-tijd': ['dwtonline.com'],
  'dagblad-suriname': ['www.dbsuriname.com'],
  'de-west': ['dagbladdewest.com'],
  parbode: ['www.parbode.com', 'parbode.com'],
  'united-news': ['unitednews.sr'],
  'key-news': ['keynews.sr'],
  'suriname-herald': ['www.srherald.com'],
  'al-jazeera': ['www.aljazeera.com'],
  cnn: ['edition.cnn.com', 'www.youtube.com'],
  surifesta: ['surifesta.com', 'www.facebook.com'],
  'owru-yari-fest': ['owruyarifest.com', 'gov.sr']
}

export function allowedStoryUrl(channelId: NewsId, address: string) {
  try {
    const url = new URL(address)
    if (
      url.protocol !== 'https:' ||
      url.port ||
      url.username ||
      url.password ||
      !Object.hasOwn(hosts, channelId) ||
      !hosts[channelId]?.includes(url.hostname)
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

export function storyKey(story: Story) {
  // Tracking parameters and a hash never turn an existing story into a new post.
  const url = new URL(story.url)
  url.hash = ''
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_|fbclid$|gclid$|traffic_source$)/i.test(key)) url.searchParams.delete(key)
  }
  url.searchParams.sort()
  if (url.pathname !== '/') url.pathname = url.pathname.replace(/\/+$/, '')
  return story.channelId + ' ' + url.href
}

export function parseNewsArchive(value: unknown) {
  if (!Array.isArray(value) || value.length > 7000) throw Error('Invalid Tori news archive')
  const seen = new Set<string>()
  const approved: Story[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const { channelId, title, url, publishedAt } = item
    if (
      typeof channelId !== 'string' ||
      !Object.hasOwn(hosts, channelId) ||
      typeof title !== 'string' ||
      !title.trim() ||
      title.length > 500 ||
      typeof url !== 'string' ||
      url.length > 2048 ||
      !allowedStoryUrl(channelId as NewsId, url) ||
      typeof publishedAt !== 'string' ||
      !Number.isFinite(Date.parse(publishedAt))
    )
      continue
    const story: Story = { channelId: channelId as NewsId, title, url, publishedAt }
    const key = story.channelId + ' ' + story.url
    if (seen.has(key)) continue
    seen.add(key)
    approved.push(story)
  }
  return approved
}

export function mergeNewsStories(...sets: readonly Story[][]) {
  const result = new Map<string, Story>()
  for (const set of sets) {
    for (const story of set) {
      const key = storyKey(story)
      if (!result.has(key)) result.set(key, story)
    }
  }
  return [...result.values()].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
}
