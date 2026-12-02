export type LegacyMigrationReview = {
  legacyId: number
  title: string
  reason: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readStorage(keys: string[]): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get(keys, (items) => {
      const error = chrome.runtime.lastError
      if (error) reject(new Error(error.message))
      else resolve(items)
    })
  })
}

export async function listLegacyMigrationReviews(): Promise<
  LegacyMigrationReview[]
> {
  const items = await readStorage(['trackedShows', 'legacyMigrationV2'])
  const legacy = Array.isArray(items.trackedShows) ? items.trackedShows : []
  const progress = isRecord(items.legacyMigrationV2)
    ? items.legacyMigrationV2
    : {}
  const reviews: LegacyMigrationReview[] = []
  for (const value of legacy) {
    if (
      !isRecord(value) ||
      typeof value.id !== 'number' ||
      typeof value.name !== 'string'
    )
      continue
    const status = progress[String(value.id)]
    if (isRecord(status) && status.status === 'migrated') continue
    reviews.push({
      legacyId: value.id,
      title: value.name,
      reason:
        isRecord(status) &&
        status.status === 'needsReview' &&
        typeof status.reason === 'string'
          ? status.reason
          : 'Migration is pending and will retry during a scheduled check.',
    })
  }
  return reviews
}
