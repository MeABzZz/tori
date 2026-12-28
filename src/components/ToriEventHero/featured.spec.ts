import { describe, expect, it } from 'vitest'
import { featuredEvents, upcomingFeaturedEvents } from './featured'

describe('event discovery', () => {
  it('contains only verified source links and unique entries', () => {
    expect(new Set(featuredEvents.map(({ id }) => id)).size).toBe(featuredEvents.length)
    expect(featuredEvents.map(({ href }) => href)).toEqual([
      'https://owruyarifest.com/',
      'https://fuente-dbar.pagehive.space/oso',
      'https://surifesta.com/calendar/'
    ])
    expect(featuredEvents[0].details).toContain('Exacte tijden volgen')
  })

  it('keeps the New Year entries visible until local midnight in Suriname', () => {
    expect(upcomingFeaturedEvents(Date.parse('2027-01-01T02:59:59Z'))).toHaveLength(3)
    expect(upcomingFeaturedEvents(Date.parse('2027-01-01T03:00:00Z')).map(({ id }) => id)).toEqual([
      'oso-outdoor-2027'
    ])
  })

  it('removes the overnight event at its local end and handles an empty slate', () => {
    expect(upcomingFeaturedEvents(Date.parse('2027-01-03T07:59:59Z'))).toHaveLength(1)
    expect(upcomingFeaturedEvents(Date.parse('2027-01-03T08:00:00Z'))).toEqual([])
    expect(upcomingFeaturedEvents(Date.now(), [])).toEqual([])
  })
})
