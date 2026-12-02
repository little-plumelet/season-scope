import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { localCalendarDate, type RadarUpdateItem } from '../../domain'
import { BackLink } from '../components/BackLink/BackLink'
import cardStyles from '../components/RadarShowCard/RadarShowCard.module.css'
import { RadarShowSummary } from '../components/RadarShowCard/RadarShowSummary'
import { cx } from '../utils/cx'
import { formatLocalTimestamp } from '../utils/formatLocalTimestamp'
import styles from './SeasonUpdatesView.module.css'
import type { UpdateGroup } from './seasonUpdatesModel'

const premiereDateFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
})

function formatPremiereDate(value: string): string {
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime())
    ? value
    : premiereDateFormatter.format(date)
}

function UpdateCopy({ item, today }: { item: RadarUpdateItem; today: string }) {
  const event = item.event
  if (event.type === 'DATE_FOUND') {
    const isPast = event.premiereDate < today
    const isToday = event.premiereDate === today
    const premiereDate = formatPremiereDate(event.premiereDate)
    let label = 'NEW PREMIERE DATE'
    if (isPast) label = 'PREMIERE DATE ADDED'
    if (isToday) label = 'PREMIERES TODAY'
    return (
      <>
        <p className={styles.label}>{label}</p>
        <p className={cx(styles.date, 'premiere-date')}>
          {isPast
            ? `Season ${event.targetSeasonNumber} premiered on ${premiereDate}`
            : premiereDate}
        </p>
        {!isPast ? <p>Season {event.targetSeasonNumber}</p> : null}
        <p className={styles.muted}>Previously: Date TBA</p>
      </>
    )
  }
  if (event.type === 'DATE_CHANGED') {
    return (
      <>
        <p className={styles.label}>PREMIERE DATE CHANGED</p>
        <p>Season {event.targetSeasonNumber}</p>
        <p className={cx(styles.date, 'premiere-date')}>
          {formatPremiereDate(event.previousPremiereDate)} →{' '}
          {formatPremiereDate(event.premiereDate)}
        </p>
      </>
    )
  }
  return (
    <>
      <p className={styles.label}>PREMIERE DATE WITHDRAWN</p>
      <p>Season {event.targetSeasonNumber}</p>
      <p className={styles.muted}>
        Previously: {formatPremiereDate(event.previousPremiereDate)}
      </p>
      <p className={styles.date}>Current status: Date TBA</p>
    </>
  )
}

export function SeasonUpdatesView({
  groups,
  acknowledging,
  error,
  onAcknowledge,
  today = localCalendarDate(),
}: {
  groups: UpdateGroup[]
  acknowledging: boolean
  error: string | null
  onAcknowledge: (eventIds: string[]) => void
  today?: string
}) {
  const { hash, key } = useLocation()
  const targetCardId = hash.slice(1)
  const hasTargetCard = groups.some(
    ({ radar }) => targetCardId === `update-${radar.show.providerId}`,
  )

  useEffect(() => {
    if (!hasTargetCard) return
    const card = document.getElementById(targetCardId)
    card?.focus({ preventScroll: true })
    card?.scrollIntoView?.({ block: 'start', behavior: 'instant' })
  }, [key, hasTargetCard, targetCardId])

  const backToTracked = <BackLink to="/tracked" label="Back to Tracked" />
  const snapshotIds = groups.flatMap((group) =>
    group.updates.map((item) => item.id),
  )
  if (groups.length === 0) {
    return (
      <section
        className={cx(styles.page, 'page-with-back')}
        aria-labelledby="updates-title"
      >
        {backToTracked}
        <div className={styles.empty}>
          <p className={cx('eyebrow', styles.headerEyebrow)}>Season updates</p>
          <h1 id="updates-title">You&apos;re all caught up</h1>
        </div>
      </section>
    )
  }
  return (
    <section
      className={cx(styles.page, 'page-with-back')}
      aria-labelledby="updates-title"
    >
      {backToTracked}
      <header className={styles.header}>
        <div>
          <p className={cx('eyebrow', styles.headerEyebrow)}>Season updates</p>
          <h1 id="updates-title">What changed</h1>
        </div>
        <button
          className="standard-action"
          type="button"
          disabled={acknowledging}
          onClick={() => onAcknowledge(snapshotIds)}
        >
          {acknowledging ? 'Saving…' : 'Mark all as seen'}
        </button>
      </header>
      {error ? (
        <p className={styles.error} role="alert">
          {error} Try again.
        </p>
      ) : null}
      <ul className={styles.list}>
        {groups.map((group) => {
          const eventIds = group.updates.map((item) => item.id)
          const latest = group.updates[0]
          return (
            <li
              className={cx(cardStyles.card, styles.card)}
              id={`update-${group.radar.show.providerId}`}
              tabIndex={-1}
              key={group.radarId}
            >
              <Link
                className={cx(cardStyles.link, styles.cardLink)}
                to={`/show/${group.radar.show.providerId}?from=updates`}
                onClick={() => onAcknowledge(eventIds)}
              >
                <RadarShowSummary
                  radar={group.radar}
                  today={today}
                  highlightPremiere={false}
                />
                <div className={styles.event}>
                  <UpdateCopy item={latest} today={today} />
                  {group.updates.length > 1 ? (
                    <p className={styles.history}>
                      {group.updates.length} updates since your last visit
                    </p>
                  ) : null}
                  <p className={styles.source}>
                    Source: TVmaze · checked{' '}
                    {formatLocalTimestamp(latest.createdAt)}
                  </p>
                </div>
              </Link>
              <button
                className="standard-action"
                type="button"
                disabled={acknowledging}
                onClick={() => onAcknowledge(eventIds)}
              >
                Mark as seen
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
