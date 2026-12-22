import SearchInput from '@/components/SearchInput'
import { useSearchProfiles } from '@/hooks'
import { toExternalContent, toNote } from '@/lib/link'
import { formatFeedRequest, parseNakReqCommand } from '@/lib/nak-parser'
import { normalizeUrl } from '@/lib/url'
import { cn } from '@/lib/utils'
import { useSecondaryPage } from '@/PageManager'
import modalManager from '@/services/modal-manager.service'
import { TSearchParams } from '@/types'
import { Hash, MessageSquare, Notebook, Search, Server, Terminal } from 'lucide-react'
import { nip19 } from 'nostr-tools'
import {
  forwardRef,
  HTMLAttributes,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState
} from 'react'
import { useTranslation } from 'react-i18next'
import UserItem, { UserItemSkeleton } from '../UserItem'

const SearchBar = forwardRef<
  TSearchBarRef,
  {
    input: string
    setInput: (input: string) => void
    onSearch: (params: TSearchParams | null) => void
    onSaveHistory: (text: string) => void
  }
>(({ input, setInput, onSearch, onSaveHistory }, ref) => {
  const { t } = useTranslation()
  const { push } = useSecondaryPage()
  const [debouncedInput, setDebouncedInput] = useState(input)
  const isIdSearch = useMemo(() => {
    const search = debouncedInput.trim()
    if (!search) return false
    if (/^[0-9a-f]{64}$/.test(search)) return true
    const id = search.startsWith('nostr:') ? search.slice(6) : search
    return /^(npub1|nprofile1|note1|nevent1|naddr1)/.test(id)
  }, [debouncedInput])
  const { profiles, isFetching: isFetchingProfiles } = useSearchProfiles(
    isIdSearch ? '' : debouncedInput,
    5
  )
  const [searching, setSearching] = useState(false)
  const [displayList, setDisplayList] = useState(false)
  const [selectableOptions, setSelectableOptions] = useState<TSearchParams[]>([])
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const normalizedUrl = useMemo(() => {
    if (['w', 'ws', 'ws:', 'ws:/', 'wss', 'wss:', 'wss:/'].includes(input)) {
      return undefined
    }
    if (!input.includes('.')) {
      return undefined
    }
    try {
      return normalizeUrl(input)
    } catch {
      return undefined
    }
  }, [input])
  const id = useId()
  const resultsId = `${id}-results`
  const optionId = (index: number) => `${resultsId}-${index}`

  useImperativeHandle(ref, () => ({
    focus: () => {
      searchInputRef.current?.focus()
    },
    blur: () => {
      searchInputRef.current?.blur()
    }
  }))

  useEffect(() => {
    if (!input) {
      onSearch(null)
    }
    setSelectedIndex(-1)
  }, [input])

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedInput(input)
    }, 500)

    return () => {
      clearTimeout(handler)
    }
  }, [input])

  const blur = () => {
    setSearching(false)
    searchInputRef.current?.blur()
  }

  const saveHistory = useCallback(() => {
    onSaveHistory(input)
  }, [input, onSaveHistory])

  const updateSearch = (params: TSearchParams) => {
    saveHistory()
    blur()

    if (params.type === 'note') {
      push(toNote(params.search))
    } else if (params.type === 'externalContent') {
      push(toExternalContent(params.search))
    } else {
      onSearch(params)
    }
  }

  useEffect(() => {
    const search = input.trim()
    if (!search) return

    // Check if input is a nak req command
    const request = parseNakReqCommand(search)
    if (request) {
      setSelectableOptions([
        {
          type: 'nak',
          search: formatFeedRequest(request),
          request,
          input: search
        }
      ])
      return
    }

    if (/^[0-9a-f]{64}$/.test(search)) {
      setSelectableOptions([
        { type: 'note', search },
        { type: 'profile', search }
      ])
      return
    }

    try {
      let id = search
      if (id.startsWith('nostr:')) {
        id = id.slice(6)
      }
      const { type } = nip19.decode(id)
      if (['nprofile', 'npub'].includes(type)) {
        setSelectableOptions([{ type: 'profile', search: id }])
        return
      }
      if (['nevent', 'naddr', 'note'].includes(type)) {
        setSelectableOptions([{ type: 'note', search: id }])
        return
      }
    } catch {
      // ignore
    }

    const hashtag = search.match(/[\p{L}\p{N}\p{M}]+/u)?.[0].toLowerCase() ?? ''

    setSelectableOptions([
      { type: 'notes', search },
      ...(normalizedUrl ? [{ type: 'relay', search: normalizedUrl, input: normalizedUrl }] : []),
      { type: 'externalContent', search, input },
      { type: 'hashtag', search: hashtag, input: `#${hashtag}` },
      ...profiles.map((profile) => ({
        type: 'profile',
        search: profile.npub,
        input: profile.username
      })),
      ...(profiles.length >= 5 ? [{ type: 'profiles', search }] : [])
    ] as TSearchParams[])
  }, [input, debouncedInput, profiles])

  const list = useMemo(() => {
    if (selectableOptions.length <= 0) {
      return null
    }

    const items = selectableOptions.map((option, index) => {
      if (option.type === 'note') {
        return (
          <NoteItem
            key={index}
            selected={selectedIndex === index}
            id={option.search}
            onClick={() => updateSearch(option)}
          />
        )
      }
      if (option.type === 'profile') {
        return (
          <ProfileItem
            key={index}
            selected={selectedIndex === index}
            userId={option.search}
            onClick={() => updateSearch(option)}
          />
        )
      }
      if (option.type === 'notes') {
        return (
          <NormalItem
            key={index}
            selected={selectedIndex === index}
            search={option.search}
            onClick={() => updateSearch(option)}
          />
        )
      }
      if (option.type === 'hashtag') {
        return (
          <HashtagItem
            key={index}
            selected={selectedIndex === index}
            hashtag={option.search}
            onClick={() => updateSearch(option)}
          />
        )
      }
      if (option.type === 'relay') {
        return (
          <RelayItem
            key={index}
            selected={selectedIndex === index}
            url={option.search}
            onClick={() => updateSearch(option)}
          />
        )
      }
      if (option.type === 'externalContent') {
        return (
          <ExternalContentItem
            key={index}
            selected={selectedIndex === index}
            search={option.search}
            onClick={() => updateSearch(option)}
          />
        )
      }
      if (option.type === 'nak') {
        return (
          <NakItem
            key={index}
            selected={selectedIndex === index}
            description={option.search}
            onClick={() => updateSearch(option)}
          />
        )
      }
      if (option.type === 'profiles') {
        return (
          <Item key={index} selected={selectedIndex === index} onClick={() => updateSearch(option)}>
            <div className="font-semibold">{t('Show more...')}</div>
          </Item>
        )
      }
      return null
    })
    return (
      <>
        {items.map((item, index) => (
          <div
            key={index}
            id={optionId(index)}
            role="option"
            aria-selected={selectedIndex === index}
          >
            {item}
          </div>
        ))}
        {isFetchingProfiles && profiles.length < 5 && (
          <div className="px-2" aria-hidden="true">
            <UserItemSkeleton hideFollowButton />
          </div>
        )}
      </>
    )
  }, [selectableOptions, selectedIndex, isFetchingProfiles, profiles])

  useEffect(() => {
    setDisplayList(searching && !!input)
  }, [searching, input])

  useEffect(() => {
    if (displayList && list) {
      modalManager.register(id, () => {
        setDisplayList(false)
      })
    } else {
      modalManager.unregister(id)
    }
  }, [displayList, list, id])
  useEffect(() => () => modalManager.unregister(id), [id])
  useEffect(() => {
    if (displayList && selectedIndex >= 0) {
      document.getElementById(optionId(selectedIndex))?.scrollIntoView?.({ block: 'nearest' })
    }
  }, [displayList, selectedIndex, resultsId])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.nativeEvent.isComposing) return
      if (e.key === 'Enter') {
        e.preventDefault()
        e.stopPropagation()
        if (selectableOptions.length <= 0 || !input.trim()) return
        updateSearch(selectableOptions[selectedIndex >= 0 ? selectedIndex : 0])
        return
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault()
        if (selectableOptions.length <= 0) {
          return
        }
        setSearching(true)
        setSelectedIndex((prev) => (prev + 1) % selectableOptions.length)
        return
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault()
        if (selectableOptions.length <= 0) {
          return
        }
        setSearching(true)
        setSelectedIndex((prev) =>
          prev < 0
            ? selectableOptions.length - 1
            : (prev - 1 + selectableOptions.length) % selectableOptions.length
        )
        return
      }

      if (e.key === 'Escape' && displayList) {
        e.preventDefault()
        e.stopPropagation()
        setSearching(false)
        setSelectedIndex(-1)
        return
      }
    },
    [input, onSearch, saveHistory, selectableOptions, selectedIndex, displayList]
  )

  return (
    <div className="relative flex h-full w-full items-center gap-1">
      <SearchInput
        ref={searchInputRef}
        className={cn(
          'bg-surface-background min-h-11 border-transparent shadow-inner',
          searching && 'z-50'
        )}
        type="search"
        role="combobox"
        aria-label="Zoek mensen of onderwerpen"
        aria-autocomplete="list"
        aria-expanded={!!(displayList && list)}
        aria-controls={displayList && list ? resultsId : undefined}
        aria-activedescendant={
          displayList && list && selectedIndex >= 0 ? optionId(selectedIndex) : undefined
        }
        placeholder="Zoek mensen of onderwerpen"
        value={input}
        onChange={(e) => {
          setSearching(true)
          setInput(e.target.value)
        }}
        onKeyDown={handleKeyDown}
        onFocus={() => setSearching(true)}
        onBlur={() => setSearching(false)}
      />
      {displayList && list && (
        <>
          <div className="fixed inset-0 z-40" aria-hidden="true" onClick={() => blur()} />
          <div
            id={resultsId}
            role="listbox"
            aria-label="Zoeksuggesties"
            className="bg-surface-background absolute inset-x-0 top-full z-50 mt-2 max-h-[min(45dvh,22rem)] overflow-y-auto overscroll-contain rounded-lg border p-1 shadow-lg"
            onMouseDown={(e) => e.preventDefault()}
          >
            {list}
          </div>
        </>
      )}
    </div>
  )
})
SearchBar.displayName = 'SearchBar'
export default SearchBar

