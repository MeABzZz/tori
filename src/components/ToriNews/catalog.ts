export const newsPilot = import.meta.env.VITE_TORI_NEWS_PILOT === '1'

export const localChannels = [
  { id: 'starnieuws', name: 'Starnieuws', site: 'https://www.starnieuws.com/', mark: 'SN' },
  { id: 'de-ware-tijd', name: 'de Ware Tijd', site: 'https://dwtonline.com/', mark: 'dWT' },
  {
    id: 'dagblad-suriname',
    name: 'Dagblad Suriname',
    site: 'https://www.dbsuriname.com/',
    mark: 'DS'
  },
  { id: 'de-west', name: 'De West', site: 'https://dagbladdewest.com/', mark: 'DW' },
  { id: 'parbode', name: 'Parbode', site: 'https://www.parbode.com/', mark: 'PB' },
  { id: 'united-news', name: 'United News', site: 'https://unitednews.sr/', mark: 'UN' },
  { id: 'key-news', name: 'Key News', site: 'https://keynews.sr/', mark: 'KN' },
  { id: 'suriname-herald', name: 'Suriname Herald', site: 'https://www.srherald.com/', mark: 'SH' }
] as const

export const worldChannels = [
  { id: 'al-jazeera', name: 'Al Jazeera', site: 'https://www.aljazeera.com/', mark: 'AJ' },
  { id: 'cnn', name: 'CNN', site: 'https://edition.cnn.com/', mark: 'CNN' }
] as const

export const events = [
  { id: 'surifesta', name: 'SuriFesta', site: 'https://surifesta.com/', mark: 'SF' },
  { id: 'owru-yari-fest', name: 'Owru Yari Fest', site: 'https://owruyarifest.com/', mark: 'OYF' }
] as const

export const channels = [...localChannels, ...worldChannels, ...events] as const
export const defaultNewsIds = localChannels.map(({ id }) => id)

export type NewsChannel = (typeof channels)[number]
export type NewsId = NewsChannel['id']
export type Story = { channelId: NewsId; title: string; url: string; publishedAt: string }

// Link-only snapshot for the pilot. No article bodies, publisher photos or Facebook posts.
export const stories: Story[] = [
  {
    channelId: 'surifesta',
    title: 'SuriFesta-kalender 2026',
    url: 'https://www.facebook.com/share/p/1ckZRKU69M/',
    publishedAt: '2026-12-20T03:20:07Z'
  },
  {
    channelId: 'owru-yari-fest',
    title: 'Owru Yari Fest op 31 december in Paramaribo',
    url: 'https://owruyarifest.com/',
    publishedAt: '2026-12-20T03:20:07Z'
  },
  {
    channelId: 'de-ware-tijd',
    title: 'Minder afval en meer hergebruik centraal bij CEO-ontbijt',
    url: 'https://dwtonline.com/afvalreductie-hergebruik-en-circulariteit-centraal-tijdens-ceo-sdg-breakfast/',
    publishedAt: '2026-12-20T00:30:00Z'
  },
  {
    channelId: 'de-ware-tijd',
    title: '55 kandidaten voor het Nationaal Jeugdparlement afgewezen',
    url: 'https://dwtonline.com/screening-verkiezingskandidaten-nationaal-jeugdparlement-55-van-140-afgewezen/',
    publishedAt: '2026-12-19T19:04:00Z'
  },
  {
    channelId: 'starnieuws',
    title: 'CELOS vindt oorzaak van heksenbezemziekte bij cassave',
    url: 'https://www.starnieuws.com/index.php/welcome/index/nieuwsitem/95399',
    publishedAt: '2026-12-19T20:21:00Z'
  }
]

export function pickStories(ids: readonly NewsId[], max = 3, from = stories) {
  return from
    .filter(({ channelId }) => ids.includes(channelId))
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, max)
}

export function parseNewsFollows(raw: string | null): NewsId[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]')
    if (!Array.isArray(value)) return []
    return channels.filter(({ id }) => value.includes(id)).map(({ id }) => id)
  } catch {
    return []
  }
}
