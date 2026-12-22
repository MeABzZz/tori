import { ArrowUpRight } from 'lucide-react'
import { channels, type Story } from './catalog'

const dateLabel = new Intl.DateTimeFormat('nl-SR', {
  dateStyle: 'medium',
  timeZone: 'America/Paramaribo'
})

export default function ToriStoryCard({ story }: { story: Story }) {
  return (
    <article className="bg-card mx-3 my-3 rounded-2xl border sm:mx-5">
      <a
        href={story.url}
        target="_blank"
        rel="noopener noreferrer"
        className="hover:bg-muted flex items-start justify-between gap-4 rounded-2xl p-4 outline-none focus-visible:ring-2"
      >
        <div className="min-w-0">
          <p className="text-muted-foreground mb-1 text-xs">
            {channels.find((c) => c.id === story.channelId)?.name}
            {' · '}
            {dateLabel.format(new Date(story.publishedAt))}
          </p>
          <h3 className="text-sm font-semibold break-words">{story.title}</h3>
        </div>
        <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
        <span className="sr-only">Opent de bron in een nieuw tabblad</span>
      </a>
    </article>
  )
}
