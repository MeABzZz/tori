import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, MapPin } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { newsPilot } from '@/components/ToriNews/catalog'
import { usePrimaryPage } from '@/PageManager'
import { upcomingFeaturedEvents, type FeaturedEvent } from './featured'

const themeClasses: Record<FeaturedEvent['theme'], string> = {
  festival: 'bg-[#192923] text-[#fcfbf5]',
  calendar: 'bg-[#d6f27e] text-[#192923]',
  nightlife: 'bg-[#262037] text-[#fcfbf5]'
}

function EventIllustration({ theme }: { theme: FeaturedEvent['theme'] }) {
  // Brand-native, abstract editorial art, not organizer artwork or event photography.
  return (
    <div
      className="pointer-events-none absolute inset-y-0 right-0 w-[58%] overflow-hidden"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 240 250"
        className="absolute inset-0 size-full"
        preserveAspectRatio="xMaxYMid slice"
        fill="none"
      >
        {theme === 'festival' ? (
          <>
            <circle cx="190" cy="95" r="96" fill="#c6f94a" opacity=".06" />
            <circle cx="190" cy="95" r="66" stroke="#c6f94a" opacity=".12" />
            <g stroke="#c6f94a" strokeWidth="2" strokeLinecap="round" opacity=".65">
              <path d="M190 52v-22m0 90v22m-43-47h-22m130 0h-22m-74-31-17-17m76 76 17 17m-76-20-17 17m76-76 17-17" />
              <path d="M190 70v-6m0 62v-6m-25-25h-6m62 0h-6" />
            </g>
            <circle cx="190" cy="95" r="6" fill="#c6f94a" />
            <g stroke="#f9be6a" strokeLinecap="round" opacity=".58">
              <path d="M126 166v-20m0 40v20m-10-30H96m40 0h20m-24-4 13-13m-25 21-13 13m25-13 13 13m-25-21-13-13" />
              <circle cx="212" cy="190" r="2" fill="#f9be6a" />
              <circle cx="148" cy="32" r="2" fill="#f9be6a" />
            </g>
          </>
        ) : theme === 'nightlife' ? (
          <>
            <circle cx="190" cy="126" r="106" fill="#a690ea" opacity=".09" />
            {[34, 48, 68, 84, 90].map((r) => (
              <circle key={r} cx="190" cy="126" r={r} stroke="#b4a0f3" opacity=".26" />
            ))}
            <circle cx="190" cy="126" r="20" fill="#c6f94a" opacity=".6" />
            <circle cx="190" cy="126" r="3" fill="#262037" />
            <path
              d="M124 46l21 31m96 36-30 13"
              stroke="#eecfe9"
              strokeWidth="3"
              strokeLinecap="round"
              opacity=".5"
            />
          </>
        ) : (
          <g transform="translate(118 54)" stroke="#192923" opacity=".22">
            <rect width="105" height="139" rx="15" strokeWidth="2" />
            <path d="M0 33h105M25 0v17m55-17v17" strokeWidth="3" strokeLinecap="round" />
            {[0, 1, 2].map((row) =>
              [0, 1, 2].map((col) => (
                <rect
                  key={row * 3 + col}
                  x={18 + col * 27}
                  y={48 + row * 25}
                  width="17"
                  height="16"
                  rx="4"
                  fill={row === 2 && col === 2 ? '#192923' : 'none'}
                />
              ))
            )}
          </g>
        )}
      </svg>
    </div>
  )
}

