import { usePrimaryPage } from '@/PageManager'
import { Button } from '@/components/ui/button'
import { useNostr } from '@/providers/NostrProvider'
import { ArrowUpRight, Newspaper } from 'lucide-react'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import {
  channels,
  defaultNewsIds,
  localChannels,
  worldChannels,
  events,
  stories as fallbackStories,
  type Story,
  newsPilot,
  parseNewsFollows,
  pickStories,
  type NewsId,
  type NewsChannel
} from './catalog'

import { fetchNewsArchive, NEWS_REFRESH_MS } from './archive'

// Packaged raster assets only; loading the directory never contacts publishers.
const marks = import.meta.glob<string>('./logos/*.webp', {
  eager: true,
  query: '?url',
  import: 'default'
})

function NewsSourceMark({ channel }: { channel: NewsChannel }) {
  const logo = marks[`./logos/${channel.id}.webp`]
  const [failed, setFailed] = useState(false)
  return logo && !failed ? (
    <span
      className={`grid h-11 shrink-0 place-items-center overflow-hidden rounded-lg border ${channel.id === 'united-news' ? 'w-[4.75rem] bg-[#17171b] px-1' : 'w-11 bg-white'}`}
    >
      <img
        src={logo}
        alt=""
        width={44}
        height={44}
        decoding="async"
        onError={() => setFailed(true)}
        className="size-full object-contain"
      />
    </span>
  ) : (
    <span
      aria-hidden="true"
      className="bg-muted grid size-11 shrink-0 place-items-center rounded-lg text-xs font-bold"
    >
      {channel.mark}
    </span>
  )
}

const change = 'tori:news-follows'
function subscribe(listener: () => void) {
  window.addEventListener(change, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(change, listener)
    window.removeEventListener('storage', listener)
  }
}

export function useNewsFollows() {
  const { pubkey } = useNostr()
  const key = `tori:news-pilot:follows:${pubkey ?? 'guest'}`
  const raw = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return window.localStorage.getItem(key)
      } catch {
        return null
      }
    },
    () => null
  )
  const ids = useMemo(() => parseNewsFollows(raw), [raw])
  const toggle = (id: NewsId) => {
    try {
      // Read at click time so a second tab cannot overwrite a recent edit from stale state.
      const current = parseNewsFollows(window.localStorage.getItem(key))
      window.localStorage.setItem(
        key,
        JSON.stringify(
          current.includes(id) ? current.filter((other) => other !== id) : [...current, id]
        )
      )
      window.dispatchEvent(new Event(change))
      return true
    } catch {
      return false
    }
  }
  return { ids, toggle }
}

