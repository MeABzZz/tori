import { SPECIAL_FEED_ID } from '@/constants'
import { getDefaultRelayUrls, getSearchRelayUrls } from '@/lib/relay'
import { TSearchParams } from '@/types'
import ToriSearchFeed from './ToriSearchFeed'
import ToriDirectoryProfile from './ToriDirectoryProfile'
import { ProfileListBySearch } from '../ProfileListBySearch'
import Relay from '../Relay'
import TrendingNotes from '../TrendingNotes'

export default function SearchResult({ searchParams }: { searchParams: TSearchParams | null }) {
  if (!searchParams) {
    return <TrendingNotes />
  }
  if (searchParams.type === 'profile') {
    return <ToriDirectoryProfile id={searchParams.search} />
  }
  if (searchParams.type === 'profiles') {
    return <ProfileListBySearch search={searchParams.search} />
  }
  if (searchParams.type === 'notes') {
    return (
      <ToriSearchFeed
        feedId={SPECIAL_FEED_ID.SEARCH}
        subRequests={[{ urls: getSearchRelayUrls(), filter: { search: searchParams.search } }]}
      />
    )
  }
  if (searchParams.type === 'hashtag') {
    return (
      <ToriSearchFeed
        feedId={SPECIAL_FEED_ID.HASHTAG}
        subRequests={[{ urls: getDefaultRelayUrls(), filter: { '#t': [searchParams.search] } }]}
      />
    )
  }
  if (searchParams.type === 'nak') {
    return <ToriSearchFeed feedId={SPECIAL_FEED_ID.NAK} subRequests={[searchParams.request]} />
  }
  return <Relay url={searchParams.search} />
}
