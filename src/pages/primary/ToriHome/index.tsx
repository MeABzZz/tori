import Logo from '@/assets/Logo'
import FollowingFeed from '@/components/FollowingFeed'
import { Button } from '@/components/ui/button'
import PrimaryPageLayout from '@/layouts/PrimaryPageLayout'
import { usePrimaryPage } from '@/PageManager'
import { useNostr } from '@/providers/NostrProvider'
import { TPageRef } from '@/types'
import { Compass } from 'lucide-react'
import { forwardRef } from 'react'

const ToriHome = forwardRef<TPageRef>((_, ref) => {
  const { pubkey, checkLogin } = useNostr()
  const { navigate } = usePrimaryPage()
  const heading = (
    <div className="flex items-center gap-3">
      <Logo className="w-12" />
      <span className="border-border border-s ps-3 font-semibold">Mijn mensen</span>
    </div>
  )
  return (
    <PrimaryPageLayout pageName="home" title={heading} titlebar={heading} ref={ref} displayScrollToTopButton>
      {pubkey ? (
        <FollowingFeed />
      ) : (
        <section className="tori-welcome mx-3 mt-4 rounded-2xl border p-6 sm:mx-5 sm:p-9">
          <p className="mb-4 text-xs font-bold tracking-widest">TORI / SURINAME</p>
          <h1 className="mb-3 max-w-md text-4xl font-semibold tracking-tight sm:text-5xl">
            Zie wat jouw mensen delen.
          </h1>
          <p className="mb-6 max-w-sm text-sm leading-relaxed opacity-85">
            Volg de mensen die jij kiest. Hun nieuwste berichten staan vooraan.
            Geen advertenties of voorgestelde berichten in je tijdlijn.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => checkLogin()}>Aan de slag</Button>
            <Button variant="outline" onClick={() => navigate('search')}>
              <Compass className="size-4" /> Ontdekken
            </Button>
          </div>
        </section>
      )}
    </PrimaryPageLayout>
  )
})
ToriHome.displayName = 'ToriHome'
export default ToriHome
