import { createRadarBaseline, localCalendarDate, radarIdFor } from '../domain'
import { tvmazeClient, type TvmazeClient } from '../providers/tvmaze'
import {
  addRadarUpdate,
  readRadarState,
  writeRadarState,
} from '../storage/radarStateRepository'

const LEGACY_KEY = 'trackedShows'
export const MIGRATION_KEY = 'legacyMigrationV2'

type LegacyShow = { id: number; name: string }
type MigrationStatus = { status: 'migrated' | 'needsReview'; reason?: string }
type MigrationMap = Record<string, MigrationStatus>

function isLegacyShow(value: unknown): value is LegacyShow {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as LegacyShow).id === 'number' &&
    typeof (value as LegacyShow).name === 'string'
  )
}

function storageGet(keys: string[]): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get(keys, (items) => {
      const error = chrome.runtime.lastError
      if (error) reject(new Error(error.message))
      else resolve(items)
    })
  })
}

function storageSet(items: Record<string, unknown>): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set(items, () => {
      const error = chrome.runtime.lastError
      if (error) reject(new Error(error.message))
      else resolve()
    })
  })
}

function migrationMap(value: unknown): MigrationMap {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return {}
  const result: MigrationMap = {}
  for (const [key, item] of Object.entries(value)) {
    if (typeof item !== 'object' || item === null) continue
    const status = (item as MigrationStatus).status
    if (status === 'migrated' || status === 'needsReview') {
      result[key] = item as MigrationStatus
    }
  }
  return result
}

export async function migrateLegacyRadars(
  client: Pick<
    TvmazeClient,
    'searchShows' | 'getDiscoverySnapshot'
  > = tvmazeClient,
): Promise<void> {
  const stored = await storageGet([LEGACY_KEY, MIGRATION_KEY])
  const legacy = Array.isArray(stored[LEGACY_KEY])
    ? stored[LEGACY_KEY].filter(isLegacyShow)
    : []
  const progress = migrationMap(stored[MIGRATION_KEY])
  if (legacy.length === 0) return

  let radarState = await readRadarState()
  for (const item of legacy) {
    const legacyId = String(item.id)
    if (progress[legacyId]) continue

    try {
      const matches = (await client.searchShows(item.name)).filter(
        (show) =>
          show.title.localeCompare(item.name, undefined, {
            sensitivity: 'accent',
          }) === 0,
      )
      if (matches.length !== 1) {
        progress[legacyId] = {
          status: 'needsReview',
          reason:
            matches.length === 0
              ? 'No exact TVmaze title match.'
              : 'Multiple exact TVmaze title matches.',
        }
        await storageSet({ [MIGRATION_KEY]: progress })
        continue
      }

      const checkedOn = new Date()
      const checkedAt = checkedOn.toISOString()
      const today = localCalendarDate(checkedOn)
      const discovery = await client.getDiscoverySnapshot(
        matches[0].providerId,
        today,
        checkedAt,
      )
      discovery.show.externalIds.tmdb = item.id
      const record = createRadarBaseline(discovery, today)
      const radarId = radarIdFor(record)
      if (!radarState.radars[radarId]) {
        radarState = addRadarUpdate(radarState, radarId, record)
        await writeRadarState(radarState)
      }
      progress[legacyId] = { status: 'migrated' }
      await storageSet({ [MIGRATION_KEY]: progress })
    } catch (error) {
      console.error(`[Migration] ${item.name}: deferred`, error)
    }
  }
}

export async function dismissLegacyMigration(legacyId: number): Promise<void> {
  const stored = await storageGet([LEGACY_KEY, MIGRATION_KEY])
  const legacy = Array.isArray(stored[LEGACY_KEY])
    ? stored[LEGACY_KEY].filter(isLegacyShow)
    : []
  const progress = migrationMap(stored[MIGRATION_KEY])

  delete progress[String(legacyId)]
  await storageSet({
    [LEGACY_KEY]: legacy.filter((item) => item.id !== legacyId),
    [MIGRATION_KEY]: progress,
  })
}
