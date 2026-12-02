import { assertIsoCalendarDate, compareCalendarDates } from './calendarDate'
import type { DiscoverySnapshot, RadarSeason, RadarState } from './types'

export type PinnedTargetResult = {
  targetSeason?: RadarSeason
  state: RadarState
  needsReview: boolean
  providerDataWarning: boolean
}

function stateForTarget(target: RadarSeason, today: string): RadarState {
  if (target.premiereDate === null) return 'SEASON_LISTED_DATE_TBA'

  const comparison = compareCalendarDates(target.premiereDate, today)
  if (comparison > 0) return 'DATE_FOUND'
  if (comparison === 0) return 'PREMIERED'
  return 'ARCHIVED'
}

export function calculatePinnedTargetState(
  targetSeasonNumber: number,
  discovery: DiscoverySnapshot,
  today: string,
): PinnedTargetResult {
  assertIsoCalendarDate(today, 'today')

  const targetSeason = discovery.seasons.find(
    (season) => season.number === targetSeasonNumber,
  )

  if (targetSeason) {
    return {
      targetSeason,
      state: stateForTarget(targetSeason, today),
      needsReview: false,
      providerDataWarning: false,
    }
  }

  const replacementIsListed =
    discovery.nextSeason !== undefined &&
    discovery.nextSeason.number !== targetSeasonNumber

  return {
    state: 'WAITING_FOR_SEASON',
    needsReview: replacementIsListed,
    providerDataWarning: true,
  }
}
