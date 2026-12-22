import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { createProfileDraftEvent } from '@/lib/draft-event'
import { toriDisplayName } from '@/lib/tori-profile'
import { markToriProfileCompleted } from '@/lib/tori-signup-funnel'
import { useNostr } from '@/providers/NostrProvider'
import { useId, useRef, useState, type FormEvent } from 'react'

export default function CompleteToriProfile() {
  const { account, profile, profileEvent, publish, updateProfileEvent } = useNostr()
  const inputId = useId()
  const hintId = useId()
  const errorId = useId()
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)

  if (
    account?.signerType !== 'tori-email' ||
    profile?.pubkey !== account.pubkey ||
    profile.original_username
  ) {
    return null
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pending.current) return

    const displayName = toriDisplayName(name)
    if (!displayName) {
      setError('Gebruik een naam van maximaal 40 tekens, geen e-mailadres.')
      return
    }

    pending.current = true
    setBusy(true)
    setError('')
    try {
      let original = {}
      if (profileEvent) {
        const parsed: unknown = JSON.parse(profileEvent.content)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) original = parsed
      }
      const draft = createProfileDraftEvent(
        JSON.stringify({ ...original, name: displayName, display_name: displayName }),
        profileEvent?.tags
      )
      const published = await publish(draft, { beforeBroadcast: async () => {} })
      await updateProfileEvent(published)
      markToriProfileCompleted(published)
    } catch {
      setError('Je profiel is nog niet opgeslagen. Probeer het opnieuw.')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <section className="mx-3 mb-4 rounded-2xl border p-4 sm:mx-5">
      <h2 className="text-lg font-semibold">Hoe mogen we je noemen?</h2>
      <p id={hintId} className="text-muted-foreground mt-1 text-sm">
        Deze naam is openbaar en hoeft niet uniek te zijn. Je e-mailadres blijft privé.
      </p>
      <form className="mt-4 space-y-3" onSubmit={submit} aria-busy={busy}>
        <label htmlFor={inputId} className="text-sm font-medium">
          Profielnaam
        </label>
        <Input
          id={inputId}
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setError('')
          }}
          className="min-h-11"
          aria-invalid={!!error}
          aria-describedby={error ? `${hintId} ${errorId}` : hintId}
          autoComplete="nickname"
          placeholder="Je naam of bijnaam"
          maxLength={80}
          disabled={busy}
          required
        />
        {error && (
          <p id={errorId} role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
        <Button type="submit" className="min-h-11 w-full sm:w-auto" disabled={busy}>
          {busy ? 'Opslaan…' : 'Profielnaam opslaan'}
        </Button>
      </form>
    </section>
  )
}
