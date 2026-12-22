import NormalFeed from '@/components/NormalFeed'
import { toriDirectory } from '@/services/tori-directory.service'
import type { TFeedSubRequest } from '@/types'
import { useEffect, useMemo, useState } from 'react'

export default function ToriSearchFeed({
  feedId,
  subRequests
}: {
  feedId: string
  subRequests: TFeedSubRequest[]
}) {
  const [authors, setAuthors] = useState<string[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    void toriDirectory()
      .then((keys) => {
        if (active) setAuthors(keys)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [])
  const restricted = useMemo(
    () =>
      (authors &&
        subRequests.flatMap((req) => {
          const scope = req.filter.authors?.length
            ? authors.filter((author) =>
                req.filter.authors?.some((prefix) => author.startsWith(prefix))
              )
            : authors
          const parts: TFeedSubRequest[] = []
          for (let i = 0; i < scope.length; i += 75)
            parts.push({
              ...req,
              filter: { ...req.filter, authors: scope.slice(i, i + 75) }
            })
          return parts
        })) ??
      [],
    [authors, subRequests]
  )
  if (!restricted.length)
    return (
      <p className="px-5 py-4 text-sm" role="status">
        {failed
          ? 'Zoeken is tijdelijk niet beschikbaar.'
          : authors
            ? 'Geen berichten gevonden.'
            : 'Zoeken…'}
      </p>
    )
  return <NormalFeed feedId={feedId} subRequests={restricted} showRelayCloseReason />
}
