// Curated discovery, independent of accounts and the chronological following feed.
// All dates and cutoff times use local Suriname time (UTC-03:00).
export type FeaturedEvent = {
  id: string
  category: string
  title: string
  dateLabel: string
  location: string
  details: string
  href: string
  action: string
  expiresAt: string
  theme: 'festival' | 'calendar' | 'nightlife'
}

export const featuredEvents: readonly FeaturedEvent[] = [
  {
    id: 'owru-yari-2026',
    category: 'Straatfestival',
    title: 'Owru Yari Fest',
    dateLabel: 'Do 31 december',
    location: 'Binnenstad, Paramaribo',
    details: 'Gratis toegang · Exacte tijden volgen bij de organisatie.',
    href: 'https://owruyarifest.com/',
    action: 'Bekijk het festival',
    expiresAt: '2027-01-01T00:00:00-03:00',
    theme: 'festival'
  },
  {
    id: 'oso-outdoor-2027',
    category: 'Muziek',
    title: 'I ❤️ OSO: Outdoor Edition',
    dateLabel: 'Za 2 januari',
    location: 'Dream Café, Paramaribo',
    details: 'Bekijk de actuele tijden en registratievoorwaarden.',
    href: 'https://fuente-dbar.pagehive.space/oso',
    action: 'Bekijk registratie',
    expiresAt: '2027-01-03T05:00:00-03:00',
    theme: 'nightlife'
  },
  {
    id: 'surifesta-calendar-2026',
    category: 'Evenementenkalender',
    title: 'SuriFesta',
    dateLabel: 'December 2026',
    location: 'Suriname',
    details: 'Ontdek activiteiten bij de organisatie. Kijk ook naar actuele wijzigingen.',
    href: 'https://surifesta.com/calendar/',
    action: 'Bekijk de kalender',
    expiresAt: '2027-01-01T00:00:00-03:00',
    theme: 'calendar'
  }
]

export function upcomingFeaturedEvents(
  now: number,
  entries: readonly FeaturedEvent[] = featuredEvents
): FeaturedEvent[] {
  return entries.filter((event) => Date.parse(event.expiresAt) > now)
}
