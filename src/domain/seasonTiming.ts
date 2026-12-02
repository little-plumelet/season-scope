import { isIsoCalendarDate } from './calendarDate'
import type { RadarSeason } from './types'

export type SeasonTimingState =
  | 'DATE_TBA'
  | 'UPCOMING'
  | 'PREMIERES_TODAY'
  | 'AIRING'
  | 'STARTED'
  | 'ENDED'
  | 'UNKNOWN'

export function seasonTiming(
  season: RadarSeason,
  today: string,
): SeasonTimingState {
  if (!isIsoCalendarDate(today)) return 'UNKNOWN'

  const { premiereDate, endDate } = season
  if (premiereDate === null) return endDate === null ? 'DATE_TBA' : 'UNKNOWN'
  if (!isIsoCalendarDate(premiereDate)) return 'UNKNOWN'
  if (endDate !== null && !isIsoCalendarDate(endDate)) return 'UNKNOWN'
  if (endDate !== null && endDate < premiereDate) return 'UNKNOWN'

  if (premiereDate > today) return 'UPCOMING'
  if (premiereDate === today) return 'PREMIERES_TODAY'
  if (endDate === null) return 'STARTED'
  if (today <= endDate) return 'AIRING'
  return 'ENDED'
}
