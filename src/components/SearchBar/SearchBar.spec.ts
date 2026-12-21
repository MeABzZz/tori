// @vitest-environment jsdom

import { act, createElement, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SearchBar from './index'

const mocked = vi.hoisted(() => ({
  search: vi.fn(),
  saveHistory: vi.fn(),
  push: vi.fn(),
  profiles: []
}))
vi.mock('@/PageManager', () => ({ useSecondaryPage: () => ({ push: mocked.push }) }))
vi.mock('@/hooks', () => ({
  useSearchProfiles: () => ({ profiles: mocked.profiles, isFetching: false })
}))
vi.mock('@/lib/link', () => ({
  toNote: (id: string) => `/notes/${id}`,
  toExternalContent: (q: string) => q
}))
vi.mock('@/lib/nak-parser', () => ({ parseNakReqCommand: () => null, formatFeedRequest: () => '' }))
vi.mock('../UserItem', () => ({ default: () => null, UserItemSkeleton: () => null }))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

let container: HTMLElement
let root: Root
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.clearAllMocks()
  container = document.createElement('main')
  document.body.appendChild(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})
function Fixture() {
  const [input, setInput] = useState('')
  return createElement(SearchBar, {
    input,
    setInput,
    onSearch: mocked.search,
    onSaveHistory: mocked.saveHistory
  })
}
async function enterQuery(value: string) {
  await act(async () => root.render(createElement(Fixture)))
  const input = container.querySelector<HTMLInputElement>('[role="combobox"]')!
  await act(async () => {
    input.focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  return input
}
async function press(input: HTMLInputElement, key: string) {
  await act(async () =>
    input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  )
}

describe('Tori discovery search', () => {
  it('connects the combobox to suggestions positioned below the input, and dismisses without losing focus', async () => {
    const input = await enterQuery('tori')
    const list = container.querySelector<HTMLElement>('[role="listbox"]')!
    expect(input.getAttribute('aria-expanded')).toBe('true')
    expect(input.getAttribute('aria-controls')).toBe(list.id)
    expect(input.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(list.classList).toContain('top-full')
    expect(list.classList).not.toContain('fixed')
    await press(input, 'Escape')
    expect(container.querySelector('[role="listbox"]')).toBeNull()
    expect(document.activeElement).toBe(input)
  })

  it('selects the final visible option with ArrowUp and runs the same action as clicking it', async () => {
    const input = await enterQuery('tori')
    await press(input, 'ArrowUp')
    const active = document.getElementById(input.getAttribute('aria-activedescendant')!)
    expect(active?.textContent).toContain('#tori')
    expect(active?.getAttribute('aria-selected')).toBe('true')
    await press(input, 'Enter')
    expect(mocked.search).toHaveBeenLastCalledWith({
      input: '#tori',
      search: 'tori',
      type: 'hashtag'
    })
    expect(mocked.saveHistory).toHaveBeenCalledWith('tori')
  })
})
