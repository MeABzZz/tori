import FollowingFeed from '@/components/FollowingFeed'
import ToriCreatorHub from '@/components/ToriCreatorHub'
import ToriEventHero from '@/components/ToriEventHero'
import { Button } from '@/components/ui/button'
import PrimaryPageLayout from '@/layouts/PrimaryPageLayout'
import { usePrimaryPage } from '@/PageManager'
import { useNostr } from '@/providers/NostrProvider'
import { TPageRef } from '@/types'
import { Compass } from 'lucide-react'
import { forwardRef, useEffect } from 'react'
import { markToriSignupStep } from '@/lib/tori-signup-funnel'
import CompleteToriProfile from './CompleteToriProfile'
import InviteFriends from './InviteFriends'
import InstallTori from './InstallTori'

const welcomeAction = 'h-12 w-full rounded-xl px-4 sm:h-10 sm:w-auto'

const ToriHome = forwardRef<TPageRef>((_, ref) => {
  const { pubkey, checkLogin } = useNostr()
  const { navigate } = usePrimaryPage()
  useEffect(() => {
    if (!pubkey && import.meta.env.VITE_TORI_EMAIL_AUTH === '1') markToriSignupStep('visit')
  }, [pubkey])
  return (
    <PrimaryPageLayout pageName="home" title="Mijn mensen" ref={ref} displayScrollToTopButton>
      {pubkey ? (
        <>
          <div className="mx-3 my-3 flex flex-wrap items-center gap-2 sm:mx-5">
            <InviteFriends />
            <InstallTori />
          </div>
          <CompleteToriProfile key={pubkey} />
          {import.meta.env.VITE_TORI_CREATOR_PILOT === '1' && <ToriCreatorHub key={pubkey} />}
          <ToriEventHero />
          <FollowingFeed />
        </>
      ) : (
        <section className="tori-welcome mx-3 mt-4 rounded-2xl border px-5 py-6 sm:mx-5 sm:p-9">
          <p className="mb-4 text-xs font-bold tracking-widest">TORI / SURINAME</p>
          <h1 className="mb-3 max-w-md text-4xl font-semibold tracking-tight sm:text-5xl">
            Zie wat jouw mensen delen.
          </h1>
          <p className="mb-6 max-w-sm text-sm leading-relaxed opacity-85">
            Volg de mensen die jij kiest. Hun nieuwste berichten staan vooraan. Geen advertenties of
            voorgestelde berichten in je tijdlijn.
          </p>
          <div className="grid gap-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
            <Button className={welcomeAction} onClick={() => checkLogin()}>
              Maak gratis een account
            </Button>
            <InviteFriends className={welcomeAction} />
            <Button className={welcomeAction} variant="outline" onClick={() => navigate('search')}>
              <Compass className="size-4" /> Ontdekken
            </Button>
            <InstallTori className={welcomeAction} />
          </div>
        </section>
      )}
      {!pubkey && <ToriEventHero />}
    </PrimaryPageLayout>
  )
})
ToriHome.displayName = 'ToriHome'
export default ToriHome
