import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import {
  localCalendarDate,
  type DiscoverySnapshot,
  type RadarRecord,
  type RadarSeason,
} from '../../domain'
import { tvmazeClient } from '../../providers/tvmaze'
import { BackLink } from '../components/BackLink/BackLink'
import { ShowItemElaborate } from '../components/ShowItem'
import showsListStyles from '../components/ShowsList/ui/ShowsList.module.css'
import { useRadarState } from '../hooks/useRadarState'
import styles from './ShowPage.module.css'

function discoveryFromRadar(radar: RadarRecord): DiscoverySnapshot {
  if (radar.schemaVersion === 3) {
    const completed = radar.state === 'ARCHIVED'
    return {
      show: radar.show,
      seasons: radar.targetSeason ? [radar.targetSeason] : [],
      lastStartedSeason:
        completed && radar.targetSeason ? radar.targetSeason : undefined,
      nextSeason: completed ? undefined : radar.targetSeason,
      state: radar.state,
      checkedAt: radar.checkedAt ?? new Date().toISOString(),
    }
  }
  const seasons = [radar.lastStartedSeason, radar.targetSeason].filter(
    (season, index, values): season is RadarSeason =>
      season !== undefined &&
      values.findIndex((item) => item?.number === season.number) === index,
  )
  return {
    show: radar.show,
    seasons,
    lastStartedSeason: radar.lastStartedSeason,
    nextSeason: radar.targetSeason,
    state: radar.state === 'PAUSED' ? 'ARCHIVED' : radar.state,
    checkedAt: radar.checkedAt ?? new Date().toISOString(),
  }
}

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
  const fromSavedRadar = fromTracked || fromUpdates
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
  const { store, error: storageError } = useRadarState()
  const storedRadar = id ? store?.radars[`tvmaze:${id}`] : undefined
  const canLoadProvider =
    !fromSavedRadar || (store !== null && storedRadar === undefined)
  const [discovery, setDiscovery] = useState<DiscoverySnapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!id || !canLoadProvider) return
    let cancelled = false
    const checkedOn = new Date()
    const checkedAt = checkedOn.toISOString()
    void tvmazeClient
      .getDiscoverySnapshot(id, localCalendarDate(checkedOn), checkedAt)
      .then(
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
  }, [canLoadProvider, id])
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
  if (error || (fromSavedRadar && storageError))
    return (
      <div className={styles.page}>
        <p className={`${styles.status} ${styles.statusError}`} role="alert">
          {error ?? storageError}
        </p>
        {backLink}
      </div>
    )
  const shownDiscovery = storedRadar
    ? discoveryFromRadar(storedRadar)
    : discovery
  if (!shownDiscovery)
    return (
      <div className={styles.page}>
        <p className={`${styles.status} ${styles.statusInfo}`}>Loading…</p>
      </div>
    )
  return (
    <div className={`${styles.page} detail-panel page-with-back`}>
      {backLink}
      <ul className={`${showsListStyles.results} ${styles.detailResults}`}>
        <ShowItemElaborate
          key={`${storedRadar?.schemaVersion ?? 'provider'}:${storedRadar?.revision ?? 0}`}
          discovery={shownDiscovery}
          radar={storedRadar}
          detailLayout
        />
      </ul>
    </div>
  )
}
