import { stories, type Story } from './catalog'
import { mergeNewsStories, parseNewsArchive } from './story-security'

export { allowedStoryUrl, parseNewsArchive } from './story-security'

let archiveCache: Promise<Story[]> | undefined
function fetchDecemberArchive() {
  if (archiveCache) return archiveCache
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
  archiveCache = request
  void request.catch(() => {
    if (archiveCache === request) archiveCache = undefined
  })
  return request
}

export const NEWS_REFRESH_MS = 5 * 60 * 1000
let lastLive: Story[] = []
let lastFetched = 0
let pending: Promise<Story[]> | undefined

// Reuse an in-flight request across the feed and publisher profiles. No one-time
// lifetime cache: a returning iPhone app also picks up new stories.
async function fetchLatest(force: boolean) {
  if (pending) return pending
  if (!force && lastFetched && Date.now() - lastFetched < NEWS_REFRESH_MS) return lastLive
  const request = (async () => {
    try {
      const response = await fetch('/api/tori-news', {
        credentials: 'omit',
        cache: 'no-store',
        signal: AbortSignal.timeout(25000)
      })
      if (!response.ok) throw Error('Live news unavailable')
      const value: unknown = await response.json()
      if (!value || typeof value !== 'object' || !('stories' in value))
        throw Error('Invalid live news')
      lastLive = mergeNewsStories(parseNewsArchive(value.stories), lastLive).slice(0, 2000)
    } catch {
      // Keep the last verified data in the session; never replace it with a fake story.
    } finally {
      lastFetched = Date.now()
    }
    return lastLive
  })()
  pending = request
  try {
    return await request
  } finally {
    if (pending === request) pending = undefined
  }
}

export async function fetchNewsArchive(force = false) {
  const [archive, live] = await Promise.all([
    fetchDecemberArchive().catch(() => stories),
    fetchLatest(force)
  ])
  return mergeNewsStories(live, archive)
}
