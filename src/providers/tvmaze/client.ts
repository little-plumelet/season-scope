import type {
  DiscoverySnapshot,
  RadarCheckError,
  RadarCheckErrorCode,
  RadarSeason,
  RadarShow,
  RadarShowStatus,
} from '../../domain'
import { discoverNextSeason, isIsoCalendarDate } from '../../domain'
import { tvmazePosterUrl } from './posterUrl'
import type { TvmazeSeasonResponse, TvmazeShowResponse } from './types'

const API_ORIGIN = 'https://api.tvmaze.com'
const DEFAULT_TIMEOUT_MS = 8_000
const MAX_ATTEMPTS = 3
const MAX_INLINE_RETRY_MS = 2_000

export type TvmazeClientOptions = {
  fetch?: typeof fetch
  timeoutMs?: number
  now?: () => Date
  sleep?: (milliseconds: number) => Promise<void>
}

export class TvmazeError extends Error {
  readonly code: RadarCheckErrorCode
  readonly retryAt?: string

  constructor(code: RadarCheckErrorCode, message: string, retryAt?: string) {
    super(message)
    this.name = 'TvmazeError'
    this.code = code
    this.retryAt = retryAt
  }

  toRadarCheckError(occurredAt: string): RadarCheckError {
    return {
      code: this.code,
      message: this.message,
      occurredAt,
      ...(this.retryAt ? { retryAt: this.retryAt } : {}),
    }
  }
}

function mapStatus(status: string | null): RadarShowStatus {
  if (status === 'Ended') return 'ended'
  if (status === 'Running' || status === 'To Be Determined') return 'running'
  return 'unknown'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNullableString(value: unknown): value is string | null {
  return typeof value === 'string' || value === null
}

function isNullableCalendarDate(value: unknown): value is string | null {
  return (
    value === null || (typeof value === 'string' && isIsoCalendarDate(value))
  )
}

function isNullableNumber(value: unknown): value is number | null {
  return (typeof value === 'number' && Number.isFinite(value)) || value === null
}

function isOptionalNullableString(value: unknown): boolean {
  return value === undefined || isNullableString(value)
}

function isOptionalOutlet(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (isRecord(value) && typeof value.name === 'string')
  )
}

function isOptionalStringArray(value: unknown): boolean {
  return (
    value === undefined ||
    (Array.isArray(value) && value.every((item) => typeof item === 'string'))
  )
}

function isShowResponse(value: unknown): value is TvmazeShowResponse {
  if (!isRecord(value)) return false
  if (
    typeof value.id !== 'number' ||
    !Number.isFinite(value.id) ||
    typeof value.name !== 'string' ||
    !isNullableCalendarDate(value.premiered) ||
    !isNullableString(value.status)
  ) {
    return false
  }

  const image = value.image
  if (
    image !== null &&
    (!isRecord(image) ||
      !isNullableString(image.medium) ||
      !isNullableString(image.original))
  ) {
    return false
  }

  const externals = value.externals
  return (
    isOptionalOutlet(value.network) &&
    isOptionalOutlet(value.webChannel) &&
    isOptionalNullableString(value.language) &&
    isOptionalStringArray(value.genres) &&
    (externals === null ||
      (isRecord(externals) &&
        isNullableString(externals.imdb) &&
        isNullableNumber(externals.thetvdb)))
  )
}

function isSeasonResponse(value: unknown): value is TvmazeSeasonResponse {
  return (
    isRecord(value) &&
    typeof value.id === 'number' &&
    Number.isFinite(value.id) &&
    typeof value.number === 'number' &&
    Number.isFinite(value.number) &&
    isNullableCalendarDate(value.premiereDate) &&
    isNullableCalendarDate(value.endDate) &&
    isNullableNumber(value.episodeOrder)
  )
}

function normalizeShow(show: TvmazeShowResponse): RadarShow {
  const posterMediumUrl = tvmazePosterUrl(show.image?.medium)
  const posterOriginalUrl = tvmazePosterUrl(show.image?.original)
  const posterUrl = posterOriginalUrl ?? posterMediumUrl
  const imdb = show.externals?.imdb ?? undefined
  const tvdb = show.externals?.thetvdb ?? undefined

  return {
    provider: 'tvmaze',
    providerId: String(show.id),
    title: show.name.trim(),
    status: mapStatus(show.status),
    ...(show.premiered ? { premiered: show.premiered } : {}),
    ...(posterUrl ? { posterUrl } : {}),
    ...(posterMediumUrl ? { posterMediumUrl } : {}),
    ...(posterOriginalUrl ? { posterOriginalUrl } : {}),
    ...(show.network?.name ? { network: show.network.name } : {}),
    ...(show.webChannel?.name ? { webChannel: show.webChannel.name } : {}),
    ...(show.language ? { language: show.language } : {}),
    ...(show.genres?.length ? { genres: show.genres.slice() } : {}),
    externalIds: {
      ...(imdb ? { imdb } : {}),
      ...(tvdb !== undefined ? { tvdb } : {}),
    },
  }
}

