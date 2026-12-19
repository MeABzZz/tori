import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog'
import { Copy, MessageCircle, Share2, UserPlus } from 'lucide-react'
import { useState } from 'react'

const INVITE_TEXT = 'Kijk mee op Tori, een nieuwe plek voor de mensen en verhalen van Suriname.'

export default function InviteFriends({ className }: { className?: string }) {
  const [copyStatus, setCopyStatus] = useState('')
  const url = new URL('/', window.location.origin).href
  const message = `${INVITE_TEXT}\n${url}`
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(message)}`

  return (
    <Dialog onOpenChange={() => setCopyStatus('')}>
      <DialogTrigger asChild>
        <Button variant="outline" className={className}>
          <UserPlus aria-hidden="true" className="size-4" /> Nodig vrienden uit
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Nodig vrienden uit</DialogTitle>
          <DialogDescription>
            Deel de Tori-preview met je vrienden. Zij kunnen meteen kijken, zonder account.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Button asChild>
            <a href={whatsapp} target="_blank" rel="noopener noreferrer">
              <MessageCircle aria-hidden="true" className="size-4" /> Deel via WhatsApp
            </a>
          </Button>
          {typeof navigator.share === 'function' && (
            <Button
              variant="outline"
              onClick={async () => {
                try {
                  await navigator.share({ title: 'Tori', text: INVITE_TEXT, url })
                } catch (error) {
                  if (!(error instanceof Error && error.name === 'AbortError')) {
                    setCopyStatus('Delen is niet gelukt. Kopieer de link hieronder.')
                  }
                }
              }}
            >
              <Share2 aria-hidden="true" className="size-4" /> Meer deelopties
            </Button>
          )}
          <Button
            variant="ghost"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url)
                setCopyStatus('Link gekopieerd.')
              } catch {
                setCopyStatus('Selecteer en kopieer de link hieronder.')
              }
            }}
          >
            <Copy aria-hidden="true" className="size-4" /> Kopieer link
          </Button>
          <input
            aria-label="Tori-link"
            className="bg-background text-muted-foreground w-full rounded-md border px-3 py-2 text-xs"
            value={url}
            readOnly
            onFocus={(event) => event.currentTarget.select()}
          />
          {copyStatus && (
            <p role="status" className="text-muted-foreground text-xs">
              {copyStatus}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
