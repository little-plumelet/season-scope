import type {
  RadarCheckError,
  RadarEvent,
  RadarId,
  RadarRecord,
  RadarRecordV3,
  RadarRecordV4,
  RadarSeason,
  RadarShow,
  RadarStateStore,
  RadarUpdateItem,
} from '../domain'
import { isIsoCalendarDate } from '../domain'

export const RADAR_STATE_KEY = 'radarStateV1' as const
export const MAX_SEEN_UPDATES = 20

export class RadarStateCorruptError extends Error {
  constructor() {
    super('Your local Radar data could not be read. It has not been changed.')
    this.name = 'RadarStateCorruptError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === 'string'
}

function isOptionalNumber(value: unknown): value is number | undefined {
  return (
    value === undefined || (typeof value === 'number' && Number.isFinite(value))
  )
}

export function isShow(value: unknown): value is RadarShow {
  if (!isRecord(value) || !isRecord(value.externalIds)) return false
  return (
    value.provider === 'tvmaze' &&
    typeof value.providerId === 'string' &&
    typeof value.title === 'string' &&
    isOptionalNumber(value.score) &&
    ['running', 'ended', 'canceled', 'unknown'].includes(
      String(value.status),
    ) &&
    isOptionalString(value.premiered) &&
    isOptionalString(value.posterUrl) &&
    isOptionalString(value.posterMediumUrl) &&
    isOptionalString(value.posterOriginalUrl) &&
    isOptionalString(value.network) &&
    isOptionalString(value.webChannel) &&
    isOptionalString(value.language) &&
    (value.genres === undefined ||
      (Array.isArray(value.genres) &&
        value.genres.every((item) => typeof item === 'string'))) &&
    isOptionalString(value.externalIds.imdb) &&
    (value.externalIds.tvdb === undefined ||
      typeof value.externalIds.tvdb === 'number') &&
    (value.externalIds.tmdb === undefined ||
      typeof value.externalIds.tmdb === 'number')
  )
}

export function isSeason(value: unknown): value is RadarSeason {
  return (
    isRecord(value) &&
    typeof value.providerSeasonId === 'string' &&
    Number.isInteger(value.number) &&
    (value.premiereDate === null || typeof value.premiereDate === 'string') &&
    (value.endDate === null || typeof value.endDate === 'string') &&
    (value.episodeOrder === null || typeof value.episodeOrder === 'number')
  )
}

function isEvent(value: unknown): value is RadarEvent {
  if (
    !isRecord(value) ||
    !['DATE_FOUND', 'DATE_CHANGED', 'DATE_WITHDRAWN'].includes(
      String(value.type),
    ) ||
    !Number.isInteger(value.targetSeasonNumber) ||
    typeof value.occurredAt !== 'string'
  )
    return false
  if (value.type === 'DATE_FOUND') return typeof value.premiereDate === 'string'
  if (value.type === 'DATE_CHANGED') {
    return (
      typeof value.previousPremiereDate === 'string' &&
      typeof value.premiereDate === 'string'
    )
  }
  return typeof value.previousPremiereDate === 'string'
}

function isCheckError(value: unknown): value is RadarCheckError {
  return (
    isRecord(value) &&
    [
      'NETWORK',
      'TIMEOUT',
      'RATE_LIMITED',
      'NOT_FOUND',
      'INVALID_RESPONSE',
      'UNKNOWN',
    ].includes(String(value.code)) &&
    typeof value.message === 'string' &&
    typeof value.occurredAt === 'string' &&
    isOptionalString(value.retryAt)
  )
}

export function isRadarRecordV3(value: unknown): value is RadarRecordV3 {
  if (!isRecord(value)) return false
  return (
    value.schemaVersion === 3 &&
    Number.isInteger(value.revision) &&
    Number(value.revision) >= 0 &&
    isShow(value.show) &&
    (value.targetSeasonNumber === undefined ||
      Number.isInteger(value.targetSeasonNumber)) &&
    (value.targetSeason === undefined || isSeason(value.targetSeason)) &&
    [
      'WAITING_FOR_SEASON',
      'SEASON_LISTED_DATE_TBA',
      'DATE_FOUND',
      'PREMIERED',
      'ARCHIVED',
    ].includes(String(value.state)) &&
    typeof value.initialized === 'boolean' &&
    isOptionalString(value.checkedAt) &&
    (value.lastError === undefined || isCheckError(value.lastError)) &&
    (value.needsReview === undefined ||
      typeof value.needsReview === 'boolean') &&
    (value.providerDataWarning === undefined ||
      typeof value.providerDataWarning === 'boolean')
  )
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

function isV4Season(value: unknown): value is RadarSeason {
  return (
    isSeason(value) &&
    value.number > 0 &&
    (value.premiereDate === null || isIsoCalendarDate(value.premiereDate)) &&
    (value.endDate === null || isIsoCalendarDate(value.endDate))
  )
}

export function isRadarRecordV4(value: unknown): value is RadarRecordV4 {
  if (
    !isRecord(value) ||
    value.schemaVersion !== 4 ||
    !Number.isInteger(value.revision) ||
    Number(value.revision) < 0 ||
    !isShow(value.show) ||
    value.initialized !== true ||
    (value.checkedAt !== undefined && !isTimestamp(value.checkedAt)) ||
    (value.lastSuccessfulCheckDate !== undefined &&
      (typeof value.lastSuccessfulCheckDate !== 'string' ||
        !isIsoCalendarDate(value.lastSuccessfulCheckDate))) ||
    (value.checkedAt === undefined) !==
      (value.lastSuccessfulCheckDate === undefined) ||
    (value.lastStartedSeason !== undefined &&
      (!isV4Season(value.lastStartedSeason) ||
        typeof value.lastStartedSeason.premiereDate !== 'string' ||
        !isIsoCalendarDate(value.lastStartedSeason.premiereDate))) ||
    (value.lastError !== undefined && !isCheckError(value.lastError)) ||
    (value.needsReview !== undefined &&
      typeof value.needsReview !== 'boolean') ||
    (value.providerDataWarning !== undefined &&
      typeof value.providerDataWarning !== 'boolean')
  ) {
    return false
  }

  const hasTarget =
    Number.isInteger(value.targetSeasonNumber) &&
    Number(value.targetSeasonNumber) > 0 &&
    isV4Season(value.targetSeason) &&
    value.targetSeason.number === value.targetSeasonNumber &&
    (value.lastStartedSeason === undefined ||
      value.targetSeason.number > value.lastStartedSeason.number ||
      (value.state === 'PREMIERED' &&
        value.targetSeason.number === value.lastStartedSeason.number))
  const targetAbsent =
    value.targetSeasonNumber === undefined && value.targetSeason === undefined

  if (value.state === 'WAITING_FOR_SEASON') {
    return targetAbsent && value.nextScheduledCheckAt === undefined
  }
  if (value.state === 'PAUSED') {
    return targetAbsent && isTimestamp(value.nextScheduledCheckAt)
  }
  if (value.nextScheduledCheckAt !== undefined || !hasTarget) return false
  if (value.state === 'SEASON_LISTED_DATE_TBA') {
    return (value.targetSeason as RadarSeason).premiereDate === null
  }
  if (value.state === 'DATE_FOUND' || value.state === 'PREMIERED') {
    const date = (value.targetSeason as RadarSeason).premiereDate
    return (
      typeof date === 'string' &&
      isIsoCalendarDate(date) &&
      (value.state !== 'PREMIERED' || date === value.lastSuccessfulCheckDate)
    )
  }
  return false
}

export function isRadarUpdateItem(value: unknown): value is RadarUpdateItem {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.radarId === 'string' &&
    value.radarId.startsWith('tvmaze:') &&
    Number.isInteger(value.radarRevision) &&
    Number(value.radarRevision) > 0 &&
    value.id === `${value.radarId}:${String(value.radarRevision)}` &&
    isEvent(value.event) &&
    typeof value.createdAt === 'string' &&
    isOptionalString(value.seenAt)
  )
}

export function isRadarStateStore(value: unknown): value is RadarStateStore {
  if (
    !isRecord(value) ||
    value.schemaVersion !== 1 ||
    !isRecord(value.radars) ||
    !isRecord(value.updates)
  )
    return false
  const radars = value.radars
  const radarsValid = Object.entries(radars).every(
    ([id, radar]) =>
      id.startsWith('tvmaze:') &&
      (isRadarRecordV3(radar) || isRadarRecordV4(radar)) &&
      id === `tvmaze:${radar.show.providerId}`,
  )
  const updatesValid = Object.entries(value.updates).every(
    ([id, item]) =>
      isRadarUpdateItem(item) &&
      id === item.id &&
      radars[item.radarId] !== undefined,
  )
  return radarsValid && updatesValid
}

export function createEmptyRadarState(): RadarStateStore {
  return { schemaVersion: 1, radars: {}, updates: {} }
}

function readStorage(): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get(RADAR_STATE_KEY, (items) => {
      const error = chrome.runtime.lastError
      if (error) reject(new Error(error.message))
      else resolve(items)
    })
  })
}

