import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { formatTrackedCount } from '../../application/radarPolicy'
import type { RadarId } from '../../domain'
import { sendRadarCommand } from '../../background/commands'
import {
  listLegacyMigrationReviews,
  type LegacyMigrationReview,
} from '../../storage/radarRepository'
import { EmptyRadarIcon } from '../components/icons/EmptyRadarIcon.tsx'
import { LoadingSpinner } from '../components/LoadingSpinner/LoadingSpinner'
import { TrackedShowItem } from '../components/TrackedShowItem'
import { useRadarState } from '../hooks/useRadarState'
import { SeasonUpdatesView } from './SeasonUpdatesView'
import { groupUnseenUpdates } from './seasonUpdatesModel'
import styles from './TrackedPage.module.css'

const MIN_RETRY_FEEDBACK_MS = 500
const RETRY_FAILURE_MESSAGE = 'Retry failed. Your saved data was kept.'

export function TrackedPage() {
  const [searchParams] = useSearchParams()
  const updatesMode = searchParams.get('view') === 'updates'
  const { store, error: storageError, reload } = useRadarState()
  const [migrationReviews, setMigrationReviews] = useState<
    LegacyMigrationReview[]
  >([])
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [acknowledging, setAcknowledging] = useState(false)
  const [storageRetry, setStorageRetry] = useState<
    'idle' | 'pending' | 'failed'
  >('idle')
  const retryingStorage = storageRetry === 'pending'
  const [resetting, setResetting] = useState(false)
  const [resetError, setResetError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void listLegacyMigrationReviews().then(
      (reviews) => {
        if (!cancelled) setMigrationReviews(reviews)
      },
      () => undefined,
    )
    return () => {
      cancelled = true
    }
  }, [])

  async function command(value: Parameters<typeof sendRadarCommand>[0]) {
    const result = await sendRadarCommand(value)
    if (!result.ok) throw new Error(result.message)
    await reload()
  }

  async function acknowledge(eventIds: string[]) {
    setAcknowledging(true)
    try {
      await command({ type: 'ACKNOWLEDGE_UPDATES', eventIds })
      setError(null)
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : 'Could not mark this update as seen.',
      )
    } finally {
      setAcknowledging(false)
    }
  }

  async function retryLocalData() {
    setStorageRetry('pending')
    const [loaded] = await Promise.all([
      reload(),
      new Promise<void>((resolve) =>
        setTimeout(resolve, MIN_RETRY_FEEDBACK_MS),
      ),
    ])
    setStorageRetry(loaded === false ? 'failed' : 'idle')
  }

  async function resetLocalData() {
    setStorageRetry('idle')
    setResetting(true)
    setResetError(null)
    try {
      await command({ type: 'RESET_RADAR_STATE' })
      setError(null)
    } catch (reason) {
      setResetError(
        reason instanceof Error
          ? reason.message
          : 'Could not reset local data.',
      )
    } finally {
      setResetting(false)
    }
  }

  if (storageError) {
    return (
      <section
        className={styles.localDataError}
        aria-labelledby="local-data-title"
      >
        <p className={`eyebrow ${styles.localDataEyebrow}`}>Local data error</p>
        <h1 id="local-data-title">Your saved Radar data needs attention</h1>
        <p role="alert">{storageError}</p>
        <button
          className={styles.retryButton}
          type="button"
          aria-busy={retryingStorage}
          disabled={retryingStorage || resetting}
          onClick={() => void retryLocalData()}
        >
          {retryingStorage ? <LoadingSpinner /> : null}
          {retryingStorage ? 'Retrying…' : 'Try again'}
        </button>
        <p
          className={styles.retryStatus}
          data-message={RETRY_FAILURE_MESSAGE}
          role="status"
        >
          {storageRetry === 'failed' ? (
            <span>{RETRY_FAILURE_MESSAGE}</span>
          ) : null}
        </p>
        <div className={styles.resetPanel}>
          <p id="reset-local-data-description">
            Resetting permanently deletes all tracked shows and their update
            history from this Chrome profile. You’ll need to add your shows
            again.
          </p>
          {resetError ? <p role="alert">{resetError}</p> : null}
          <button
            className={styles.resetButton}
            type="button"
            aria-describedby="reset-local-data-description"
            disabled={retryingStorage || resetting}
            onClick={() => void resetLocalData()}
          >
            {resetting ? 'Resetting…' : 'Reset local Radar data'}
          </button>
        </div>
      </section>
    )
  }
  if (!store) return <p role="status">Loading tracked shows…</p>

  const entries = Object.entries(store.radars) as Array<
    [RadarId, (typeof store.radars)[string]]
  >
  const groups = groupUnseenUpdates(store.radars, store.updates)
  if (updatesMode) {
    return (
      <SeasonUpdatesView
        groups={groups}
        acknowledging={acknowledging}
        error={error}
        onAcknowledge={(ids) => void acknowledge(ids)}
      />
    )
  }

  async function dismissMigration(legacyId: number) {
    try {
      await command({ type: 'DISMISS_LEGACY_MIGRATION', legacyId })
      setMigrationReviews((current) =>
        current.filter((review) => review.legacyId !== legacyId),
      )
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : 'Could not remove the legacy entry.',
      )
    }
  }
  async function refresh() {
    setRefreshing(true)
    try {
      await command({ type: 'REFRESH_RADARS' })
      setError(null)
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : 'Could not refresh your tracked shows.',
      )
    } finally {
      setRefreshing(false)
    }
  }

  let content = (
    <div className={styles.empty}>
      <EmptyRadarIcon className={styles.emptyIcon} />
      <p className={styles.emptyText}>Nothing to track</p>
    </div>
  )
  if (error)
    content = (
      <p className={styles.error} role="alert">
        {error}
      </p>
    )
  else if (entries.length > 0 || migrationReviews.length > 0) {
    content = (
      <div className={styles.listScroll}>
        {groups.length > 0 ? (
          <Link className={styles.updatesBanner} to="/tracked?view=updates">
            View updates{' '}
            <span className={styles.updatesCount}>{groups.length}</span>
          </Link>
        ) : null}
        {migrationReviews.length > 0 ? (
          <section className={styles.migrationReview}>
            <h3>Legacy shows need attention</h3>
            <p>
              Migration is pending or TVmaze did not provide one unambiguous
              match. You can search for the show and track the correct result,
              then remove the legacy entry.
            </p>
            <ul className={styles.reviewList}>
              {migrationReviews.map((review) => (
                <li key={review.legacyId} className={styles.reviewItem}>
                  <div>
                    <strong>{review.title}</strong>
                    <p>{review.reason}</p>
                  </div>
                  <div className={styles.reviewActions}>
                    <Link to="/">Search</Link>
                    <button
                      type="button"
                      onClick={() => void dismissMigration(review.legacyId)}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <ul className={styles.list}>
          {entries.map(([id, radar]) => (
            <TrackedShowItem
              key={id}
              radarId={id}
              radar={radar}
              hasUpdate={groups.some((group) => group.radarId === id)}
              onRemoved={() => void reload()}
            />
          ))}
        </ul>
      </div>
    )
  }
  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <p className="eyebrow">Your watchlist</p>
          <h1>Tracked {formatTrackedCount(entries.length)}</h1>
          <p>After each premiere, seasonScope looks for the next season.</p>
        </div>
        <button
          className={styles.refreshButton}
          type="button"
          aria-label={refreshing ? 'Refreshing…' : 'Refresh now'}
          aria-busy={refreshing}
          title={refreshing ? 'Refreshing…' : 'Refresh now'}
          disabled={refreshing}
          onClick={() => void refresh()}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path
              d="M20 12a8 8 0 1 1-2.34-5.66L20 9.5M20 4v5.5h-5.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.65"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </header>
      {content}
    </div>
  )
}
