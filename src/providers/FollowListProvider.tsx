import dialogService from '@/services/dialog.service'
import { createFollowListDraftEvent } from '@/lib/draft-event'
import { getPubkeysFromPTags } from '@/lib/tag'
import client from '@/services/client.service'
import { createContext, useContext, useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useNostr } from './NostrProvider'
import { formatError } from '@/lib/error'
import { toast } from 'sonner'
import type { Event } from 'nostr-tools'
import { changeToriFollow, loadToriFollowList } from '@/services/tori-follow.service'

type TFollowListContext = {
  followingSet: Set<string>
  follow: (pubkey: string) => Promise<void>
  unfollow: (pubkey: string) => Promise<void>
}

const FollowListContext = createContext<TFollowListContext | undefined>(undefined)

export const useFollowList = () => {
  const context = useContext(FollowListContext)
  if (!context) {
    throw new Error('useFollowList must be used within a FollowListProvider')
  }
  return context
}

export function FollowListProvider({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation()
  const {
    pubkey: accountPubkey,
    account,
    followListEvent,
    publish,
    updateFollowListEvent
  } = useNostr()
  const currentAccountPubkey = useRef(accountPubkey)
  currentAccountPubkey.current = accountPubkey
  const followingSet = useMemo(
    () => new Set(followListEvent ? getPubkeysFromPTags(followListEvent.tags) : []),
    [followListEvent]
  )

  const isToriAccount = account?.signerType === 'tori-email'
  const flight = useRef<Promise<void>>(Promise.resolve())
  const signerKey = useRef(false)
  signerKey.current = isToriAccount === true

  useEffect(() => {
    if (!accountPubkey || !isToriAccount) return
    let active = true
    void loadToriFollowList(accountPubkey)
      .then(async (event) => {
        if (active && event && currentAccountPubkey.current === accountPubkey) {
          await updateFollowListEvent(event)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [accountPubkey, isToriAccount])

  function setToriFollow(actor: string, target: string, shouldFollow: boolean) {
    const previous = followListEvent
    const operation = flight.current
      .catch(() => {})
      .then(async () => {
        if (!signerKey.current || currentAccountPubkey.current !== actor) return
        let base: Event | undefined = previous?.pubkey === actor ? previous : undefined
        if (!base)
          base = (await client.fetchFollowListEvent(actor).catch(() => undefined)) ?? undefined
        if (!signerKey.current || currentAccountPubkey.current !== actor) return
        const event = await changeToriFollow(actor, target, shouldFollow, base)
        if (!event || currentAccountPubkey.current !== actor) return
        await updateFollowListEvent(event)
        // Relay sync can recover separately; in-app state was already saved atomically.
        void client
          .determineTargetRelays(event, {})
          .then((relays) => client.publishEvent(relays, event))
          .catch(() => {})
      })
      .catch(() => {
        if (currentAccountPubkey.current === actor) {
          toast.error('Je volglijst kon niet worden bijgewerkt. Probeer het opnieuw.')
        }
      })
    flight.current = operation
    return operation
  }

  const follow = async (pubkey: string) => {
    if (!accountPubkey) return
    if (isToriAccount) return setToriFollow(accountPubkey, pubkey, true)

    const followListEvent = await client.fetchFollowListEvent(accountPubkey)
    if (!followListEvent) {
      const result = await dialogService.confirm(t('FollowListNotFoundConfirmation'))

      if (!result) {
        return
      }
    }
    if (currentAccountPubkey.current !== accountPubkey) return
    const newFollowListDraftEvent = createFollowListDraftEvent(
      (followListEvent?.tags ?? []).concat([['p', pubkey]]),
      followListEvent?.content
    )
    try {
      const newFollowListEvent = await publish(newFollowListDraftEvent)
      if (newFollowListEvent.pubkey !== accountPubkey) return
      await updateFollowListEvent(newFollowListEvent)
    } catch (error) {
      const errors = formatError(error)
      errors.forEach((err) => {
        toast.error(`Failed to follow: ${err}`, { duration: 10_000 })
      })
    }
  }

  const unfollow = async (pubkey: string) => {
    if (!accountPubkey) return
    if (isToriAccount) return setToriFollow(accountPubkey, pubkey, false)

    const followListEvent = await client.fetchFollowListEvent(accountPubkey)
    if (!followListEvent) return

    const newFollowListDraftEvent = createFollowListDraftEvent(
      followListEvent.tags.filter(([tagName, tagValue]) => tagName !== 'p' || tagValue !== pubkey),
      followListEvent.content
    )
    try {
      const newFollowListEvent = await publish(newFollowListDraftEvent)
      if (newFollowListEvent.pubkey !== accountPubkey) return
      await updateFollowListEvent(newFollowListEvent)
    } catch (error) {
      const errors = formatError(error)
      errors.forEach((err) => {
        toast.error(`Failed to unfollow: ${err}`, { duration: 10_000 })
      })
    }
  }

  return (
    <FollowListContext.Provider
      value={{
        followingSet,
        follow,
        unfollow
      }}
    >
      {children}
    </FollowListContext.Provider>
  )
}