function writeStorage(store: RadarStateStore): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set({ [RADAR_STATE_KEY]: store }, () => {
      const error = chrome.runtime.lastError
      if (error) reject(new Error(error.message))
      else resolve()
    })
  })
}

export async function readRadarState(): Promise<RadarStateStore> {
  const raw = (await readStorage())[RADAR_STATE_KEY]
  if (raw === undefined) return createEmptyRadarState()
  if (!isRadarStateStore(raw)) throw new RadarStateCorruptError()
  return structuredClone(raw)
}

export async function writeRadarState(store: RadarStateStore): Promise<void> {
  if (!isRadarStateStore(store))
    throw new Error('Refusing to persist invalid Radar state.')
  await writeStorage(store)
}

export function resetRadarState(): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.remove(RADAR_STATE_KEY, () => {
      const error = chrome.runtime.lastError
      if (error) reject(new Error(error.message))
      else resolve()
    })
  })
}

export function retainUpdateHistory(store: RadarStateStore): RadarStateStore {
  const seen = Object.values(store.updates)
    .filter((item) => item.seenAt !== undefined)
    .sort(
      (a, b) =>
        b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
    )
  const retainedSeen = new Set(
    seen.slice(0, MAX_SEEN_UPDATES).map((item) => item.id),
  )
  const updates = Object.fromEntries(
    Object.entries(store.updates).filter(
      ([, item]) => item.seenAt === undefined || retainedSeen.has(item.id),
    ),
  )
  return { ...store, updates }
}

