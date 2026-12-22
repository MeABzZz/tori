import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog'
import { X } from 'lucide-react'
import { Dispatch } from 'react'
import AccountManager from '../AccountManager'

export default function LoginDialog({
  open,
  setOpen
}: {
  open: boolean
  setOpen: Dispatch<boolean>
}) {
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        title="Inloggen of aanmelden bij Tori"
        aria-describedby={undefined}
        className="max-h-[90dvh] sm:w-[520px]"
        bodyClassName="gap-0 px-5 pt-0 pb-6 sm:px-7 sm:pt-3"
        fitVisualViewport
        withoutClose
      >
        <div className="flex justify-end">
          <DialogClose asChild>
            <button
              type="button"
              aria-label="Sluiten"
              className="hover:bg-accent focus-visible:ring-ring flex size-11 items-center justify-center rounded-lg focus-visible:ring-2"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </DialogClose>
        </div>
        <AccountManager close={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}
