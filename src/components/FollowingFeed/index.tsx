import { NewsFeedShelf, useFollowedNewsStories } from '@/components/ToriNews'
import NormalFeed from '@/components/NormalFeed'
import { Button } from '@/components/ui/button'
import { SPECIAL_FEED_ID } from '@/constants'
import { usePrimaryPage } from '@/PageManager'
import { useFollowList } from '@/providers/FollowListProvider'
import { useNostr } from '@/providers/NostrProvider'
import client from '@/services/client.service'
import { TFeedSubRequest } from '@/types'
import { Search, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

export default function FollowingFeed() {
  const { t } = useTranslation()
  const { pubkey, followListEvent } = useNostr()
  const { followingSet } = useFollowList()
  const { navigate } = usePrimaryPage()
  const [subRequests, setSubRequests] = useState<TFeedSubRequest[]>([])
  const [hasFollowings, setHasFollowings] = useState<boolean | null>(null)
  const [refreshCount, setRefreshCount] = useState(0)
  const newsStories = useFollowedNewsStories(refreshCount)
  const [readyFor, setReadyFor] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    async function init() {
      if (!pubkey) {
        setReadyFor(null)
        setSubRequests([])
        setHasFollowings(null)
        return
      }

      const followings =
        followListEvent?.pubkey === pubkey
          ? [...followingSet]
          : await client.fetchFollowings(pubkey).catch(() => [])
      const next = await client.generateSubRequestsForPubkeys([pubkey, ...followings], pubkey)
      if (!active) return
      setSubRequests(next)
      setHasFollowings(followings.length > 0)
      setReadyFor(pubkey)
    }
    void init().catch(() => {
      if (active) setReadyFor(null)
    })
    return () => {
      active = false
    }
  }, [pubkey, followListEvent, followingSet, refreshCount])

  if (pubkey && readyFor !== pubkey)
    return (
      <p className="text-muted-foreground px-5 py-4 text-sm" role="status">
        Je feed wordt geladen…{' '}
        <Button variant="ghost" onClick={() => setRefreshCount((count) => count + 1)}>
          Opnieuw laden
        </Button>
      </p>
    )

  // Show empty state when user has no followings
  if (hasFollowings === false && subRequests.length > 0 && !newsStories.length) {
    return (
      <>
        <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
          <UserPlus size={64} className="text-muted-foreground mb-4" strokeWidth={1.5} />
          <h2 className="mb-2 text-2xl font-semibold">Volg je eerste mensen</h2>
          <p className="text-muted-foreground mb-6 max-w-md">
            Zoek iemand die je kent. Als je iemand volgt, verschijnen de nieuwste berichten hier.
          </p>
          <div className="flex w-full max-w-md flex-col gap-3 sm:flex-row">
            <Button size="lg" onClick={() => navigate('search')} className="w-full">
              <Search className="size-5" />
              {t('Explore')}
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => navigate('search')}
              className="w-full"
            >
              <Search className="size-5" />
              {t('Search Users')}
            </Button>
          </div>
        </div>
        <NewsFeedShelf empty />
      </>
    )
  }

  return (
    <>
      <NormalFeed
        feedId={SPECIAL_FEED_ID.FOLLOWING}
        subRequests={subRequests}
        newsStories={newsStories}
        onRefresh={() => setRefreshCount((count) => count + 1)}
        isPubkeyFeed
      />
    </>
  )
}
