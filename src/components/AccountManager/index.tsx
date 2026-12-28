import { isAndroid, isNative } from '@/lib/platform'
import { Separator } from '@/components/ui/separator'
import { POMEGRANATE_ENABLED } from '@/constants'
import { cn, isDevEnv } from '@/lib/utils'
import { useNostr } from '@/providers/NostrProvider'
import { ChevronRight, Eye, KeyRound, Loader2, Puzzle, Server, Smartphone } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useTranslation } from 'react-i18next'
import GoogleLogo from '@/assets/GoogleLogo'
import { markToriSignupStep } from '@/lib/tori-signup-funnel'
import { toriAuthStatus, toriEmailEnabled } from '@/providers/NostrProvider/tori-email.signer'
import ToriEmailLogin from './ToriEmailLogin'
import AccountList from '../AccountList'
import GoogleLogin from './GoogleLogin'
import NostrConnectLogin from './NostrConnectionLogin'
import NpubLogin from './NpubLogin'
import PrivateKeyLogin from './PrivateKeyLogin'
import Signup from './Signup'

type TAccountManagerPage = 'nsec' | 'bunker' | 'npub' | 'signup' | 'google' | 'tori-email' | null

// Native mobile authentication needs a system-browser callback instead of popup postMessage.
const SHOW_GOOGLE_LOGIN = POMEGRANATE_ENABLED && (!isNative() || isAndroid())

export default function AccountManager({ close }: { close?: () => void }) {
  const [page, setPage] = useState<TAccountManagerPage>(null)
  const [siteKey, setSiteKey] = useState<string>()
  const [reauth, setReauth] = useState(false)

  return (
    <>
      {page === 'tori-email' ? (
        <ToriEmailLogin
          siteKey={siteKey}
          reauth={reauth}
          back={() => {
            setReauth(false)
            setPage(null)
          }}
          onSuccess={() => close?.()}
        />
      ) : page === 'nsec' ? (
        <PrivateKeyLogin back={() => setPage(null)} onLoginSuccess={() => close?.()} />
      ) : page === 'bunker' ? (
        <NostrConnectLogin back={() => setPage(null)} onLoginSuccess={() => close?.()} />
      ) : page === 'npub' ? (
        <NpubLogin back={() => setPage(null)} onLoginSuccess={() => close?.()} />
      ) : page === 'signup' ? (
        <Signup back={() => setPage(null)} onSignupSuccess={() => close?.()} />
      ) : page === 'google' ? (
        <GoogleLogin back={() => setPage(null)} onLoginSuccess={() => close?.()} />
      ) : (
        <AccountManagerNav
          setSiteKey={setSiteKey}
          setPage={setPage}
          close={close}
          onEmailReauth={() => {
            setReauth(true)
            setPage('tori-email')
          }}
        />
      )}
    </>
  )
}

