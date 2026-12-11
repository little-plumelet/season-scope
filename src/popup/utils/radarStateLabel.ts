import {
  seasonTiming,
  type RadarRecord,
  type RadarSeason,
  type RadarState,
  type RadarStateV4,
} from '../../domain'

export function radarTrackingLabel(
  state: RadarState | RadarStateV4,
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
  if (state === 'PAUSED') return 'Show ended'
  return 'Archived'
}

export type RadarStatusLines = {
  seasonLine?: string
  trackingLine?: string
  premiereIsUpcoming?: boolean
}

export function radarStatusLines(
  radar: RadarRecord,
  today: string,
): RadarStatusLines {
  if (radar.schemaVersion === 3) {
    const seasonLine = radar.targetSeason
      ? seasonTimingLabel(radar.targetSeason, today)
      : undefined
    const timing = radar.targetSeason
      ? seasonTiming(radar.targetSeason, today)
      : undefined
    const showTracking =
      !radar.targetSeason ||
      ((radar.state === 'WAITING_FOR_SEASON' ||
        radar.state === 'SEASON_LISTED_DATE_TBA') &&
        timing !== 'DATE_TBA')
    return {
      seasonLine,
      ...(showTracking
        ? { trackingLine: radarTrackingLabel(radar.state, radar.targetSeason) }
        : {}),
      premiereIsUpcoming: timing === 'UPCOMING',
    }
  }

  const started = radar.lastStartedSeason
  const target = radar.targetSeason
  const startedTiming = started ? seasonTiming(started, today) : undefined
  const targetTiming = target ? seasonTiming(target, today) : undefined
  let premiereToday: RadarSeason | undefined
  if (startedTiming === 'PREMIERES_TODAY') premiereToday = started
  else if (targetTiming === 'PREMIERES_TODAY') premiereToday = target
  if (premiereToday) {
    return { seasonLine: seasonTimingLabel(premiereToday, today) }
  }

  let seasonLine = started ? seasonTimingLabel(started, today) : undefined
  if (
    !seasonLine &&
    target &&
    (targetTiming === 'AIRING' ||
      targetTiming === 'STARTED' ||
      targetTiming === 'ENDED')
  ) {
    seasonLine = seasonTimingLabel(target, today)
  }

  let trackingLine: string | undefined
  if (radar.state === 'PAUSED') {
    trackingLine = 'Show ended'
  } else if (
    target &&
    (radar.state === 'SEASON_LISTED_DATE_TBA' ||
      targetTiming === 'DATE_TBA' ||
      targetTiming === 'UPCOMING')
  ) {
    trackingLine = radarTrackingLabel(radar.state, target)
  } else {
    const previousNumber = Math.max(started?.number ?? 0, target?.number ?? 0)
    trackingLine = previousNumber
      ? `Watching for Season ${previousNumber + 1}`
      : 'Watching for next season'
  }

  return {
    seasonLine,
    trackingLine,
    premiereIsUpcoming: targetTiming === 'UPCOMING',
  }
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
