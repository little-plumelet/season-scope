import { assertIsoCalendarDate, compareCalendarDates } from './calendarDate'
import type {
  DiscoverySnapshot,
  RadarSeason,
  RadarShow,
  RadarState,
} from './types'

function isEligibleSeason(season: RadarSeason): boolean {
  return Number.isInteger(season.number) && season.number > 0
}

function stateForCandidate(
  show: RadarShow,
  candidate: RadarSeason | undefined,
): RadarState {
  if (!candidate) {
    return show.status === 'ended' || show.status === 'canceled'
      ? 'ARCHIVED'
      : 'WAITING_FOR_SEASON'
  }

  return candidate.premiereDate === null
    ? 'SEASON_LISTED_DATE_TBA'
    : 'DATE_FOUND'
}

export function discoverNextSeason(
  show: RadarShow,
  seasons: readonly RadarSeason[],
  today: string,
  checkedAt: string,
): DiscoverySnapshot {
  assertIsoCalendarDate(today, 'today')

  const eligibleSeasons = seasons
    .filter(isEligibleSeason)
    .slice()
    .sort((left, right) => left.number - right.number)

  const startedSeasons = eligibleSeasons.filter(
    (season) =>
      season.premiereDate !== null &&
      compareCalendarDates(season.premiereDate, today) <= 0,
  )
  const lastStartedSeason = startedSeasons.at(-1)
  const lastStartedNumber = lastStartedSeason?.number ?? 0
  const nextSeason = eligibleSeasons
    .filter(
      (season) =>
        season.number > lastStartedNumber &&
        (season.premiereDate === null ||
          compareCalendarDates(season.premiereDate, today) > 0),
    )
    .at(-1)

  return {
    show,
    seasons: eligibleSeasons,
    lastStartedSeason,
    nextSeason,
    state: stateForCandidate(show, nextSeason),
    checkedAt,
  }
}
