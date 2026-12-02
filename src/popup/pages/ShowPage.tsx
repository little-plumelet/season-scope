import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { localCalendarDate, type DiscoverySnapshot } from '../../domain'
import { tvmazeClient } from '../../providers/tvmaze'
import { readRadarState } from '../../storage/radarStateRepository'
import { BackLink } from '../components/BackLink/BackLink'
import { ShowItemElaborate } from '../components/ShowItem'
import showsListStyles from '../components/ShowsList/ui/ShowsList.module.css'
import styles from './ShowPage.module.css'

export function ShowPage() {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const source = searchParams.get('from')
  return (
    <ShowPageContent
      key={JSON.stringify([id, source])}
      id={id}
      source={source}
    />
  )
}

function ShowPageContent({
  id,
  source,
}: {
  id: string | undefined
  source: string | null
}) {
  const fromTracked = source === 'tracked'
  const fromUpdates = source === 'updates'
  let backTo = '/'
  let backLabel = 'Back to search'
  if (fromTracked) {
    backTo = '/tracked'
    backLabel = 'Back to Tracked'
  }
  if (fromUpdates) {
    backTo = '/tracked?view=updates'
    backLabel = 'Back to Updates'
  }
  const [discovery, setDiscovery] = useState<DiscoverySnapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!id) return
    let cancelled = false
    const checkedAt = new Date().toISOString()
    const load = async () => {
      if (fromTracked || fromUpdates) {
        const stored = (await readRadarState()).radars[`tvmaze:${id}`]
        if (stored) {
          return {
            show: stored.show,
            seasons: stored.targetSeason ? [stored.targetSeason] : [],
            ...(stored.targetSeason ? { nextSeason: stored.targetSeason } : {}),
            state: stored.state,
            checkedAt: stored.checkedAt ?? checkedAt,
          } satisfies DiscoverySnapshot
        }
      }
      return tvmazeClient.getDiscoverySnapshot(
        id,
        localCalendarDate(),
        checkedAt,
      )
    }
    void load().then(
      (value) => {
        if (!cancelled) setDiscovery(value)
      },
      (reason: unknown) => {
        if (!cancelled)
          setError(
            reason instanceof Error
              ? reason.message
              : 'Could not load this show.',
          )
      },
    )
    return () => {
      cancelled = true
    }
  }, [fromTracked, fromUpdates, id])
  const backLink = <BackLink to={backTo} label={backLabel} />
  if (!id)
    return (
      <div className={styles.page}>
        <p className={`${styles.status} ${styles.statusError}`} role="alert">
          Invalid show.
        </p>
        {backLink}
      </div>
    )
  if (error)
    return (
      <div className={styles.page}>
        <p className={`${styles.status} ${styles.statusError}`} role="alert">
          {error}
        </p>
        {backLink}
      </div>
    )
  if (!discovery)
    return (
      <div className={styles.page}>
        <p className={`${styles.status} ${styles.statusInfo}`}>Loading…</p>
      </div>
    )
  return (
    <div className={`${styles.page} detail-panel page-with-back`}>
      {backLink}
      <ul className={`${showsListStyles.results} ${styles.detailResults}`}>
        <ShowItemElaborate discovery={discovery} detailLayout />
      </ul>
    </div>
  )
}