function AccountManagerNav({
  setSiteKey,
  setPage,
  close,
  onEmailReauth
}: {
  setSiteKey: (key?: string) => void
  setPage: (page: TAccountManagerPage) => void
  close?: () => void
  onEmailReauth: () => void
}) {
  const { t } = useTranslation()
  const { nip07Login, nip55Login, accounts } = useNostr()
  const hasExtension = !!window.nostr
  const hasPrimaryLogin = hasExtension || isAndroid()
  const [signerBusy, setSignerBusy] = useState(false)
  const [emailStatus, setEmailStatus] = useState<'checking' | 'ready' | 'unavailable'>('checking')
  const [toriGoogle, setToriGoogle] = useState(false)
  useEffect(() => {
    if (!toriEmailEnabled) return
    const controller = new AbortController()
    const timeout = setTimeout(() => {
      setEmailStatus('unavailable')
      controller.abort()
    }, 5000)
    void toriAuthStatus(controller.signal).then((status) => {
      clearTimeout(timeout)
      if (!controller.signal.aborted) {
        setEmailStatus(status.enabled ? 'ready' : 'unavailable')
        setToriGoogle(status.enabled && !!status.google)
        setSiteKey(status.siteKey)
      }
    })
    return () => {
      clearTimeout(timeout)
      controller.abort()
    }
  }, [])
  const signerPending = useRef(false)
  const loginWithAndroidSigner = async () => {
    if (signerPending.current) return
    signerPending.current = true
    setSignerBusy(true)
    try {
      await nip55Login()
      close?.()
    } catch (error) {
      toast.error(t('Login failed') + ': ' + (error as Error).message)
    } finally {
      signerPending.current = false
      setSignerBusy(false)
    }
  }

  const otherMethods: {
    key: string
    label: string
    icon: React.JSX.Element
    onClick: () => void
    show: boolean
  }[] = [
    {
      key: 'bunker',
      label: t('Remote signer'),
      icon: <Server />,
      onClick: () => setPage('bunker'),
      show: true
    },
    {
      key: 'nsec',
      label: t('Private Key'),
      icon: <KeyRound />,
      onClick: () => setPage('nsec'),
      show: true
    },
    {
      key: 'npub',
      label: t('Public Key'),
      icon: <Eye />,
      onClick: () => setPage('npub'),
      show: isDevEnv()
    }
  ]

  const visibleOtherMethods = otherMethods.filter((m) => m.show)
  const otherCount = visibleOtherMethods.length

  return (
    <div onClick={(e) => e.stopPropagation()} className="space-y-5">
      {/* Login methods */}
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Welkom bij Tori</h2>
        <p className="text-muted-foreground mt-1 text-sm">Maak gratis een account of log in.</p>
        {toriEmailEnabled && emailStatus === 'ready' && (
          <button
            type="button"
            className="bg-primary text-primary-foreground hover:bg-primary-hover mt-4 flex min-h-11 w-full items-center justify-between rounded-xl px-4 py-3 text-sm font-semibold"
            onClick={() => {
              if (!accounts.length) markToriSignupStep('signup_start')
              setPage('tori-email')
            }}
          >
            Verder met e-mail <ChevronRight className="size-4" />
          </button>
        )}
        {toriEmailEnabled && emailStatus !== 'ready' && (
          <p className="text-muted-foreground mt-4 text-sm" role="status">
            {emailStatus === 'checking'
              ? 'E-mailinlog wordt geladen…'
              : 'Inloggen met e-mail is tijdelijk niet beschikbaar.'}
          </p>
        )}
        {toriGoogle && (
          <form
            method="post"
            action="/api/tori-auth/oauth/start"
            onSubmit={() => {
              if (!accounts.length) markToriSignupStep('signup_start')
            }}
          >
            <button
              type="submit"
              className="mt-3 flex min-h-11 w-full items-center gap-3 rounded-xl border px-4 py-3"
            >
              <span
                className="flex size-7 items-center justify-center rounded-full bg-white"
                aria-hidden="true"
              >
                <GoogleLogo />
              </span>
              <span className="flex-1 text-start text-sm font-semibold">Verder met Google</span>
              <ChevronRight className="size-4" />
            </button>
          </form>
        )}
        {SHOW_GOOGLE_LOGIN && !toriEmailEnabled && (
          <button
            type="button"
            className="bg-primary text-primary-foreground hover:bg-primary-hover mt-4 flex w-full items-center gap-3 rounded-xl px-4 py-3"
            onClick={() => setPage('google')}
          >
            <span
              className="flex size-7 items-center justify-center rounded-full bg-white"
              aria-hidden="true"
            >
              <GoogleLogo />
            </span>
            <span className="flex-1 text-start text-sm font-semibold">Verder met Google</span>
            <ChevronRight className="size-4" />
          </button>
        )}
        <details className="border-border mt-4 rounded-xl border p-3">
          <summary className="cursor-pointer text-sm font-semibold">Andere inlogopties</summary>

          {isAndroid() && (
            <button
              type="button"
              disabled={signerBusy}
              onClick={loginWithAndroidSigner}
              className="bg-primary text-primary-foreground hover:bg-primary-hover mt-3 flex w-full items-center gap-3 rounded-xl px-4 py-3 transition-colors disabled:opacity-50"
            >
              {signerBusy ? (
                <Loader2 className="size-5 shrink-0 animate-spin" />
              ) : (
                <Smartphone className="size-5 shrink-0" />
              )}
              <span className="flex-1 text-start text-sm font-semibold">
                {t('Login with Android signer')}
              </span>
              <ChevronRight className="size-4 shrink-0 opacity-70 rtl:-scale-x-100" />
            </button>
          )}

          {hasExtension && (
            <button
              type="button"
              onClick={() => nip07Login().then(() => close?.())}
              className="bg-primary text-primary-foreground hover:bg-primary-hover mt-3 flex w-full items-center gap-3 rounded-xl px-4 py-3 transition-colors"
            >
              <Puzzle className="size-5 shrink-0" />
              <span className="flex-1 text-start text-sm font-semibold">
                {t('Login with Browser Extension')}
              </span>
              <ChevronRight className="size-4 shrink-0 opacity-70 rtl:-scale-x-100" />
            </button>
          )}

          {hasPrimaryLogin && otherCount > 0 && (
            <div className="my-3 flex items-center gap-3">
              <div className="bg-border h-px flex-1" />
              <span className="text-muted-foreground/70 text-xs tracking-wide uppercase">
                {t('or')}
              </span>
              <div className="bg-border h-px flex-1" />
            </div>
          )}

          <div className={cn('flex justify-around gap-2', !hasPrimaryLogin && 'mt-3')}>
            {visibleOtherMethods.map((m) => (
              <LoginMethodTile key={m.key} label={m.label} icon={m.icon} onClick={m.onClick} />
            ))}
          </div>
          {!toriEmailEnabled && (
            <div className="text-muted-foreground mt-3 flex items-center justify-center gap-1.5 text-sm">
              <span>{t("Don't have an account yet?")}</span>
              <button
                type="button"
                onClick={() => setPage('signup')}
                className="text-primary inline-flex items-center gap-1 font-semibold hover:underline"
              >
                {t('Create New Account')}
                <ChevronRight className="size-3.5 rtl:-scale-x-100" />
              </button>
            </div>
          )}
        </details>
      </div>

      {accounts.length > 0 && (
        <>
          <Separator />
          <div>
            <SectionTitle>
              {t('Logged in Accounts')}
              <span className="text-muted-foreground/70 ms-1.5 text-xs font-normal">
                {accounts.length}
              </span>
            </SectionTitle>
            <AccountList
              className="mt-3"
              afterSwitch={() => close?.()}
              onEmailReauth={() => {
                if (emailStatus === 'ready') onEmailReauth()
                else
                  toast.error(
                    'E-mailinlog wordt geladen of is tijdelijk niet beschikbaar. Probeer opnieuw.'
                  )
              }}
            />
          </div>
        </>
      )}
    </div>
  )
}

function SectionTitle({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'text-muted-foreground/80 text-xs font-semibold tracking-wide uppercase',
        className
      )}
    >
      {children}
    </div>
  )
}

function LoginMethodTile({
  label,
  icon,
  onClick
}: {
  label: string
  icon: React.JSX.Element
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group border-border bg-card hover:border-primary/60 hover:bg-accent/40 [&_svg]:text-muted-foreground group-hover:[&_svg]:text-foreground flex w-full flex-col items-center justify-center gap-2 rounded-xl border px-2 py-4 transition-colors [&_svg]:size-5 [&_svg]:transition-colors"
    >
      {icon}
      <span className="text-xs leading-tight font-medium">{label}</span>
    </button>
  )
}
