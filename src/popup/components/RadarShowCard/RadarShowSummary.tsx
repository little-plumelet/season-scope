import type { ReactNode } from 'react'
import { seasonTiming, type RadarRecord } from '../../../domain'
import { cx } from '../../utils/cx'
import {
  radarTrackingLabel,
  seasonTimingLabel,
} from '../../utils/radarStateLabel'
import { ShowCardPoster } from '../ShowCardPoster'
import styles from './RadarShowCard.module.css'

export function RadarShowSummary({
  radar,
  today,
  highlightPremiere = true,
  children,
}: {
  radar: RadarRecord
  today: string
  highlightPremiere?: boolean
  children?: ReactNode
}) {
  const { show, targetSeason } = radar
  const timing = targetSeason ? seasonTiming(targetSeason, today) : undefined
  const timingLabel = targetSeason
    ? seasonTimingLabel(targetSeason, today)
    : undefined
  const showTrackingLabel =
    !targetSeason ||
    ((radar.state === 'WAITING_FOR_SEASON' ||
      radar.state === 'SEASON_LISTED_DATE_TBA') &&
      timing !== 'DATE_TBA')

  return (
    <div className={styles.summary}>
      <ShowCardPoster
        posterUrl={show.posterUrl}
        title={show.title}
        variant="compact"
      />
      <div className={styles.info}>
        <h2 className={styles.name}>{show.title}</h2>
        {radar.needsReview ? (
          <p className={styles.detail}>
            Needs review — season numbering changed
          </p>
        ) : null}
        {radar.lastError ? (
          <p className={styles.error}>
            Last check failed: {radar.lastError.message}
          </p>
        ) : null}
        {radar.providerDataWarning ? (
          <p className={styles.detail}>
            Provider season data may be incomplete
          </p>
        ) : null}
        {timingLabel ? (
          <p
            className={cx(
              styles.detail,
              timing === 'UPCOMING' &&
                (highlightPremiere ? 'premiere-date' : styles.currentDate),
            )}
          >
            {timingLabel}
          </p>
        ) : null}
        {showTrackingLabel ? (
          <p className={styles.detail}>
            {radarTrackingLabel(radar.state, targetSeason)}
          </p>
        ) : null}
        {children}
      </div>
    </div>
  )
}
