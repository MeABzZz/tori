import { describe, expect, it } from 'vitest'
import { creatorDraftText, normalizeCreatorDraft } from './tori-creator-import'

describe('creator-owned import draft', () => {
  it.each([
    ['instagram', 'https://www.instagram.com/reel/ABC_123/?igsh=tracking'],
    ['facebook', 'https://www.facebook.com/creator/posts/pfbidABC?access_token=secret'],
    ['tiktok', 'https://www.tiktok.com/@creator/video/1234567?tracking=1'],
    ['snapchat', 'https://www.snapchat.com/spotlight/ABC_123?share_id=tracking']
  ])('normalizes %s links without tracking', (platform, sourceUrl) => {
    const draft = normalizeCreatorDraft({ sourceUrl, caption: 'My original work' })!
    expect(draft.platform).toBe(platform)
    expect(draft.sourceUrl).not.toContain('?')
    expect(creatorDraftText(draft)).toContain('My original work')
    expect(creatorDraftText(draft)).toContain(draft.sourceUrl)
  })
  it.each([
    'http://www.instagram.com/p/ABC/',
    'https://instagram.com.evil.test/p/ABC',
    'https://user:password@instagram.com/p/ABC',
    'https://instagram.com:8443/p/A',
    'https://instagram.com/direct/inbox/',
    'https://www.facebook.com/messages/t/123',
    'https://vm.tiktok.com/shortlink',
    'javascript:alert(1)',
    'https://snapchat.com/add/username'
  ])('rejects unsupported or potentially unsafe link %s', (sourceUrl) => {
    expect(normalizeCreatorDraft({ sourceUrl, caption: '' })).toBeNull()
  })
  it('rejects long captions and strips fragments', () => {
    const sourceUrl = 'https://instagram.com/p/ABC#tracking'
    expect(normalizeCreatorDraft({ sourceUrl, caption: 'a'.repeat(3001) })).toBeNull()
    expect(normalizeCreatorDraft({ sourceUrl, caption: '' })?.sourceUrl).toBe(
      'https://instagram.com/p/ABC'
    )
  })
})
