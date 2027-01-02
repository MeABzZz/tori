// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import ToriCreatorHub from './index'

vi.mock('@/providers/NostrProvider', () => ({ useNostr: () => ({ pubkey: 'local-creator' }) }))
vi.mock('@/lib/link', () => ({ toProfileEditor: () => '/profile-editor' }))
vi.mock('@/PageManager', () => ({ useSecondaryPage: () => ({ push: vi.fn() }) }))
vi.mock('@/components/PostEditor', () => ({
  default: ({ defaultContent }: { defaultContent: string }) => (
    <div data-composer>{defaultContent}</div>
  )
}))

describe('ToriCreatorHub', () => {
  it('displays real availability and requires ownership consent and review before opening editor', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    try {
      await act(async () => root.render(<ToriCreatorHub />))
      await act(async () => (host.querySelector('button') as HTMLButtonElement).click())
      expect(host.textContent).toContain('Accounts zijn nog niet gekoppeld')
      expect(host.textContent).toContain('Snapchat')
      const input = host.querySelector('input[type=url]') as HTMLInputElement
      const consent = host.querySelector('input[type=checkbox]') as HTMLInputElement
      const submit = host.querySelector('button[type=submit]') as HTMLButtonElement
      expect(submit.disabled).toBe(true)
      const platformButtons = ['Instagram', 'Facebook', 'TikTok', 'Snapchat'].map((name) =>
        host.querySelector<HTMLButtonElement>(`button[aria-label="Deel via ${name}"]`)!
      )
      for (const button of platformButtons) {
        await act(async () => button.click())
        expect(button.getAttribute('aria-pressed')).toBe('true')
        expect(document.activeElement).toBe(input)
        expect(input.placeholder.toLowerCase()).toContain(
          button.getAttribute('aria-label')!.split(' ').at(-1)!.toLowerCase()
        )
      }
      await act(async () => platformButtons[0].click())
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
          input,
          'https://www.instagram.com/p/ABC?igsh=tracking'
        )
        input.dispatchEvent(new Event('input', { bubbles: true }))
      })
      expect(submit.disabled).toBe(true)
      await act(async () => consent.click())
      expect(submit.disabled).toBe(false)
      await act(async () => platformButtons[1].click())
      expect(submit.disabled).toBe(true)
      expect(consent.checked).toBe(false)
      await act(async () => consent.click())
      expect(submit.disabled).toBe(true)
      await act(async () => platformButtons[0].click())
      await act(async () => consent.click())
      expect(submit.disabled).toBe(false)
      expect(host.querySelector('[data-composer]')).toBeNull()
      await act(async () =>
        host
          .querySelector('form')!
          .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      )
      expect(host.textContent).toContain('Er wordt niets automatisch gepubliceerd')
      expect(host.querySelector('[data-composer]')).toBeNull()
      const open = [...host.querySelectorAll('button')].find(
        (button) => button.textContent === 'Open berichteditor'
      )!
      await act(async () => open.click())
      expect(host.querySelector('[data-composer]')?.textContent).toContain(
        'https://www.instagram.com/p/ABC'
      )
      expect(host.querySelector('[data-composer]')?.textContent).not.toContain('igsh')
    } finally {
      await act(async () => root.unmount())
      host.remove()
    }
  })
})
