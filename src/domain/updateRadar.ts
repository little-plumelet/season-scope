import { comparePremiereTransition } from './comparePremiereTransition'
import { calculatePinnedTargetState } from './pinnedTarget'
import type {
  DiscoverySnapshot,
  RadarEvent,
  RadarId,
  RadarRecord,
} from './types'

export type RadarUpdate = {
  record: RadarRecord
  event?: RadarEvent
}

export function radarIdFor(record: Pick<RadarRecord, 'show'>): RadarId {
  return `tvmaze:${record.show.providerId}`
}

export function createRadarBaseline(discovery: DiscoverySnapshot): RadarRecord {
  const target = discovery.nextSeason
  return {
    schemaVersion: 3,
    revision: 1,
    show: discovery.show,
    ...(target
      ? { targetSeasonNumber: target.number, targetSeason: target }
      : {}),
    state: discovery.state,
    initialized: true,
    checkedAt: discovery.checkedAt,
  }
}

export function updateRadarFromDiscovery(
  previous: RadarRecord,
  discovery: DiscoverySnapshot,
  today: string,
): RadarUpdate {
  const nextRevision = previous.revision + 1

  // An empty response is not evidence that a previously listed season or its
  // date was withdrawn. Keep the last known target until a complete refresh.
  if (discovery.seasons.length === 0 && previous.targetSeason) {
    return {
      record: {
        ...previous,
        revision: nextRevision,
        show: discovery.show,
        providerDataWarning: true,
      },
    }
  }

  let targetSeasonNumber = previous.targetSeasonNumber
  let targetSeason = previous.targetSeason
  let state = discovery.state
  let needsReview = false
  let providerDataWarning = false

  if (targetSeasonNumber === undefined && discovery.nextSeason) {
    targetSeasonNumber = discovery.nextSeason.number
    targetSeason = discovery.nextSeason
  } else if (targetSeasonNumber !== undefined) {
    const pinned = calculatePinnedTargetState(
      targetSeasonNumber,
      discovery,
      today,
    )
    targetSeason = pinned.targetSeason
    state = pinned.state
    needsReview = pinned.needsReview
    providerDataWarning = pinned.providerDataWarning
  }

  const event =
    targetSeasonNumber === undefined || needsReview
      ? undefined
      : comparePremiereTransition(
          targetSeasonNumber,
          previous.targetSeason,
          targetSeason,
          {
            initialized: previous.initialized,
            occurredAt: discovery.checkedAt,
          },
        )

  return {
    record: {
      schemaVersion: 3,
      revision: nextRevision,
      show: discovery.show,
      ...(targetSeasonNumber !== undefined ? { targetSeasonNumber } : {}),
      ...(targetSeason ? { targetSeason } : {}),
      state,
      initialized: true,
      checkedAt: discovery.checkedAt,
      ...(needsReview ? { needsReview: true } : {}),
      ...(providerDataWarning ? { providerDataWarning: true } : {}),
    },
    ...(event ? { event } : {}),
  }
}