function normalizeSeason(season: TvmazeSeasonResponse): RadarSeason {
  return {
    providerSeasonId: String(season.id),
    number: season.number,
    premiereDate: season.premiereDate,
    endDate: season.endDate,
    episodeOrder: season.episodeOrder,
  }
}

function retryDelay(response: Response, now: Date): number | undefined {
  const header = response.headers.get('Retry-After')
  if (!header) return response.status >= 500 ? 250 : undefined

  const seconds = Number(header)
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1_000

  const date = Date.parse(header)
  if (Number.isNaN(date)) return undefined
  return Math.max(0, date - now.getTime())
}

function deferredRetryAt(delay: number, now: Date): string {
  return new Date(now.getTime() + delay).toISOString()
}

function defaultSleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

function unknownError(error: unknown): TvmazeError {
  if (error instanceof TvmazeError) return error
  if (error instanceof DOMException && error.name === 'AbortError') {
    return new TvmazeError('TIMEOUT', 'TVmaze request timed out.')
  }
  return new TvmazeError(
    'NETWORK',
    error instanceof Error ? error.message : 'TVmaze request failed.',
  )
}

export class TvmazeClient {
  private readonly fetchImpl: typeof fetch
  private readonly timeoutMs: number
  private readonly now: () => Date
  private readonly sleep: (milliseconds: number) => Promise<void>

  constructor(options: TvmazeClientOptions = {}) {
    this.fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis)
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
    this.now = options.now ?? (() => new Date())
    this.sleep = options.sleep ?? defaultSleep
  }

  private async request(path: string): Promise<unknown> {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), this.timeoutMs)

      try {
        const response = await this.fetchImpl(`${API_ORIGIN}${path}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        })

        if (response.ok) {
          try {
            return await response.json()
          } catch {
            throw new TvmazeError(
              'INVALID_RESPONSE',
              'TVmaze returned invalid JSON.',
            )
          }
        }

        if (response.status === 404) {
          throw new TvmazeError('NOT_FOUND', 'Show not found on TVmaze.')
        }

        const isTransient = response.status === 429 || response.status >= 500
        if (!isTransient) {
          throw new TvmazeError(
            'INVALID_RESPONSE',
            `TVmaze returned HTTP ${response.status}.`,
          )
        }

        const now = this.now()
        const delay = retryDelay(response, now) ?? 250
        const code = response.status === 429 ? 'RATE_LIMITED' : 'NETWORK'
        if (delay > MAX_INLINE_RETRY_MS) {
          throw new TvmazeError(
            code,
            'TVmaze asked the extension to retry later.',
            deferredRetryAt(delay, now),
          )
        }
        if (attempt === MAX_ATTEMPTS) {
          throw new TvmazeError(code, 'TVmaze retry limit reached.')
        }
        await this.sleep(delay)
      } catch (error) {
        const normalized = unknownError(error)
        if (
          normalized.code !== 'NETWORK' ||
          normalized.retryAt ||
          attempt === MAX_ATTEMPTS
        ) {
          throw normalized
        }
        await this.sleep(250)
      } finally {
        clearTimeout(timeout)
      }
    }

    throw new TvmazeError('UNKNOWN', 'TVmaze request failed.')
  }

  async searchShows(query: string): Promise<RadarShow[]> {
    const payload = await this.request(
      `/search/shows?q=${encodeURIComponent(query.trim())}`,
    )
    if (!Array.isArray(payload)) {
      throw new TvmazeError('INVALID_RESPONSE', 'Invalid TVmaze search data.')
    }

    return payload.map((item: unknown) => {
      if (
        !isRecord(item) ||
        typeof item.score !== 'number' ||
        !Number.isFinite(item.score) ||
        !isShowResponse(item.show)
      ) {
        throw new TvmazeError(
          'INVALID_RESPONSE',
          'Invalid TVmaze search result.',
        )
      }
      return { ...normalizeShow(item.show), score: item.score }
    })
  }

  async getShow(showId: string): Promise<RadarShow> {
    const payload = await this.request(`/shows/${encodeURIComponent(showId)}`)
    if (!isShowResponse(payload)) {
      throw new TvmazeError('INVALID_RESPONSE', 'Invalid TVmaze show data.')
    }
    return normalizeShow(payload)
  }

  async getSeasons(showId: string): Promise<RadarSeason[]> {
    const payload = await this.request(
      `/shows/${encodeURIComponent(showId)}/seasons`,
    )
    if (!Array.isArray(payload) || !payload.every(isSeasonResponse)) {
      throw new TvmazeError('INVALID_RESPONSE', 'Invalid TVmaze season data.')
    }
    return payload.map(normalizeSeason)
  }

  async getDiscoverySnapshot(
    showId: string,
    today: string,
    checkedAt: string,
  ): Promise<DiscoverySnapshot> {
    const [show, seasons] = await Promise.all([
      this.getShow(showId),
      this.getSeasons(showId),
    ])
    return discoverNextSeason(show, seasons, today, checkedAt)
  }
}

export const tvmazeClient = new TvmazeClient()

export { mapStatus as mapTvmazeStatus }
