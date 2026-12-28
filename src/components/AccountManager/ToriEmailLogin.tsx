import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useNostr } from '@/providers/NostrProvider'
import { requestToriCode, ToriEmailError } from '@/providers/NostrProvider/tori-email.signer'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'

import { loadToriTurnstile } from './tori-turnstile'

export default function ToriEmailLogin({
  back,
  siteKey,
  onSuccess,
  reauth = false
}: {
  siteKey?: string
  reauth?: boolean
  back: () => void
  onSuccess: () => void
}) {
  const { toriEmailLogin } = useNostr()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const hintId = useId()
  const errorId = useId()
  const [codeWasSent, setCodeWasSent] = useState(false)
  const [codeSent, setCodeSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef(false)
  const container = useRef<HTMLDivElement>(null)
  const resetChallenge = useRef<() => void>(() => {})
  const [challenge, setChallenge] = useState('')
  const [challengeError, setChallengeError] = useState(false)
  const [challengeAttempt, setChallengeAttempt] = useState(0)
  const codeLength = siteKey ? 8 : 6
  useEffect(() => {
    if (!siteKey) return
    let active = true
    let cleanup: (() => void) | undefined
    void loadToriTurnstile()
      .then((widget) => {
        if (!active || !container.current) return
        const id = widget.render(container.current, {
          sitekey: siteKey,
          callback: (token) => {
            setChallenge(token)
            setChallengeError(false)
          },
          'expired-callback': () => {
            setChallenge('')
            setChallengeError(true)
          },
          'error-callback': () => {
            setChallenge('')
            setChallengeError(true)
          }
        })
        resetChallenge.current = () => widget.reset(id)
        cleanup = () => widget.remove(id)
      })
      .catch(() => {
        if (active) setChallengeError(true)
      })
    return () => {
      active = false
      resetChallenge.current = () => {}
      cleanup?.()
    }
  }, [siteKey, challengeAttempt])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value')
    const isSending = !codeSent || action === 'resend'
    if (pending.current || (siteKey && !challenge) || (!isSending && code.length !== codeLength))
      return
    const address = email.trim()
    pending.current = true
    setBusy(true)
    setError('')
    try {
      if (isSending) {
        await requestToriCode(address, challenge)
        setEmail(address)
        setCode('')
        setCodeWasSent(true)
        setCodeSent(true)
      } else {
        await toriEmailLogin(address, code, challenge)
        onSuccess()
      }
    } catch (e) {
      const reason = e instanceof ToriEmailError ? e.code : 'unavailable'
      setError(
        reason === 'invalid_code'
          ? 'Deze code klopt niet of is verlopen. Vraag zo nodig een nieuwe aan.'
          : reason === 'rate_limited'
            ? 'Te veel pogingen. Probeer het later opnieuw.'
            : isSending
              ? 'De code kon niet worden aangevraagd. Probeer het opnieuw.'
              : 'Inloggen lukt nu niet. Probeer het zo opnieuw.'
      )
    } finally {
      if (siteKey) {
        setChallenge('')
        resetChallenge.current()
      }
      pending.current = false
      setBusy(false)
    }
  }

  function resetAddress() {
    setCode('')
    setError('')
    setCodeWasSent(false)
    setCodeSent(false)
  }

  return (
    <div className="space-y-4">
      <Button type="button" variant="ghost" className="min-h-11" disabled={busy} onClick={back}>
        Terug
      </Button>
      <h2 className="text-xl font-semibold">
        {codeSent ? 'Vul je inlogcode in' : 'Verder met e-mail'}
      </h2>
      {reauth && (
        <p role="alert" className="text-sm">
          Je sessie is verlopen. Gebruik het oorspronkelijke e-mailadres van dit account om opnieuw
          in te loggen. Je account blijft bewaard.
        </p>
      )}
      <p id={hintId} className="text-muted-foreground text-sm break-words" role="status">
        {codeSent ? (
          <>
            {codeWasSent ? 'Kijk in je inbox of spam voor de code voor ' : 'Vul de code in voor '}
            <strong dir="auto">{email}</strong>. De code heeft {codeLength} cijfers.
          </>
        ) : siteKey ? (
          'Gebruik je eigen e-mailadres. Geen uitnodiging of wachtwoord nodig.'
        ) : (
          'Gebruik het e-mailadres waarop je bent uitgenodigd. Je hebt geen wachtwoord nodig.'
        )}
      </p>
      <form className="space-y-4" onSubmit={submit} aria-busy={busy}>
        {codeSent ? (
          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="tori-email-code">
              Inlogcode
            </label>
            <Input
              key="code"
              id="tori-email-code"
              className="min-h-11 tracking-wider"
              aria-describedby={error ? `${hintId} ${errorId}` : hintId}
              aria-invalid={!!error}
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, '').slice(0, codeLength))
                setError('')
              }}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern={`[0-9]{${codeLength}}`}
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
              key="email"
              id="tori-invite-email"
              type="email"
              className="min-h-11"
              aria-describedby={error ? `${hintId} ${errorId}` : hintId}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setError('')
              }}
              autoCapitalize="none"
              spellCheck={false}
              autoComplete="email"
              maxLength={254}
              disabled={busy}
              autoFocus
              required
            />
          </div>
        )}
        {siteKey && (
          <div className="space-y-2">
            <div ref={container} />
            {challengeError ? (
              <Button
                type="button"
                variant="outline"
                className="min-h-11 w-full"
                onClick={() => {
                  setChallenge('')
                  setChallengeError(false)
                  setChallengeAttempt((attempt) => attempt + 1)
                }}
              >
                Beveiligingscontrole opnieuw proberen
              </Button>
            ) : !challenge && !busy ? (
              <p role="status" className="text-muted-foreground text-sm">
                Beveiliging wordt gecontroleerd…
              </p>
            ) : null}
          </div>
        )}
        {error && (
          <p id={errorId} role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
        <Button
          type="submit"
          className="min-h-11 w-full"
          disabled={busy || (codeSent && code.length !== codeLength) || (!!siteKey && !challenge)}
        >
          {busy ? 'Even wachten…' : codeSent ? 'Inloggen' : 'Stuur mij een code'}
        </Button>
        {codeSent ? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="ghost"
              className="min-h-11"
              disabled={busy}
              onClick={resetAddress}
            >
              E-mailadres wijzigen
            </Button>
            <Button
              type="submit"
              value="resend"
              variant="ghost"
              className="min-h-11"
              formNoValidate
              disabled={busy || (!!siteKey && !challenge)}
            >
              Nieuwe code sturen
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 w-full"
            disabled={busy}
            onClick={(event) => {
              const input =
                event.currentTarget.form?.querySelector<HTMLInputElement>('input[type="email"]')
              if (!input?.reportValidity()) return
              setEmail(email.trim())
              setError('')
              setCodeWasSent(false)
              setCodeSent(true)
            }}
          >
            Ik heb al een code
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
