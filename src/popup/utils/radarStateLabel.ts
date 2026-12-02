import { seasonTiming, type RadarSeason, type RadarState } from '../../domain'

export function radarTrackingLabel(
  state: RadarState,
  season?: RadarSeason,
): string {
  if (state === 'WAITING_FOR_SEASON') {
    return 'Waiting for a future season listing'
  }
  if (state === 'SEASON_LISTED_DATE_TBA') {
    return `Season ${season?.number ?? '—'} · date TBA`
  }
  if (state === 'DATE_FOUND') {
    return `Season ${season?.number ?? '—'} · ${season?.premiereDate ?? 'date TBA'}`
  }
  if (state === 'PREMIERED') {
    return `Season ${season?.number ?? '—'} premieres today`
  }
  return 'Archived'
}

export function seasonTimingLabel(season: RadarSeason, today: string): string {
  const prefix = `Season ${season.number}`
  const timing = seasonTiming(season, today)

  if (timing === 'DATE_TBA') return `${prefix} · date TBA`
  if (timing === 'UPCOMING') return `${prefix} · ${season.premiereDate}`
  if (timing === 'PREMIERES_TODAY') return `${prefix} premieres today`
  if (timing === 'AIRING') return `${prefix} is airing now`
  if (timing === 'STARTED') {
    return `${prefix} premiered on ${season.premiereDate}`
  }
  if (timing === 'ENDED') return `${prefix} ended ${season.endDate}`
  return `${prefix} timing unavailable`
}
