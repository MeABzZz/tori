import { useEffect, useState } from 'react'
import { useNostr } from '@/providers/NostrProvider'
import UserItem from '@/components/UserItem'
import { loadToriFollowAlerts, type ToriFollowAlert } from '@/services/tori-follow.service'

export default function ToriFollowAlerts() {
  const { account, pubkey } = useNostr()
  const enabled = account?.signerType === 'tori-email'
  const [snapshot, setSnapshot] = useState<{ owner: string; alerts: ToriFollowAlert[] } | null>(
    null
  )
  useEffect(() => {
    if (!enabled || !pubkey) return
    let active = true
    let pending = false
    async function load() {
      if (!pubkey || pending || document.visibilityState !== 'visible') return
      pending = true
      try {
        const alerts = await loadToriFollowAlerts(pubkey)
        if (active) setSnapshot({ owner: pubkey, alerts })
      } catch {
        // Keep the prior inbox if a poll is temporarily unavailable.
      } finally {
        pending = false
      }
    }
    void load()
    const tick = window.setInterval(load, 30_000)
    document.addEventListener('visibilitychange', load)
    return () => {
      active = false
      window.clearInterval(tick)
      document.removeEventListener('visibilitychange', load)
    }
  }, [enabled, pubkey])

  if (!enabled || !snapshot || snapshot.owner !== pubkey || !snapshot.alerts.length) return null
  return (
    <section
      aria-labelledby="tori-follow-alert-heading"
      className="mx-4 mt-4 rounded-2xl border p-3"
    >
      <h2 id="tori-follow-alert-heading" className="px-2 py-1 text-sm font-semibold">
        Nieuwe volgers
      </h2>
      <ul>
        {snapshot.alerts.map((alert) => (
          <li key={alert.actor}>
            <UserItem userId={alert.actor} />
          </li>
        ))}
      </ul>
    </section>
  )
}