function EventCard({ event }: { event: FeaturedEvent }) {
  return (
    <a
      href={event.href}
      target="_blank"
      rel="noopener noreferrer"
      className={`relative flex min-h-52 w-full flex-col justify-between overflow-hidden rounded-[1.25rem] p-5 outline-none focus-visible:ring-2 focus-visible:ring-[#c6f94a] focus-visible:ring-inset sm:min-h-56 sm:p-6 ${themeClasses[event.theme]}`}
    >
      <EventIllustration theme={event.theme} />
      <div className="relative z-10 max-w-[90%]">
        <span
          className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold tracking-widest uppercase ${event.theme === 'calendar' ? 'bg-[#192923] text-[#fcfbf5]' : 'bg-[#c6f94a] text-[#192923]'}`}
        >
          {event.category}
        </span>
        <h3 className="font-display mt-3 max-w-sm text-[1.65rem] leading-tight font-bold tracking-tight sm:text-3xl">
          {event.title}
        </h3>
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold">
          <span className="inline-flex items-center gap-1">
            <CalendarDays aria-hidden="true" className="size-3.5" />
            {event.dateLabel}
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPin aria-hidden="true" className="size-3.5" />
            {event.location}
          </span>
        </div>
        <p className="mt-2 max-w-[16rem] text-xs leading-relaxed opacity-90">{event.details}</p>
      </div>
      <span className="relative z-10 mt-4 flex items-center gap-2 text-sm font-bold">
        {event.action}
        <ArrowUpRight aria-hidden="true" className="size-4" />
        <span className="sr-only"> (opent externe bron in een nieuw tabblad)</span>
      </span>
    </a>
  )
}

export default function ToriEventHero({ inDiscovery = false }: { inDiscovery?: boolean }) {
  const { navigate } = usePrimaryPage()
  const [now, setNow] = useState(Date.now)
  const [selected, setSelected] = useState(0)
  const viewport = useRef<HTMLDivElement>(null)
  const cards = upcomingFeaturedEvents(now)
  const active = Math.min(selected, Math.max(0, cards.length - 1))
  const showNavigation = cards.length > 1

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    const update = () => setNow(Date.now())
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  if (!newsPilot || cards.length === 0) return null

  const go = (index: number) => {
    const rail = viewport.current
    const next = Math.max(0, Math.min(index, cards.length - 1))
    const slide = rail?.children[next] as HTMLElement | undefined
    if (!rail || !slide) return
    rail.scrollTo({
      left:
        rail.scrollLeft + slide.getBoundingClientRect().left - rail.getBoundingClientRect().left,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    })
    setSelected(next)
  }
  const onScroll = () => {
    const rail = viewport.current
    if (!rail) return
    const left = rail.getBoundingClientRect().left
    let nearest = 0
    let nearestDistance = Infinity
    Array.from(rail.children).forEach((child, index) => {
      const distance = Math.abs(child.getBoundingClientRect().left - left)
      if (distance < nearestDistance) {
        nearest = index
        nearestDistance = distance
      }
    })
    setSelected(nearest)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    go(active + (event.key === 'ArrowRight' ? 1 : -1))
  }

  return (
    <section className="mx-3 mt-5 mb-4 sm:mx-5" aria-label="Uitgelichte evenementen">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-muted-foreground text-[10px] font-bold tracking-widest uppercase">
            Ontdek Suriname
          </p>
          <h2 className="font-display text-xl font-bold tracking-tight">Wat is er te doen?</h2>
        </div>
        {!inDiscovery && (
          <button
            type="button"
            onClick={() => navigate('search')}
            className="focus-visible:ring-ring min-h-11 rounded-lg px-2 text-xs font-semibold underline underline-offset-4 outline-none focus-visible:ring-2"
          >
            Ontdek meer
          </button>
        )}
      </div>
      <div
        role="region"
        aria-roledescription="carrousel"
        aria-label="Evenementen"
        onKeyDown={onKeyDown}
      >
        <div
          ref={viewport}
          onScroll={onScroll}
          className="flex snap-x snap-mandatory [scrollbar-width:none] gap-3 overflow-x-auto overscroll-x-contain [&::-webkit-scrollbar]:hidden"
        >
          {cards.map((event, index) => (
            <div
              key={event.id}
              role="group"
              aria-roledescription="dia"
              aria-label={`${index + 1} van ${cards.length}`}
              className="min-w-0 flex-[0_0_100%] snap-start"
            >
              <EventCard event={event} />
            </div>
          ))}
        </div>
        {showNavigation && (
          <div className="mt-1 flex items-center justify-between">
            <span className="text-muted-foreground text-xs" role="status" aria-live="polite">
              {active + 1} / {cards.length}
            </span>
            <div className="flex items-center" aria-label="Selecteer evenement">
              {cards.map((card, index) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => go(index)}
                  aria-label={`Toon ${card.title}`}
                  aria-current={index === active ? 'true' : undefined}
                  className="focus-visible:ring-ring grid size-11 place-items-center rounded-full outline-none focus-visible:ring-2"
                >
                  <span
                    className={`h-1.5 rounded-full ${index === active ? 'bg-foreground w-6' : 'bg-muted-foreground/40 w-1.5'}`}
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => go(active - 1)}
                disabled={active === 0}
                aria-label="Vorig evenement"
                className="focus-visible:ring-ring grid size-11 place-items-center rounded-full border outline-none focus-visible:ring-2 disabled:opacity-40"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => go(active + 1)}
                disabled={active === cards.length - 1}
                aria-label="Volgend evenement"
                className="focus-visible:ring-ring grid size-11 place-items-center rounded-full border outline-none focus-visible:ring-2 disabled:opacity-40"
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