export type TSearchBarRef = {
  focus: () => void
  blur: () => void
}

function NormalItem({
  search,
  onClick,
  selected
}: {
  search: string
  onClick?: () => void
  selected?: boolean
}) {
  const { t } = useTranslation()
  return (
    <Item onClick={onClick} selected={selected}>
      <div className="flex size-10 items-center justify-center">
        <Search className="text-muted-foreground shrink-0" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="truncate font-semibold">{search}</div>
        <div className="text-muted-foreground text-sm">{t('Search for notes')}</div>
      </div>
    </Item>
  )
}

function HashtagItem({
  hashtag,
  onClick,
  selected
}: {
  hashtag: string
  onClick?: () => void
  selected?: boolean
}) {
  return (
    <Item onClick={onClick} selected={selected}>
      <div className="flex size-10 items-center justify-center">
        <Hash className="text-muted-foreground shrink-0" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="truncate font-semibold">#{hashtag}</div>
        <div className="text-muted-foreground text-sm">Zoek op hashtag</div>
      </div>
    </Item>
  )
}

function NoteItem({
  id,
  onClick,
  selected
}: {
  id: string
  onClick?: () => void
  selected?: boolean
}) {
  const { t } = useTranslation()
  return (
    <Item onClick={onClick} selected={selected}>
      <div className="flex size-10 items-center justify-center">
        <Notebook className="text-muted-foreground shrink-0" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="truncate font-mono text-sm font-semibold">{id}</div>
        <div className="text-muted-foreground text-sm">{t('Go to note')}</div>
      </div>
    </Item>
  )
}

