import { useEffect, useState } from 'react'
import { userIdToPubkey } from '@/lib/pubkey'
import { toriDirectory } from '@/services/tori-directory.service'
import Profile from '@/components/Profile'

export default function ToriDirectoryProfile({ id }: { id: string }) {
  const [check, setCheck] = useState<{ id: string; state: 'found' | 'missing' | 'error' } | null>(
    null
  )
  useEffect(() => {
    let active = true
    void toriDirectory()
      .then((keys) => {
        if (active) setCheck({ id, state: keys.includes(userIdToPubkey(id)) ? 'found' : 'missing' })
      })
      .catch(() => {
        if (active) setCheck({ id, state: 'error' })
      })
    return () => {
      active = false
    }
  }, [id])
  if (check?.id === id && check.state === 'found') return <Profile id={id} />
  return (
    <p role="status" className="text-muted-foreground px-5 py-4 text-sm">
      {check?.id !== id
        ? 'Zoeken…'
        : check.state === 'error'
          ? 'Zoeken is tijdelijk niet beschikbaar.'
          : 'Geen Tori-profiel gevonden.'}
    </p>
  )
}
