import PostEditor from '@/components/PostEditor'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  CREATOR_PLATFORMS,
  normalizeCreatorDraft,
  creatorDraftText,
  type CreatorPlatform
} from '@/lib/tori-creator-import'
import { toProfileEditor } from '@/lib/link'
import { useSecondaryPage } from '@/PageManager'
import { useNostr } from '@/providers/NostrProvider'
import { ArrowUpRight, ChevronDown, Link2, Sparkles, UserRound } from 'lucide-react'
import { useId, useRef, useState } from 'react'

export default function ToriCreatorHub() {
  const { pubkey } = useNostr()
  const { push } = useSecondaryPage()
  const id = useId()
  const [expanded, setExpanded] = useState(false)
  const [selectedPlatform, setSelectedPlatform] = useState<CreatorPlatform | null>(null)
  const urlInput = useRef<HTMLInputElement>(null)
  const [sourceUrl, setSourceUrl] = useState('')
  const [caption, setCaption] = useState('')
  const [ownsContent, setOwnsContent] = useState(false)
  const [review, setReview] = useState(false)
  const [editorText, setEditorText] = useState<string | null>(null)
  const draft = normalizeCreatorDraft({ sourceUrl, caption })
  const platformMismatch = !!draft && !!selectedPlatform && draft.platform !== selectedPlatform
  const ready = !!draft && ownsContent && !platformMismatch
  const selectedName = CREATOR_PLATFORMS.find(({ id }) => id === selectedPlatform)?.name
  const placeholders: Record<CreatorPlatform, string> = {
    instagram: 'https://www.instagram.com/p/…',
    facebook: 'https://www.facebook.com/naam/posts/…',
    tiktok: 'https://www.tiktok.com/@naam/video/…',
    snapchat: 'https://www.snapchat.com/spotlight/…'
  }
  const choosePlatform = (platform: CreatorPlatform) => {
    setSelectedPlatform(platform)
    setReview(false)
    if (platform !== selectedPlatform) setOwnsContent(false)
    urlInput.current?.focus({ preventScroll: true })
    urlInput.current?.scrollIntoView?.({ block: 'center', behavior: 'instant' })
  }
  if (!pubkey) return null

  return (
    <section
      className="tori-creator-panel mx-3 mb-4 overflow-hidden rounded-3xl sm:mx-5"
      aria-label="Maak Tori jouw thuis"
    >
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={`${id}-panel`}
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center gap-3 p-4 text-start focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[var(--tori-node)] sm:p-5"
      >
        <span className="tori-creator-mark flex size-12 shrink-0 items-center justify-center rounded-2xl">
          <Sparkles className="size-6" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="tori-eyebrow block text-[10px] font-bold tracking-widest">
            CREATOR MODE
          </span>
          <span className="block text-lg font-semibold tracking-tight">Jouw wereld. Eén Tori.</span>
          <span className="text-muted-foreground block text-xs leading-relaxed">
            Neem je eigen content mee, deel het met je mensen.
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`size-5 shrink-0 transition-transform motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`}
        />
      </button>
      {expanded && (
        <div id={`${id}-panel`} className="space-y-4 border-t px-4 py-4 sm:px-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {CREATOR_PLATFORMS.map((platform) => (
              <button
                key={platform.id}
                type="button"
                aria-pressed={selectedPlatform === platform.id}
                aria-label={`Deel via ${platform.name}`}
                onClick={() => choosePlatform(platform.id)}
                className="tori-platform-card flex min-h-24 flex-col items-start rounded-2xl border p-3 text-start focus-visible:outline-2 focus-visible:outline-[var(--tori-node)]"
              >
                <span
                  className="flex size-8 items-center justify-center rounded-xl text-sm font-bold text-white"
                  style={{
                    backgroundColor: platform.color,
                    color: platform.id === 'snapchat' ? '#151519' : 'white'
                  }}
                  aria-hidden="true"
                >
                  {platform.initial}
                </span>
                <p className="mt-2 text-xs font-semibold">{platform.name}</p>
                <span className="text-muted-foreground mt-1 text-xs">
                  {selectedPlatform === platform.id ? 'Geselecteerd' : 'Deel een link'}
                </span>
              </button>
            ))}
          </div>
          <p className="text-muted-foreground text-xs leading-relaxed">
            Accounts zijn nog niet gekoppeld. Je kunt nu zelf je openbare bericht delen.
            Automatische synchronisatie en het importeren van externe feeds zijn nog niet
            beschikbaar.
          </p>
          <Button
            type="button"
            variant="outline"
            className="tori-glass-action h-auto min-h-11 w-full justify-between rounded-xl text-start whitespace-normal"
            onClick={() => push(toProfileEditor())}
          >
            <span className="flex items-center gap-2">
              <UserRound /> Profiel bewerken en profielpagina toevoegen
            </span>
            <ArrowUpRight />
          </Button>
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              if (draft && ready) setReview(true)
            }}
          >
            <label htmlFor={`${id}-url`} className="block text-sm font-semibold">
              <Link2 className="me-1 inline size-4" aria-hidden="true" />{' '}
              {selectedName
                ? `Link naar jouw openbare ${selectedName}-bericht`
                : 'Link naar jouw openbare bericht'}
            </label>
            <Input
              ref={urlInput}
              id={`${id}-url`}
              type="url"
              placeholder={
                selectedPlatform ? placeholders[selectedPlatform] : placeholders.instagram
              }
              value={sourceUrl}
              onChange={(event) => {
                setSourceUrl(event.target.value)
                setOwnsContent(false)
                setReview(false)
              }}
              maxLength={2048}
              className="min-h-11 rounded-xl"
              aria-describedby={`${id}-url-help`}
              required
            />
            <p id={`${id}-url-help`} className="text-muted-foreground text-xs">
              Gebruik de originele link (geen verkorte link).{' '}
              {platformMismatch
                ? `Kies ${draft?.platform} of plak een ${selectedName}-link.`
                : sourceUrl && !draft
                  ? 'Controleer de link en het tekstlimiet.'
                  : ''}
            </p>
            <label htmlFor={`${id}-caption`} className="block text-sm font-semibold">
              Jouw bijschrift <span className="text-muted-foreground font-normal">(optioneel)</span>
            </label>
            <Textarea
              id={`${id}-caption`}
              value={caption}
              onChange={(event) => {
                setCaption(event.target.value)
                setReview(false)
              }}
              maxLength={3000}
              placeholder="Wat wil je delen?"
              className="min-h-20 rounded-xl"
            />
            <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm">
              <input
                type="checkbox"
                checked={ownsContent}
                onChange={(event) => {
                  setOwnsContent(event.target.checked)
                  setReview(false)
                }}
                className="mt-0.5 size-5 shrink-0 accent-[var(--tori-node)]"
              />
              <span>Dit is mijn eigen openbare bericht en ik wil het op Tori delen.</span>
            </label>
            <Button
              type="submit"
              disabled={!ready}
              className="tori-lime-action min-h-11 w-full rounded-xl"
            >
              Bekijk voorbeeld
            </Button>
          </form>
          {review && draft && ready && (
            <div className="space-y-3 rounded-2xl border p-3" aria-live="polite">
              <p className="text-xs font-semibold">Voorbeeld van je Tori-bericht</p>
              <p className="text-sm break-all whitespace-pre-wrap">{creatorDraftText(draft)}</p>
              <p className="text-muted-foreground text-xs">
                Dit wordt een nieuw openbaar Tori-bericht onder jouw account, zichtbaar voor je
                volgers. Er wordt niets automatisch gepubliceerd.
              </p>
              <Button
                className="tori-lime-action min-h-11 w-full rounded-xl"
                onClick={() => setEditorText(creatorDraftText(draft))}
              >
                Open berichteditor
              </Button>
            </div>
          )}
        </div>
      )}
      {editorText !== null && (
        <PostEditor
          key={editorText}
          defaultContent={editorText}
          open
          setOpen={(open) => {
            if (!open) setEditorText(null)
          }}
        />
      )}
    </section>
  )
}
