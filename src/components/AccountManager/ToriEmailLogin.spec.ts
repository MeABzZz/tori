// @vitest-environment jsdom

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ToriEmailLogin from './ToriEmailLogin'

type Challenge = {
  callback: (token: string) => void
  'error-callback': () => void
  'expired-callback': () => void
}

const mocked = vi.hoisted(() => {
  const challenge = { options: null as Challenge | null }
  return {
    sendCode: vi.fn(async () => {}),
    login: vi.fn(async () => {}),
    challenge,
    load: vi.fn(async () => ({
      render: vi.fn((_container: HTMLElement, options: Challenge) => {
        challenge.options = options
        return 'fixture'
      }),
      reset: vi.fn(),
      remove: vi.fn()
    }))
  }
})

vi.mock('@/providers/NostrProvider', () => ({
  useNostr: () => ({ toriEmailLogin: mocked.login })
}))
vi.mock('@/providers/NostrProvider/tori-email.signer', () => ({
  requestToriCode: mocked.sendCode,
  ToriEmailError: class extends Error {}
}))
vi.mock('./tori-turnstile', () => ({ loadToriTurnstile: mocked.load }))

let container: HTMLElement
let root: Root

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  mocked.challenge.options = null
  vi.clearAllMocks()
  container = document.createElement('main')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

const input = (id: string) => container.querySelector<HTMLInputElement>(`#${id}`)!
const button = (label: string) =>
  Array.from(container.querySelectorAll('button')).find((node) => node.textContent === label)!
const change = (target: HTMLInputElement, value: string) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(target, value)
  target.dispatchEvent(new Event('input', { bubbles: true }))
}
const submit = (label: string) => {
  const submitter = button(label)
  submitter.form!.dispatchEvent(
    new SubmitEvent('submit', { bubbles: true, cancelable: true, submitter })
  )
}

describe('Tori email login UI', () => {
  it('accepts an existing code without requesting another email and supports formatted paste', async () => {
    const success = vi.fn()
    await act(async () =>
      root.render(
        createElement(ToriEmailLogin, { back: vi.fn(), onSuccess: success, siteKey: 'fixture' })
      )
    )
    await act(async () => change(input('tori-invite-email'), 'example@example.test'))
    await act(async () => button('Ik heb al een code').click())
    expect(container.textContent).toContain('example@example.test')
    expect(input('tori-email-code').autocomplete).toBe('one-time-code')
    expect(mocked.sendCode).not.toHaveBeenCalled()
    await act(async () => {
      mocked.challenge.options?.callback('fixture-challenge')
      change(input('tori-email-code'), '1234 5678')
    })
    expect(input('tori-email-code').value).toBe('12345678')
    expect(button('Inloggen').disabled).toBe(false)
    await act(async () => submit('Inloggen'))
    expect(mocked.login).toHaveBeenCalledWith(
      'example@example.test',
      '12345678',
      'fixture-challenge'
    )
    expect(success).toHaveBeenCalledOnce()
  })

  it('keeps the address while resending and clears the old code', async () => {
    await act(async () =>
      root.render(createElement(ToriEmailLogin, { back: vi.fn(), onSuccess: vi.fn() }))
    )
    await act(async () => change(input('tori-invite-email'), 'example@example.test'))
    await act(async () => submit('Stuur mij een code'))
    await act(async () => change(input('tori-email-code'), '123'))
    expect(button('Inloggen').disabled).toBe(true)
    expect(button('Nieuwe code sturen').disabled).toBe(false)
    await act(async () => submit('Nieuwe code sturen'))
    expect(mocked.sendCode.mock.calls).toEqual([
      ['example@example.test', ''],
      ['example@example.test', '']
    ])
    expect(input('tori-email-code').value).toBe('')
    expect(mocked.login).not.toHaveBeenCalled()
  })

  it('offers recovery if the security widget errors', async () => {
    await act(async () =>
      root.render(
        createElement(ToriEmailLogin, { back: vi.fn(), onSuccess: vi.fn(), siteKey: 'fixture' })
      )
    )
    expect(button('Stuur mij een code').disabled).toBe(true)
    await act(async () => mocked.challenge.options?.['error-callback']())
    await act(async () => button('Beveiligingscontrole opnieuw proberen').click())
    expect(mocked.load).toHaveBeenCalledTimes(2)
    await act(async () => mocked.challenge.options?.callback('new-token'))
    expect(button('Stuur mij een code').disabled).toBe(false)
  })
})
