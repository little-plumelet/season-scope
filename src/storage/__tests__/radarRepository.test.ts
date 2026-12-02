import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  installChromeMock,
  resetChromeMock,
  seedStore,
} from '../../test/chrome.mock'
import { listLegacyMigrationReviews } from '../radarRepository'

beforeEach(installChromeMock)
afterEach(resetChromeMock)

describe('Radar repository', () => {
  it('joins unresolved migration status with the legacy show title', async () => {
    seedStore({
      trackedShows: [
        { id: 42, name: 'Example', poster_path: null },
        { id: 43, name: 'Migrated', poster_path: null },
      ],
      legacyMigrationV2: {
        '42': { status: 'needsReview', reason: 'Multiple exact matches.' },
        '43': { status: 'migrated' },
      },
    })

    await expect(listLegacyMigrationReviews()).resolves.toEqual([
      {
        legacyId: 42,
        title: 'Example',
        reason: 'Multiple exact matches.',
      },
    ])
  })

  it('keeps a deferred legacy migration visible', async () => {
    seedStore({
      trackedShows: [{ id: 42, name: 'Example', poster_path: null }],
    })

    await expect(listLegacyMigrationReviews()).resolves.toEqual([
      {
        legacyId: 42,
        title: 'Example',
        reason: 'Migration is pending and will retry during a scheduled check.',
      },
    ])
  })
})
