import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useNostr } from '@/providers/NostrProvider'
import { requestToriCode, ToriEmailError } from '@/providers/NostrProvider/tori-email.signer'
import { useRef, useState, type FormEvent } from 'react'

export default function ToriEmailLogin({
  back,
  onSuccess
}: {
  back: () => void
  onSuccess: () => void
}) {
  const { toriEmailLogin } = useNostr()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      if (!codeSent) {
        await requestToriCode(email)
        setCodeSent(true)
      } else {
        await toriEmailLogin(email, code)
        onSuccess()
      }
    } catch (e) {
      const reason = e instanceof ToriEmailError ? e.code : 'unavailable'
      setError(
        reason === 'invalid_code'
          ? 'Deze code klopt niet of is verlopen. Vraag zo nodig een nieuwe aan.'
          : reason === 'rate_limited'
            ? 'Te veel pogingen. Probeer het later opnieuw.'
            : 'Inloggen lukt nu niet. Probeer het zo opnieuw.'
      )
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <Button variant="ghost" disabled={busy} onClick={back}>
        Terug
      </Button>
      <h2 className="text-xl font-semibold">
        {codeSent ? 'Vul je inlogcode in' : 'Verder met e-mail'}
      </h2>
      <p className="text-muted-foreground text-sm">
        {codeSent
          ? 'Is dit het adres van je uitnodiging? Dan ontvang je een code. Controleer ook je spam.'
          : 'Gebruik het e-mailadres waarop je bent uitgenodigd. Je hebt geen wachtwoord nodig.'}
      </p>
      <form className="space-y-4" onSubmit={submit} aria-busy={busy}>
        {codeSent ? (
          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="tori-email-code">
              Inlogcode
            </label>
            <Input
              id="tori-email-code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              disabled={busy}
              autoFocus
              required
            />
          </div>
        ) : (
          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="tori-invite-email">
              E-mailadres
            </label>
            <Input
              id="tori-invite-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              maxLength={254}
              disabled={busy}
              autoFocus
              required
            />
          </div>
        )}
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={busy || (codeSent && code.length !== 6)}>
          {busy ? 'Even wachten…' : codeSent ? 'Inloggen' : 'Stuur mij een code'}
        </Button>
        {codeSent && (
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setCode('')
              setError('')
              setCodeSent(false)
            }}
          >
            Ander adres of nieuwe code
          </Button>
        )}
      </form>
      <p className="text-muted-foreground text-xs">
        Berichten op Tori zijn openbaar. Tori beheert de sleutel van je e-mailaccount zodat je op
        een ander apparaat kunt inloggen.
      </p>
    </div>
  )
}
