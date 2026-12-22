import { describe, expect, it } from 'vitest'
import { installRoute } from './tori-install'

describe('Tori install entry point', () => {
  const phone = {
    installed: false,
    hasPrompt: false,
    userAgent: 'iPhone Safari',
    platform: 'iPhone',
    touchPoints: 5
  }

  it('offers clear steps for iPhones and desktop-mode iPads', () => {
    expect(installRoute(phone)).toBe('iphone-guide')
    expect(installRoute({ ...phone, userAgent: 'Safari', platform: 'MacIntel' })).toBe(
      'iphone-guide'
    )
  })
  it('uses Android browser install if available, and otherwise shows menu instructions', () => {
    const android = { ...phone, userAgent: 'Android Chrome', platform: 'Linux arm' }
    expect(installRoute({ ...android, hasPrompt: true })).toBe('native-prompt')
    expect(installRoute(android)).toBe('android-guide')
  })
  it('disappears from the installed app and skips unsupported desktops', () => {
    expect(installRoute({ ...phone, installed: true, hasPrompt: true })).toBe('hidden')
    expect(
      installRoute({ ...phone, userAgent: 'Safari', platform: 'MacIntel', touchPoints: 0 })
    ).toBe('hidden')
  })
})