function ProfileItem({
  userId,
  onClick,
  selected
}: {
  userId: string
  onClick?: () => void
  selected?: boolean
}) {
  return (
    <div
      className={cn('hover:bg-accent cursor-pointer rounded-md px-2', selected && 'bg-accent')}
      onClick={onClick}
    >
      <UserItem
        userId={userId}
        className="pointer-events-none"
        hideFollowButton
        showFollowingBadge
      />
    </div>
  )
}

function RelayItem({
  url,
  onClick,
  selected
}: {
  url: string
  onClick?: () => void
  selected?: boolean
}) {
  const { t } = useTranslation()
  return (
    <Item onClick={onClick} selected={selected}>
      <div className="flex size-10 items-center justify-center">
        <Server className="text-muted-foreground shrink-0" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="truncate font-semibold">{url}</div>
        <div className="text-muted-foreground text-sm">{t('Go to relay')}</div>
      </div>
    </Item>
  )
}

function ExternalContentItem({
  search,
  onClick,
  selected
}: {
  search: string
  onClick?: () => void
  selected?: boolean
}) {
  const { t } = useTranslation()
  return (
    <Item onClick={onClick} selected={selected}>
      <div className="flex size-10 items-center justify-center">
        <MessageSquare className="text-muted-foreground shrink-0" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="truncate font-semibold">{search}</div>
        <div className="text-muted-foreground text-sm">{t('View discussions about this')}</div>
      </div>
    </Item>
  )
}

function NakItem({
  description,
  onClick,
  selected
}: {
  description: string
  onClick?: () => void
  selected?: boolean
}) {
  return (
    <Item onClick={onClick} selected={selected}>
      <div className="flex size-10 items-center justify-center">
        <Terminal className="text-muted-foreground shrink-0" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="truncate font-semibold">REQ</div>
        <div className="text-muted-foreground truncate text-sm">{description}</div>
      </div>
    </Item>
  )
}

function Item({
  className,
  children,
  selected,
  ...props
}: HTMLAttributes<HTMLDivElement> & { selected?: boolean }) {
  return (
    <div
      className={cn(
        'hover:bg-accent flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5',
        selected ? 'bg-accent' : '',
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}
