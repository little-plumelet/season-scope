export type RadarProvider = 'tvmaze'

export type RadarShowStatus = 'running' | 'ended' | 'canceled' | 'unknown'

export type RadarShow = {
  provider: RadarProvider
  providerId: string
  title: string
  /** TVmaze relevance score. Present only on search results. */
  score?: number
  premiered?: string
  status: RadarShowStatus
  posterUrl?: string
  posterMediumUrl?: string
  posterOriginalUrl?: string
  network?: string
  webChannel?: string
  language?: string
  genres?: string[]
  externalIds: {
    imdb?: string
    tvdb?: number
    tmdb?: number
  }
}

export type RadarSeason = {
  providerSeasonId: string
  number: number
  premiereDate: string | null
  endDate: string | null
  episodeOrder: number | null
}

export type RadarState =
  | 'WAITING_FOR_SEASON'
  | 'SEASON_LISTED_DATE_TBA'
  | 'DATE_FOUND'
  | 'PREMIERED'
  | 'ARCHIVED'

export type RadarStateV4 =
  | 'WAITING_FOR_SEASON'
  | 'SEASON_LISTED_DATE_TBA'
  | 'DATE_FOUND'
  | 'PREMIERED'
  | 'PAUSED'

export type DiscoverySnapshot = {
  show: RadarShow
  seasons: RadarSeason[]
  lastStartedSeason?: RadarSeason
  nextSeason?: RadarSeason
  state: RadarState
  checkedAt: string
}

export type RadarCheckErrorCode =
  | 'NETWORK'
  | 'TIMEOUT'
  | 'RATE_LIMITED'
  | 'NOT_FOUND'
  | 'INVALID_RESPONSE'
  | 'UNKNOWN'

export type RadarCheckError = {
  code: RadarCheckErrorCode
  message: string
  occurredAt: string
  retryAt?: string
}

type RadarEventBase = {
  targetSeasonNumber: number
  occurredAt: string
}

export type RadarEvent =
  | (RadarEventBase & {
      type: 'DATE_FOUND'
      premiereDate: string
    })
  | (RadarEventBase & {
      type: 'DATE_CHANGED'
      previousPremiereDate: string
      premiereDate: string
    })
  | (RadarEventBase & {
      type: 'DATE_WITHDRAWN'
      previousPremiereDate: string
    })

export type RadarRecordV3 = {
  schemaVersion: 3
  revision: number
  show: RadarShow
  targetSeasonNumber?: number
  targetSeason?: RadarSeason
  state: RadarState
  initialized: boolean
  checkedAt?: string
  lastError?: RadarCheckError
  needsReview?: boolean
  providerDataWarning?: boolean
}

export type RadarId = `tvmaze:${string}`

type RadarRecordV4Base = {
  schemaVersion: 4
  revision: number
  show: RadarShow
  initialized: true
  checkedAt?: string
  lastSuccessfulCheckDate?: string
  lastStartedSeason?: RadarSeason
  lastError?: RadarCheckError
  needsReview?: boolean
  providerDataWarning?: boolean
}

type RadarRecordV4WithoutTarget = RadarRecordV4Base & {
  targetSeasonNumber?: never
  targetSeason?: never
}

type RadarRecordV4WithTarget = RadarRecordV4Base & {
  targetSeasonNumber: number
  targetSeason: RadarSeason
}

export type RadarRecordV4 =
  | (RadarRecordV4WithoutTarget & {
      state: 'WAITING_FOR_SEASON'
      nextScheduledCheckAt?: never
    })
  | (RadarRecordV4WithTarget & {
      state: 'SEASON_LISTED_DATE_TBA' | 'DATE_FOUND' | 'PREMIERED'
      nextScheduledCheckAt?: never
    })
  | (RadarRecordV4WithoutTarget & {
      state: 'PAUSED'
      nextScheduledCheckAt: string
    })

export type RadarRecord = RadarRecordV3 | RadarRecordV4

export type RadarUpdateItem = {
  id: string
  radarId: RadarId
  radarRevision: number
  event: RadarEvent
  createdAt: string
  seenAt?: string
}

export type RadarStateStore = {
  schemaVersion: 1
  radars: Record<string, RadarRecord>
  updates: Record<string, RadarUpdateItem>
}
