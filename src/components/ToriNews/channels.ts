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
