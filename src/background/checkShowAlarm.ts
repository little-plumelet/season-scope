import { hasReachedRadarLimit } from '../application/radarPolicy'
import type {
  DiscoverySnapshot,
  RadarCheckError,
  RadarId,
  RadarRecord,
  RadarStateStore,
} from '../domain'
import {
  createRadarBaseline,
  isIsoCalendarDate,
  localCalendarDate,
  updateRadarFromDiscovery,
} from '../domain'
import { TvmazeError, tvmazeClient } from '../providers/tvmaze'
import {
  acknowledgeRadarUpdates,
  addRadarUpdate,
  isSeason,
  isShow,
  readRadarState,
  removeRadarFromState,
  resetRadarState,
  writeRadarState,
} from '../storage/radarStateRepository'
import { synchronizeBadgeFromState } from './badge'
import type { RadarCommand, RadarCommandResult } from './commands'
import { dismissLegacyMigration, migrateLegacyRadars } from './migrateLegacy'

const MAX_CONCURRENT_REFRESHES = 3
let mutationTail = Promise.resolve<void>(undefined)

function enqueueMutation<T>(operation: () => Promise<T>): Promise<T> {
  const run = mutationTail.then(operation, operation)
  mutationTail = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

async function bestEffortBadge(
  store: RadarStateStore,
  highlightNewUpdate = false,
): Promise<void> {
  try {
    await synchronizeBadgeFromState(store, highlightNewUpdate)
  } catch (error) {
    console.error('[Radar] Badge synchronization failed.', error)
  }
}

function errorFor(error: unknown, occurredAt: string): RadarCheckError {
  if (error instanceof TvmazeError) return error.toRadarCheckError(occurredAt)
  return {
    code: 'UNKNOWN',
    message: error instanceof Error ? error.message : 'Refresh failed.',
    occurredAt,
  }
}

type PreparedRefresh = {
  radarId: RadarId
  checkedAt: string
  today: string
  discovery?: DiscoverySnapshot
  error?: unknown
  forced: boolean
}

async function prepareRefresh(
  record: RadarRecord,
  radarId: RadarId,
  forced: boolean,
): Promise<PreparedRefresh> {
  const checkedOn = new Date()
  const checkedAt = checkedOn.toISOString()
  const today = localCalendarDate(checkedOn)
  try {
    const discovery = await tvmazeClient.getDiscoverySnapshot(
      record.show.providerId,
      today,
      checkedAt,
    )
    return { radarId, checkedAt, today, discovery, forced }
  } catch (error) {
    return { radarId, checkedAt, today, error, forced }
  }
}

async function commitRefresh(
  store: RadarStateStore,
  prepared: PreparedRefresh,
): Promise<RadarStateStore> {
  const previous = store.radars[prepared.radarId]
  if (!previous) return store
  let next: RadarStateStore
  if (prepared.discovery) {
    const { record, event } = updateRadarFromDiscovery(
      previous,
      prepared.discovery,
      prepared.today,
    )
    next = addRadarUpdate(store, prepared.radarId, record, event)
  } else {
    const retryRegularly =
      prepared.forced &&
      previous.schemaVersion === 4 &&
      previous.state === 'PAUSED' &&
      previous.nextScheduledCheckAt > prepared.checkedAt
    next = addRadarUpdate(
      store,
      prepared.radarId,
      retryRegularly
        ? {
            ...previous,
            state: 'WAITING_FOR_SEASON',
            nextScheduledCheckAt: undefined,
            revision: previous.revision + 1,
            lastError: errorFor(prepared.error, prepared.checkedAt),
          }
        : {
            ...previous,
            revision: previous.revision + 1,
            lastError: errorFor(prepared.error, prepared.checkedAt),
          },
    )
  }
  await writeRadarState(next)
  const updateId = `${prepared.radarId}:${next.radars[prepared.radarId].revision}`
  await bestEffortBadge(
    next,
    updateId in next.updates && !(updateId in store.updates),
  )
  return next
}

async function forEachWithConcurrency<T>(
  values: T[],
  limit: number,
  operation: (value: T) => Promise<void>,
): Promise<void> {
  let nextIndex = 0
  async function worker(): Promise<void> {
    while (nextIndex < values.length) {
      const index = nextIndex++
      await operation(values[index])
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, values.length) }, () => worker()),
  )
}

async function refreshAll(forced = false): Promise<void> {
  let store = await readRadarState()
  const now = new Date().toISOString()
  const entries = (
    Object.entries(store.radars) as Array<[RadarId, RadarRecord]>
  ).filter(
    ([, record]) =>
      forced ||
      record.schemaVersion !== 4 ||
      record.state !== 'PAUSED' ||
      record.nextScheduledCheckAt <= now,
  )
  let commitTail = Promise.resolve()
  await forEachWithConcurrency(
    entries,
    MAX_CONCURRENT_REFRESHES,
    async ([id, record]) => {
      const prepared = await prepareRefresh(record, id, forced)
      const commit = commitTail.then(async () => {
        try {
          store = await commitRefresh(store, prepared)
        } catch (error) {
          console.error(`[Radar] ${id}: refresh commit failed.`, error)
        }
      })
      commitTail = commit
      await commit
    },
  )
}

