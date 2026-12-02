import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { discoverNextSeason, type RadarShow } from '../../domain'
import {
  getStoreSnapshot,
  installChromeMock,
  resetChromeMock,
  seedStore,
} from '../../test/chrome.mock'
import { RADAR_STATE_KEY } from '../../storage/radarStateRepository'
import {
  dismissLegacyMigration,
  MIGRATION_KEY,
  migrateLegacyRadars,
} from '../migrateLegacy'

const match: RadarShow = {
  provider: 'tvmaze',
  providerId: '100',
  title: 'Example',
  status: 'running',
  externalIds: {},
}

function fakeClient(results: RadarShow[] = [match]) {
  return {
    searchShows: vi.fn().mockResolvedValue(results),
    getDiscoverySnapshot: vi.fn().mockResolvedValue(
      discoverNextSeason(
        match,
        [
          {
            providerSeasonId: '2',
            number: 2,
            premiereDate: '2027-01-01',
            endDate: null,
            episodeOrder: null,
          },
        ],
        '2026-11-11',
        '2026-11-11T12:00:00.000Z',
      ),
    ),
  }
}

beforeEach(() => {
  installChromeMock()
  seedStore({ trackedShows: [{ id: 42, name: 'Example', poster_path: null }] })
})
afterEach(resetChromeMock)

describe('legacy migration', () => {
  it('migrates one exact title match as a silent baseline and keeps TMDB ID', async () => {
    await migrateLegacyRadars(fakeClient())
    const stored = getStoreSnapshot()
    const state = stored[RADAR_STATE_KEY] as {
      radars: Record<string, Record<string, unknown>>
    }
    const radars = state.radars

    expect(radars['tvmaze:100']).toMatchObject({
      initialized: true,
      revision: 1,
      show: { externalIds: { tmdb: 42 } },
    })
    expect(stored[MIGRATION_KEY]).toEqual({ '42': { status: 'migrated' } })
  })

  it.each([
    [[], 'No exact TVmaze title match.'],
    [
      [match, { ...match, providerId: '101' }],
      'Multiple exact TVmaze title matches.',
    ],
  ] as const)(
    'requires review instead of guessing',
    async (results, reason) => {
      await migrateLegacyRadars(fakeClient([...results]))
      const stored = getStoreSnapshot()
      expect(stored[RADAR_STATE_KEY]).toBeUndefined()
      expect(stored[MIGRATION_KEY]).toEqual({
        '42': { status: 'needsReview', reason },
      })
    },
  )

  it('is idempotent after a completed migration', async () => {
    const client = fakeClient()
    await migrateLegacyRadars(client)
    await migrateLegacyRadars(client)
    expect(client.searchShows).toHaveBeenCalledTimes(1)
    expect(client.getDiscoverySnapshot).toHaveBeenCalledTimes(1)
  })

  it('resumes an interrupted provider lookup on the next run', async () => {
    const interrupted = fakeClient()
    interrupted.searchShows.mockRejectedValueOnce(new Error('offline'))
    await migrateLegacyRadars(interrupted)
    expect(getStoreSnapshot()[MIGRATION_KEY]).toBeUndefined()

    const resumed = fakeClient()
    await migrateLegacyRadars(resumed)
    expect(getStoreSnapshot()[MIGRATION_KEY]).toEqual({
      '42': { status: 'migrated' },
    })
  })

  it('dismisses a reviewed legacy entry without touching other entries', async () => {
    seedStore({
      trackedShows: [
        { id: 42, name: 'Example', poster_path: null },
        { id: 43, name: 'Other', poster_path: null },
      ],
      [MIGRATION_KEY]: {
        '42': { status: 'needsReview', reason: 'No exact match.' },
        '43': { status: 'migrated' },
      },
    })

    await dismissLegacyMigration(42)

    expect(getStoreSnapshot()).toMatchObject({
      trackedShows: [{ id: 43, name: 'Other', poster_path: null }],
      [MIGRATION_KEY]: { '43': { status: 'migrated' } },
    })
  })
})
