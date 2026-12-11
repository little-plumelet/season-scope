import { useEffect, useState } from 'react'
import {
  hasReachedRadarLimit,
  MAX_TRACKED_RADARS,
} from '../../../../application/radarPolicy'
import {
  localCalendarDate,
  seasonTiming,
  type DiscoverySnapshot,
} from '../../../../domain'
import { sendRadarCommand } from '../../../../background/commands'
import { readRadarState } from '../../../../storage/radarStateRepository'
import { ShowCardPoster } from '../../ShowCardPoster'
import { cx } from '../../../utils/cx'
import { formatLocalTimestamp } from '../../../utils/formatLocalTimestamp'
import {
  radarTrackingLabel,
  seasonTimingLabel,
} from '../../../utils/radarStateLabel'
import styles from './ShowItem.module.css'

export type ShowItemElaborateProps = {
  discovery: DiscoverySnapshot
  detailLayout?: boolean
  premiereTrackingCompleted?: boolean
  today?: string
}
export function ShowItemElaborate({
  discovery,
  detailLayout,
  premiereTrackingCompleted = false,
  today: todayProp,
}: ShowItemElaborateProps) {
  const today = todayProp ?? localCalendarDate()
  const [status, setStatus] = useState<
    'idle' | 'loading' | 'success' | 'error'
  >('idle')
  const [message, setMessage] = useState('')
  const [storageState, setStorageState] = useState<
    'loading' | 'ready' | 'error'
  >('loading')
  const [alreadyTracked, setAlreadyTracked] = useState(false)
  const [trackedCount, setTrackedCount] = useState(0)
  const cannotTrack =
    discovery.state === 'ARCHIVED' &&
    !discovery.nextSeason &&
    !premiereTrackingCompleted
  useEffect(() => {
    let cancelled = false
    void readRadarState().then(
      (state) => {
        if (cancelled) return
        setAlreadyTracked(
          Boolean(state.radars[`tvmaze:${discovery.show.providerId}`]),
        )
        setTrackedCount(Object.keys(state.radars).length)
        setStorageState('ready')
      },
      () => {
        if (!cancelled) {
          setStorageState('error')
          setMessage('Could not read your tracked shows. Try again later.')
        }
      },
    )
    return () => {
      cancelled = true
    }
  }, [discovery.show.providerId])
  async function track() {
    setMessage('')
    setStatus('loading')
    try {
      const result = await sendRadarCommand({ type: 'ADD_RADAR', discovery })
      if (result.ok) {
        setStatus('success')
        setAlreadyTracked(true)
        setMessage('')
        return
      }
      setStatus('error')
      setMessage(result.message)
      if (result.code === 'LIMIT_REACHED') setTrackedCount(MAX_TRACKED_RADARS)
    } catch (error) {
      setStatus('error')
      setMessage(
        error instanceof Error ? error.message : 'Could not start tracking.',
      )
    }
  }
  let buttonLabel = discovery.nextSeason
    ? `Track Season ${discovery.nextSeason.number}`
    : 'Watch for next season'
  if (status === 'loading') buttonLabel = 'Saving…'
  if (alreadyTracked) buttonLabel = 'Already tracked'
  if (status === 'success') buttonLabel = 'Tracking started'
  const limitReached = hasReachedRadarLimit(trackedCount) && !alreadyTracked
  const disabled =
    storageState !== 'ready' ||
    status === 'loading' ||
    alreadyTracked ||
    limitReached
  const lastStartedSeason = discovery.lastStartedSeason
  const currentTiming = lastStartedSeason
    ? seasonTiming(lastStartedSeason, today)
    : undefined
  const currentLabel = lastStartedSeason
    ? seasonTimingLabel(lastStartedSeason, today)
    : undefined
  let nextSeasonLabel = 'Next season not listed yet'
  if (premiereTrackingCompleted) {
    nextSeasonLabel = 'Premiere date tracking ended'
  } else if (discovery.nextSeason) {
    nextSeasonLabel = `Next: ${radarTrackingLabel(
      discovery.state,
      discovery.nextSeason,
    )}`
  } else if (cannotTrack) {
    nextSeasonLabel = 'Ended — no future season listed'
  }
  const Title = detailLayout ? 'h1' : 'p'
  return (
    <li
      className={cx(
        styles.result,
        styles.resultElaborate,
        detailLayout && styles.resultWithNext,
        detailLayout && 'detail-card',
      )}
    >
      <div className={styles.elaborateMain}>
        <ShowCardPoster
          posterUrl={discovery.show.posterUrl}
          title={discovery.show.title}
          variant={detailLayout ? 'fill' : 'default'}
        />
        <div className={styles.layout}>
          <Title className={styles.resultTitle}>{discovery.show.title}</Title>
          {currentLabel ? (
            <p className={styles.currentSeason}>
              {currentTiming === 'STARTED' ||
              currentTiming === 'ENDED' ||
              currentTiming === 'UNKNOWN'
                ? `Latest: ${currentLabel}`
                : currentLabel}
            </p>
          ) : null}
          <p
            className={cx(
              styles.nextAirDate,
              premiereTrackingCompleted && styles.nextAirDateMuted,
              discovery.state === 'DATE_FOUND' &&
                Boolean(discovery.nextSeason?.premiereDate) &&
                'premiere-date',
            )}
          >
            {nextSeasonLabel}
          </p>
          <p className={styles.resultMeta}>
            Source: TVmaze · checked {formatLocalTimestamp(discovery.checkedAt)}
          </p>
        </div>
      </div>
      {!cannotTrack ? (
        <div className={styles.trackFooter}>
          <button
            type="button"
            className={styles.trackFooterBtn}
            disabled={disabled}
            onClick={() => void track()}
          >
            {buttonLabel}
          </button>
          {limitReached ? (
            <p className={styles.trackStatus} role="status">
              You can track up to 5 shows. Remove one from Tracked to add
              another.
            </p>
          ) : null}
          {message ? (
            <p
              className={cx(
                styles.trackStatus,
                status === 'error' && styles.trackStatusError,
              )}
              role={status === 'error' ? 'alert' : 'status'}
            >
              {message}
            </p>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}
