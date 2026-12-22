import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { allowedStoryUrl, parseNewsArchive } from './archive'
import { pickStories } from './catalog'

describe('December 2026 linked archive', () => {
  it('retains the 3,040 previously released links and both event feeds', () => {
    const payload = readFileSync(
      new URL('../../../public/news/december-2026.json.gz', import.meta.url)
    )
    const data = parseNewsArchive(JSON.parse(gunzipSync(payload).toString('utf8')))
    expect(data).toHaveLength(3040)
    expect(new Set(data.map((story) => story.channelId)).size).toBe(11)
    expect(pickStories(['surifesta', 'owru-yari-fest'], 12, data).map((s) => s.channelId)).toEqual(
      expect.arrayContaining(['surifesta', 'owru-yari-fest'])
    )
  })
  it('only keeps HTTPS original-source URLs and removes duplicates', () => {
    const base = { channelId: 'cnn', publishedAt: '2026-12-20T00:00:00Z', title: 'Test headline' }
    const official = { ...base, url: 'https://www.youtube.com/watch?v=sample' }
    expect(
      parseNewsArchive([official, official, { ...base, url: 'https://other.example/redirect' }])
    ).toEqual([official])
    expect(allowedStoryUrl('surifesta', 'https://www.facebook.com/user/settings')).toBe(false)
    expect(allowedStoryUrl('de-ware-tijd', 'https://other.example@dwtonline.com/')).toBe(false)
  })
})
