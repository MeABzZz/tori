import { useFeed } from '@/providers/FeedProvider'
import { searchToriProfiles } from '@/services/tori-directory.service'
import { TProfile } from '@/types'
import { useEffect, useState } from 'react'
import { useFetchRelayInfos } from './useFetchRelayInfos'

export function useSearchProfiles(search: string, limit: number) {
  const { relayUrls } = useFeed()
  const { searchableRelayUrls } = useFetchRelayInfos(relayUrls)
  const [isFetching, setIsFetching] = useState(true)
  const [error, setError] = useState<Error | null>(null)
  const [profiles, setProfiles] = useState<TProfile[]>([])

  useEffect(() => {
    let active = true
    const fetchProfiles = async () => {
      if (!search) {
        setProfiles([])
        setIsFetching(false)
        return
      }

      setIsFetching(true)
      setError(null)
      setProfiles([])
      try {
        const existingPubkeys = new Set<string>()
        const profiles: TProfile[] = []
        const fetchedProfiles = await searchToriProfiles(search, limit)
        if (!active) return
        if (fetchedProfiles.length) {
          fetchedProfiles.forEach((profile) => {
            if (existingPubkeys.has(profile.pubkey)) {
              return
            }
            existingPubkeys.add(profile.pubkey)
            profiles.push(profile)
          })
          setProfiles([...profiles])
        }
      } catch (err) {
        if (active) setError(err as Error)
      } finally {
        if (active) setIsFetching(false)
      }
    }

    void fetchProfiles()
    return () => {
      active = false
    }
  }, [searchableRelayUrls, search, limit])

  return { isFetching, error, profiles }
}