function isDiscoverySeason(value: unknown): boolean {
  return (
    isSeason(value) &&
    (value.premiereDate === null || isIsoCalendarDate(value.premiereDate)) &&
    (value.endDate === null || isIsoCalendarDate(value.endDate)) &&
    (value.episodeOrder === null || Number.isFinite(value.episodeOrder))
  )
}

function isDiscovery(value: unknown): value is DiscoverySnapshot {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return false
  const candidate = value as Record<string, unknown>
  return (
    isShow(candidate.show) &&
    /^\d+$/.test(candidate.show.providerId) &&
    Array.isArray(candidate.seasons) &&
    candidate.seasons.every(isDiscoverySeason) &&
    (candidate.nextSeason === undefined ||
      isDiscoverySeason(candidate.nextSeason)) &&
    (candidate.lastStartedSeason === undefined ||
      isDiscoverySeason(candidate.lastStartedSeason)) &&
    typeof candidate.state === 'string' &&
    [
      'WAITING_FOR_SEASON',
      'SEASON_LISTED_DATE_TBA',
      'DATE_FOUND',
      'PREMIERED',
      'ARCHIVED',
    ].includes(candidate.state) &&
    typeof candidate.checkedAt === 'string' &&
    Number.isFinite(Date.parse(candidate.checkedAt))
  )
}

function isCommand(value: unknown): value is RadarCommand {
  if (typeof value !== 'object' || value === null || !('type' in value))
    return false
  const command = value as Partial<RadarCommand>
  if (command.type === 'REFRESH_RADARS' || command.type === 'RESET_RADAR_STATE')
    return true
  if (command.type === 'ADD_RADAR') return isDiscovery(command.discovery)
  if (command.type === 'ACKNOWLEDGE_UPDATES') {
    return (
      Array.isArray(command.eventIds) &&
      command.eventIds.every((id) => typeof id === 'string')
    )
  }
  if (command.type === 'DISMISS_LEGACY_MIGRATION') {
    return (
      typeof command.legacyId === 'number' &&
      Number.isInteger(command.legacyId) &&
      command.legacyId >= 0
    )
  }
  return (
    command.type === 'REMOVE_RADAR' &&
    typeof command.radarId === 'string' &&
    command.radarId.startsWith('tvmaze:') &&
    Number.isInteger(command.expectedRevision)
  )
}

async function executeCommand(
  command: RadarCommand,
): Promise<RadarCommandResult> {
  if (command.type === 'REFRESH_RADARS') {
    await refreshAll(true)
    return { ok: true }
  }
  if (command.type === 'DISMISS_LEGACY_MIGRATION') {
    await dismissLegacyMigration(command.legacyId)
    return { ok: true }
  }
  if (command.type === 'RESET_RADAR_STATE') {
    await resetRadarState()
    await bestEffortBadge({ schemaVersion: 1, radars: {}, updates: {} })
    return { ok: true }
  }

  let store = await readRadarState()
  if (command.type === 'ACKNOWLEDGE_UPDATES') {
    const next = acknowledgeRadarUpdates(
      store,
      command.eventIds,
      new Date().toISOString(),
    )
    await writeRadarState(next)
    await bestEffortBadge(next)
    return { ok: true }
  }
  if (command.type === 'ADD_RADAR') {
    const id: RadarId = `tvmaze:${command.discovery.show.providerId}`
    if (store.radars[id]) return { ok: true, radar: store.radars[id] }
    if (
      command.discovery.state === 'ARCHIVED' &&
      !command.discovery.nextSeason
    ) {
      return {
        ok: false,
        code: 'INVALID',
        message: 'Ended — no future season listed.',
      }
    }
    const record = createRadarBaseline(
      command.discovery,
      localCalendarDate(new Date(command.discovery.checkedAt)),
    )
    if (hasReachedRadarLimit(Object.keys(store.radars).length)) {
      return {
        ok: false,
        code: 'LIMIT_REACHED',
        message:
          'You can track up to 5 shows. Remove one from Tracked to add another.',
      }
    }
    store = addRadarUpdate(store, id, record)
    await writeRadarState(store)
    return { ok: true, radar: record }
  }

  const existing = store.radars[command.radarId]
  if (!existing) return { ok: true }
  if (existing.revision !== command.expectedRevision) {
    return {
      ok: false,
      code: 'STALE',
      message: 'This Radar changed. Reload and try again.',
    }
  }
  store = removeRadarFromState(store, command.radarId)
  await writeRadarState(store)
  await bestEffortBadge(store)
  return { ok: true }
}

export function handleRadarCommand(
  value: unknown,
): Promise<RadarCommandResult> {
  if (!isCommand(value))
    return Promise.resolve({
      ok: false,
      code: 'INVALID',
      message: 'Invalid Radar command.',
    })
  return enqueueMutation(() => executeCommand(value)).catch(
    (error: unknown) => ({
      ok: false,
      code: 'FAILED',
      message: error instanceof Error ? error.message : 'Command failed.',
    }),
  )
}

export function handleCheckShowAlarm(): Promise<void> {
  return enqueueMutation(() => refreshAll(false))
}

export function handleStartup(): Promise<void> {
  return enqueueMutation(async () => {
    await migrateLegacyRadars()
    await refreshAll(false)
    await bestEffortBadge(await readRadarState())
  })
}
