import { describe, expect, it } from 'vitest'
import { toriDisplayName } from './tori-profile'

describe('Tori public display names', () => {
  it('trims and normalizes a public nickname without removing accents', () => {
    expect(toriDisplayName('  Jose\u0301 Ma  ')).toBe('José Ma')
    expect(toriDisplayName('Jo  🦜')).toBe('Jo  🦜')
  })

  it('does not accept an email address, control characters, or an oversized name', () => {
    for (const raw of [' ', 'Test <person@example.org>', 'A\nB', 'x'.repeat(41)]) {
      expect(toriDisplayName(raw)).toBeNull()
    }
  })
})
