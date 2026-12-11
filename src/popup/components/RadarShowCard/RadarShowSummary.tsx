import type { ReactNode } from 'react'
import type { RadarRecord } from '../../../domain'
import { cx } from '../../utils/cx'
import { radarStatusLines } from '../../utils/radarStateLabel'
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
  const { show } = radar
  const lines = radarStatusLines(radar, today)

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
        {lines.seasonLine ? (
          <p
            className={cx(
              styles.detail,
              lines.premiereIsUpcoming &&
                (highlightPremiere ? 'premiere-date' : styles.currentDate),
            )}
          >
            {lines.seasonLine}
          </p>
        ) : null}
        {lines.trackingLine ? (
          <p className={styles.detail}>{lines.trackingLine}</p>
        ) : null}
        {children}
      </div>
    </div>
  )
}
