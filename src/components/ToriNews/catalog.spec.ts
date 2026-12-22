import { describe, expect, it } from 'vitest'
import { defaultNewsIds, parseNewsFollows, pickStories, stories } from './catalog'

import { allowedStoryUrl } from './archive'

describe('local news pilot', () => {
  it('never auto-follows and tolerates corrupt or unexpected browser data', () => {
    for (const input of [null, '{broken', 'null', '{"id":"starnieuws"}']) {
      expect(parseNewsFollows(input)).toEqual([])
    }
    expect(parseNewsFollows('["starnieuws","starnieuws","external"]')).toEqual(['starnieuws'])
  })

  it('shows only chosen sources, in descending date order and subject to the cap', () => {
    expect(pickStories([])).toEqual([])
    expect(pickStories(['de-ware-tijd'])).toHaveLength(2)
    expect(pickStories(['de-ware-tijd', 'starnieuws'], 2).map((s) => s.channelId)).toEqual([
      'de-ware-tijd',
      'starnieuws'
    ])
  })

  it('keeps international sources out of default suggestions', () => {
    expect(defaultNewsIds).not.toContain('cnn')
    expect(defaultNewsIds).not.toContain('al-jazeera')
    expect(parseNewsFollows('["cnn"]')).toEqual(['cnn'])
  })

  it('links directly to the declared publisher on HTTPS', () => {
    for (const story of stories) {
      expect(allowedStoryUrl(story.channelId, story.url)).toBe(true)
    }
  })
})
