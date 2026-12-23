import { comparePremiereTransition } from './comparePremiereTransition'
import { compareCalendarDates, localCalendarDate } from './calendarDate'
import { findNextSeason } from './discoverNextSeason'
import type {
  DiscoverySnapshot,
  RadarEvent,
  RadarId,
  RadarRecord,
  RadarRecordV3,
  RadarRecordV4,
  RadarSeason,
} from './types'

export type RadarUpdate = {
  record: RadarRecord
  event?: RadarEvent
}

export function radarIdFor(record: Pick<RadarRecord, 'show'>): RadarId {
  return `tvmaze:${record.show.providerId}`
}

function latestSeason(
  left: RadarSeason | undefined,
  right: RadarSeason | undefined,
): RadarSeason | undefined {
  if (!left) return right
  if (!right) return left
  return right.number > left.number ? right : left
}

function targetState(season: RadarSeason, today: string) {
  if (season.premiereDate === null) return 'SEASON_LISTED_DATE_TBA' as const
  const comparison = compareCalendarDates(season.premiereDate, today)
  if (comparison === 0) return 'PREMIERED' as const
  return 'DATE_FOUND' as const
}

function nextCheckAt(checkedAt: string): string {
  const date = new Date(checkedAt)
  date.setUTCDate(date.getUTCDate() + 30)
  return date.toISOString()
}

function reliable(discovery: DiscoverySnapshot): boolean {
  return discovery.seasons.some(
    (season) => Number.isInteger(season.number) && season.number > 0,
  )
}

function eventForNewTarget(
  target: RadarSeason | undefined,
  occurredAt: string,
): RadarEvent | undefined {
  if (!target?.premiereDate) return undefined
  return {
    type: 'DATE_FOUND',
    targetSeasonNumber: target.number,
    premiereDate: target.premiereDate,
    occurredAt,
  }
}

function higherEvent(
  left: RadarEvent | undefined,
  right: RadarEvent | undefined,
): RadarEvent | undefined {
  if (!left) return right
  if (!right) return left
  return right.targetSeasonNumber > left.targetSeasonNumber ? right : left
}

function baseV4(
  previous: RadarRecord,
  discovery: DiscoverySnapshot,
  today: string,
) {
  let previousStarted: RadarSeason | undefined
  if (previous.schemaVersion === 4) {
    previousStarted = previous.lastStartedSeason
  } else if (
    previous.state === 'ARCHIVED' &&
    previous.targetSeason?.premiereDate !== null &&
    previous.targetSeason?.premiereDate !== undefined &&
    compareCalendarDates(previous.targetSeason.premiereDate, today) < 0
  ) {
    previousStarted = previous.targetSeason
  }
  return {
    schemaVersion: 4 as const,
    revision: previous.revision + 1,
    show: discovery.show,
    initialized: true as const,
    checkedAt: discovery.checkedAt,
    lastSuccessfulCheckDate: today,
    ...(latestSeason(previousStarted, discovery.lastStartedSeason)
      ? {
          lastStartedSeason: latestSeason(
            previousStarted,
            discovery.lastStartedSeason,
          ),
        }
      : {}),
  }
}

export function createRadarBaseline(
  discovery: DiscoverySnapshot,
  today = localCalendarDate(new Date(discovery.checkedAt)),
): RadarRecordV4 {
  const credible = reliable(discovery)
  const startedToday =
    discovery.lastStartedSeason?.premiereDate === today
      ? discovery.lastStartedSeason
      : undefined
  const target = discovery.nextSeason ?? startedToday
  const common = {
    schemaVersion: 4 as const,
    revision: 1,
    show: discovery.show,
    initialized: true as const,
    ...(credible
      ? {
          checkedAt: discovery.checkedAt,
          lastSuccessfulCheckDate: today,
        }
      : {}),
    ...(discovery.lastStartedSeason
      ? { lastStartedSeason: discovery.lastStartedSeason }
      : {}),
  }

  if (target) {
    return {
      ...common,
      targetSeasonNumber: target.number,
      targetSeason: target,
      state: target === startedToday ? 'PREMIERED' : targetState(target, today),
    }
  }
  if (credible && discovery.show.status === 'ended') {
    return {
      ...common,
      state: 'PAUSED',
      nextScheduledCheckAt: nextCheckAt(discovery.checkedAt),
    }
  }
  return { ...common, state: 'WAITING_FOR_SEASON' }
}