export function addRadarUpdate(
  store: RadarStateStore,
  radarId: RadarId,
  radar: RadarRecord,
  event?: RadarEvent,
): RadarStateStore {
  const next: RadarStateStore = {
    ...store,
    radars: { ...store.radars, [radarId]: radar },
    updates: { ...store.updates },
  }
  if (event) {
    const id = `${radarId}:${radar.revision}`
    next.updates[id] ??= {
      id,
      radarId,
      radarRevision: radar.revision,
      event,
      createdAt: event.occurredAt,
    }
  }
  return retainUpdateHistory(next)
}

export function acknowledgeRadarUpdates(
  store: RadarStateStore,
  eventIds: readonly string[],
  seenAt: string,
): RadarStateStore {
  const ids = new Set(eventIds)
  const updates = Object.fromEntries(
    Object.entries(store.updates).map(([id, item]) => [
      id,
      ids.has(id) && item.seenAt === undefined ? { ...item, seenAt } : item,
    ]),
  )
  return retainUpdateHistory({ ...store, updates })
}

export function removeRadarFromState(
  store: RadarStateStore,
  radarId: RadarId,
): RadarStateStore {
  const radars = { ...store.radars }
  delete radars[radarId]
  return {
    ...store,
    radars,
    updates: Object.fromEntries(
      Object.entries(store.updates).filter(
        ([, item]) => item.radarId !== radarId,
      ),
    ),
  }
}
