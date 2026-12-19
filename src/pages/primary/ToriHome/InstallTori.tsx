import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { isElectron, isNative } from '@/lib/platform'
import { getInstallRoute, promptInstall, subscribeInstall } from '@/lib/tori-install'
import { Download } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'

export default function InstallTori({ className }: { className?: string }) {
  const route = useSyncExternalStore(subscribeInstall, getInstallRoute, () => 'hidden')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [fallback, setFallback] = useState(false)

  if (isNative() || isElectron() || (route === 'hidden' && !open)) return null

  async function install() {
    if (busy) return
    if (route !== 'native-prompt') {
      setOpen(true)
      return
    }
    setBusy(true)
    try {
      if ((await promptInstall()) === 'unavailable') {
        setFallback(true)
        setOpen(true)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className={cn('rounded-xl', className)}
        disabled={busy}
        onClick={install}
      >
        <Download aria-hidden="true" className="size-4" /> Install app
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Install app</DialogTitle>
            <DialogDescription>
              Zet Tori op je beginscherm en open het net als je andere apps.
            </DialogDescription>
          </DialogHeader>
          {route === 'iphone-guide' ? (
            <ol className="list-decimal space-y-2 ps-5 text-sm">
              <li>Open Tori in Safari. Zit je in WhatsApp? Open de link eerst in Safari.</li>
              <li>
                Tik op <strong>Deel</strong> en kies <strong>Zet op beginscherm</strong>.
              </li>
              <li>
                Tik op <strong>Voeg toe</strong>.
              </li>
            </ol>
          ) : (
            <ol className="list-decimal space-y-2 ps-5 text-sm">
              <li>Open Tori in Chrome als je nu in WhatsApp zit.</li>
              <li>
                Open het browsermenu en kies <strong>App installeren</strong> of{' '}
                <strong>Toevoegen aan startscherm</strong>.
              </li>
              {fallback && (
                <li>Zie je die optie niet? Je kunt Tori ook gewoon in je browser gebruiken.</li>
              )}
            </ol>
          )}
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Sluiten
          </Button>
        </DialogContent>
      </Dialog>
    </>
  )
}