export function updateRadarFromDiscovery(
  previous: RadarRecord,
  discovery: DiscoverySnapshot,
  today: string,
): RadarUpdate {
  if (!reliable(discovery)) {
    return {
      record: {
        ...previous,
        revision: previous.revision + 1,
        providerDataWarning: true,
      },
    }
  }

  const common = baseV4(previous, discovery, today)
  const previousTarget = previous.targetSeason
  const pinned = previousTarget
    ? discovery.seasons.find(
        (season) => season.number === previous.targetSeasonNumber,
      )
    : undefined
  const previousConfirmed =
    previousTarget?.premiereDate !== null &&
    previousTarget?.premiereDate !== undefined &&
    compareCalendarDates(previousTarget.premiereDate, today) < 0 &&
    (previous.state === 'PREMIERED' ||
      (previous as RadarRecordV3).state === 'ARCHIVED')
  const laterListed = previousTarget
    ? discovery.seasons.some((season) => season.number > previousTarget.number)
    : false
  const keepPinnedForToday =
    pinned !== undefined &&
    (pinned.premiereDate === null ||
      compareCalendarDates(pinned.premiereDate, today) >= 0)
  const conflictingSeasonOrder =
    keepPinnedForToday &&
    common.lastStartedSeason !== undefined &&
    common.lastStartedSeason.number > pinned.number

  if (
    conflictingSeasonOrder ||
    (previousTarget && !pinned && !(previousConfirmed && laterListed))
  ) {
    const replacementListed =
      discovery.nextSeason !== undefined &&
      discovery.nextSeason.number !== previousTarget?.number
    return {
      record: {
        ...previous,
        revision: previous.revision + 1,
        providerDataWarning: true,
        ...(conflictingSeasonOrder || (replacementListed && !previousConfirmed)
          ? { needsReview: true }
          : {}),
      },
    }
  }

  let lastStarted = common.lastStartedSeason
  let event: RadarEvent | undefined
  let target: RadarSeason | undefined

  if (previousTarget && pinned) {
    event = comparePremiereTransition(
      previousTarget.number,
      previousTarget,
      pinned,
      { initialized: previous.initialized, occurredAt: discovery.checkedAt },
    )
    if (keepPinnedForToday) {
      target = pinned
    } else {
      lastStarted = latestSeason(lastStarted, pinned)
    }
  } else if (previousTarget && previousConfirmed) {
    lastStarted = latestSeason(lastStarted, previousTarget)
  }

  const previousSuccessfulDate =
    previous.schemaVersion === 4 ? previous.lastSuccessfulCheckDate : undefined
  const newlyStarted = discovery.lastStartedSeason
  if (!previousTarget && newlyStarted) {
    lastStarted = latestSeason(lastStarted, newlyStarted)
    if (
      previousSuccessfulDate &&
      newlyStarted.number >
        (previous.schemaVersion === 4
          ? (previous.lastStartedSeason?.number ?? 0)
          : 0) &&
      newlyStarted.premiereDate &&
      compareCalendarDates(newlyStarted.premiereDate, previousSuccessfulDate) >=
        0
    ) {
      event = eventForNewTarget(newlyStarted, discovery.checkedAt)
    }
    if (newlyStarted.premiereDate === today) target = newlyStarted
  }

  if (!target) {
    const candidate = findNextSeason(
      discovery.seasons,
      lastStarted?.number ?? 0,
      today,
    )
    if (candidate) {
      target = candidate
      if (!previousTarget || candidate.number !== previousTarget.number) {
        event = higherEvent(
          event,
          eventForNewTarget(candidate, discovery.checkedAt),
        )
      }
    }
  }

  const withStarted = {
    ...common,
    ...(lastStarted ? { lastStartedSeason: lastStarted } : {}),
  }
  let record: RadarRecordV4
  if (target) {
    record = {
      ...withStarted,
      targetSeasonNumber: target.number,
      targetSeason: target,
      state: targetState(target, today),
    }
  } else if (discovery.show.status === 'ended') {
    record = {
      ...withStarted,
      state: 'PAUSED',
      nextScheduledCheckAt: nextCheckAt(discovery.checkedAt),
    }
  } else if (
    previous.schemaVersion === 4 &&
    previous.state === 'PAUSED' &&
    discovery.show.status === 'unknown'
  ) {
    record = {
      ...withStarted,
      show: previous.show,
      state: 'PAUSED',
      nextScheduledCheckAt: previous.nextScheduledCheckAt,
    }
  } else {
    record = { ...withStarted, state: 'WAITING_FOR_SEASON' }
  }
  return { record, ...(event ? { event } : {}) }
}
