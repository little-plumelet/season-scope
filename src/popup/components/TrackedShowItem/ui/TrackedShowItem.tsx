import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  localCalendarDate,
  type RadarId,
  type RadarRecord,
} from '../../../../domain'
import { sendRadarCommand } from '../../../../background/commands'
import { cx } from '../../../utils/cx'
import cardStyles from '../../RadarShowCard/RadarShowCard.module.css'
import { RadarShowSummary } from '../../RadarShowCard/RadarShowSummary'
import styles from './TrackedShowItem.module.css'

export type TrackedShowItemProps = {
  radarId: RadarId
  radar: RadarRecord
  onRemoved: (id: RadarId) => void
  today?: string
  hasUpdate?: boolean
}
export function TrackedShowItem({
  radarId,
  radar,
  onRemoved,
  today: todayProp,
  hasUpdate = false,
}: TrackedShowItemProps) {
  const today = todayProp ?? localCalendarDate()
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function remove() {
    setRemoving(true)
    try {
      const result = await sendRadarCommand({
        type: 'REMOVE_RADAR',
        radarId,
        expectedRevision: radar.revision,
      })
      if (result.ok) {
        onRemoved(radarId)
        return
      }
      setRemoving(false)
      setError(result.message)
    } catch (reason) {
      setRemoving(false)
      setError(
        reason instanceof Error
          ? reason.message
          : 'Failed to stop tracking this show.',
      )
    }
  }
  return (
    <li className={cx(cardStyles.card, styles.item)}>
      <Link
        className={cx(cardStyles.link, styles.cardLink)}
        to={`/show/${radar.show.providerId}?from=tracked`}
        aria-label={`Open ${radar.show.title} details`}
      >
        <RadarShowSummary radar={radar} today={today}>
          {error ? (
            <p className={cardStyles.error} role="alert">
              {error}
            </p>
          ) : null}
        </RadarShowSummary>
      </Link>
      {hasUpdate ? (
        <Link
          className={`button-link ${styles.updateMarker}`}
          to={`/tracked?view=updates#update-${radar.show.providerId}`}
        >
          New update
        </Link>
      ) : null}
      <button
        className={styles.removeBtn}
        type="button"
        onClick={() => void remove()}
        disabled={removing}
      >
        {removing ? 'Removing…' : 'Remove'}
      </button>
    </li>
  )
}