export function useNewsArchive(enabled: boolean, refreshCount = 0) {
  const [archive, setArchive] = useState<Story[] | null>(null)
  useEffect(() => {
    if (!enabled) return
    let active = true
    const refresh = (force = false) => {
      void fetchNewsArchive(force)
        .then((value) => {
          if (active) setArchive(value)
        })
        .catch(() => {})
    }
    const resume = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    refresh(refreshCount > 0)
    const timer = window.setInterval(resume, NEWS_REFRESH_MS)
    window.addEventListener('focus', resume)
    document.addEventListener('visibilitychange', resume)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', resume)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [enabled, refreshCount])
  return archive ?? fallbackStories
}

export function useFollowedNewsStories(refreshCount = 0) {
  const { ids } = useNewsFollows()
  const archive = useNewsArchive(newsPilot && ids.length > 0, refreshCount)
  return useMemo(() => (newsPilot ? pickStories(ids, archive.length, archive) : []), [ids, archive])
}

const dateLabel = new Intl.DateTimeFormat('nl-SR', {
  dateStyle: 'medium',
  timeZone: 'America/Paramaribo'
})

function HeadlineList({ ids }: { ids: readonly NewsId[] }) {
  const archive = useNewsArchive(ids.length > 0)
  const [count, setCount] = useState(8)
  const stories = pickStories(ids, count, archive)
  const more = pickStories(ids, count + 1, archive).length > count
  if (!stories.length)
    return <p className="text-muted-foreground text-sm">Nog geen berichten van deze bron.</p>
  return (
    <>
      <ul className="divide-y">
        {stories.map((story) => (
          <li key={story.url}>
            <a
              className="hover:bg-muted focus-visible:ring-ring flex items-center justify-between gap-3 rounded-lg px-2 py-3 focus-visible:ring-2"
              href={story.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <div className="min-w-0">
                <p className="text-muted-foreground mb-1 text-xs">
                  {channels.find(({ id }) => id === story.channelId)?.name} ·{' '}
                  {dateLabel.format(new Date(story.publishedAt))}
                </p>
                <p className="text-sm font-semibold">{story.title}</p>
              </div>
              <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
            </a>
          </li>
        ))}
      </ul>
      {more && (
        <Button variant="outline" className="mt-2 min-h-11" onClick={() => setCount(count + 8)}>
          Meer berichten
        </Button>
      )}
    </>
  )
}

export function NewsDirectory() {
  const { ids, toggle } = useNewsFollows()
  if (!newsPilot) return null
  return (
    <section
      className="bg-card mx-3 mt-4 rounded-2xl border p-4 sm:mx-5 sm:p-6"
      aria-label="Nieuws"
    >
      <div className="mb-4 flex items-center gap-2">
        <Newspaper aria-hidden="true" className="size-5" />
        <h2 className="font-display text-xl font-bold">Nieuws</h2>
      </div>
      <p className="text-muted-foreground mb-4 text-sm">
        Kies zelf je nieuwsbronnen. Je keuze blijft op dit apparaat.
      </p>
      {(
        [
          { title: 'Suriname', sources: localChannels },
          { title: 'Wereldnieuws', sources: worldChannels },
          { title: 'Evenementen', sources: events }
        ] as const
      ).map(({ title, sources }) => (
        <section key={title} className="mt-5" aria-label={title}>
          <h3 className="font-display mb-2 text-base font-bold">{title}</h3>
          <ul className="space-y-3">
            {sources.map((channel) => (
              <li className="rounded-xl border p-3" key={channel.id}>
                <div className="flex flex-wrap items-center gap-3">
                  <NewsSourceMark channel={channel} />
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-bold">{channel.name}</h4>
                    <p className="text-muted-foreground text-xs">
                      {events.some(({ id }) => id === channel.id) ? 'Evenement' : 'Nieuwsbron'}
                    </p>
                  </div>
                  <FollowButton
                    channel={channel}
                    followed={ids.includes(channel.id)}
                    toggle={toggle}
                  />
                </div>
                <details className="mt-2">
                  <summary className="cursor-pointer py-2 text-sm font-medium">
                    Bekijk profiel
                  </summary>
                  <p className="bg-muted mb-2 inline-flex rounded-full px-2 py-1 text-xs font-medium">
                    Nog niet geclaimd
                  </p>
                  <p className="text-muted-foreground mb-2 text-xs">
                    Tori verzamelt links. Deze pagina wordt niet beheerd door de redactie.
                  </p>
                  <HeadlineList ids={[channel.id]} />
                  <a
                    href={channel.site}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-10 items-center gap-1 text-sm font-medium underline"
                  >
                    Naar de website <ArrowUpRight aria-hidden="true" className="size-3" />
                  </a>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  )
}

function FollowButton({
  channel,
  followed,
  toggle
}: {
  channel: NewsChannel
  followed: boolean
  toggle: (id: NewsId) => boolean
}) {
  const [failed, setFailed] = useState(false)
  return (
    <div className="shrink-0">
      <Button
        variant={followed ? 'secondary' : 'outline'}
        className="min-h-11"
        aria-label={followed ? `${channel.name} ontvolgen` : `${channel.name} volgen`}
        onClick={() => setFailed(!toggle(channel.id))}
      >
        {followed ? 'Volgend' : 'Volgen'}
      </Button>
      {failed && (
        <p role="status" className="text-destructive text-xs">
          Opslaan lukt niet.
        </p>
      )}
    </div>
  )
}

export function NewsFeedShelf({ empty = false }: { empty?: boolean }) {
  const { ids } = useNewsFollows()
  const { navigate } = usePrimaryPage()
  if (!newsPilot || (!empty && !ids.length)) return null
  return (
    <aside className="bg-card mx-3 my-4 rounded-2xl border p-4 sm:mx-5" aria-label="Lokaal nieuws">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display flex items-center gap-2 font-bold">
          <Newspaper aria-hidden="true" className="size-4" /> Lokaal nieuws
        </h2>
        <Button variant="ghost" onClick={() => navigate('search')}>
          Bekijk bronnen
        </Button>
      </div>
      {empty ? (
        <HeadlineList ids={ids.length ? ids : defaultNewsIds} />
      ) : (
        <details>
          <summary className="cursor-pointer py-2 text-sm">Nieuws van bronnen die je volgt</summary>
          <HeadlineList ids={ids} />
        </details>
      )}
    </aside>
  )
}
