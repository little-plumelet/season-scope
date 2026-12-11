import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type {
  RadarRecordV4,
  RadarRecordV3,
  RadarStateStore,
  RadarUpdateItem,
} from '../../domain'
import {
  forceStorageError,
  getStoreSnapshot,
  installChromeMock,
  resetChromeMock,
  seedStore,
} from '../../test/chrome.mock'
import {
  RADAR_STATE_KEY,
  RadarStateCorruptError,
  acknowledgeRadarUpdates,
  addRadarUpdate,
  createEmptyRadarState,
  readRadarState,
  removeRadarFromState,
  retainUpdateHistory,
  writeRadarState,
} from '../radarStateRepository'

const radar = (providerId = '1', revision = 1): RadarRecordV3 => ({
  schemaVersion: 3,
  revision,
  show: {
    provider: 'tvmaze',
    providerId,
    title: `Show ${providerId}`,
    status: 'running',
    externalIds: {},
  },
  state: 'SEASON_LISTED_DATE_TBA',
  initialized: true,
})

const update = (
  radarId = 'tvmaze:1' as const,
  revision = 2,
  seenAt?: string,
): RadarUpdateItem => ({
  id: `${radarId}:${revision}`,
  radarId,
  radarRevision: revision,
  event: {
    type: 'DATE_FOUND',
    targetSeasonNumber: 2,
    premiereDate: '2027-01-15',
    occurredAt: `2026-11-${String(revision).padStart(2, '0')}T12:00:00.000Z`,
  },
  createdAt: `2026-11-${String(revision).padStart(2, '0')}T12:00:00.000Z`,
  ...(seenAt ? { seenAt } : {}),
})

beforeEach(installChromeMock)
afterEach(resetChromeMock)

describe('aggregate Radar state', () => {
  it('reads an empty store only when the canonical key is absent', async () => {
    await expect(readRadarState()).resolves.toEqual(createEmptyRadarState())
  })

  it.each([
    ['root', []],
    [
      'Radar',
      { schemaVersion: 1, radars: { 'tvmaze:1': { nope: true } }, updates: {} },
    ],
    [
      'update',
      {
        schemaVersion: 1,
        radars: { 'tvmaze:1': radar() },
        updates: { bad: { nope: true } },
      },
    ],
  ])('fails closed for a malformed %s', async (_label, value) => {
    seedStore({ [RADAR_STATE_KEY]: value })
    await expect(readRadarState()).rejects.toBeInstanceOf(
      RadarStateCorruptError,
    )
    expect(getStoreSnapshot()[RADAR_STATE_KEY]).toEqual(value)
  })

  it('stores a Radar snapshot and event in one aggregate write and deduplicates its stable ID', async () => {
    const nextRadar = radar('1', 2)
    const event = update().event
    const once = addRadarUpdate(
      createEmptyRadarState(),
      'tvmaze:1',
      nextRadar,
      event,
    )
    const twice = addRadarUpdate(once, 'tvmaze:1', nextRadar, event)
    await writeRadarState(twice)
    const stored = await readRadarState()
    expect(stored.radars['tvmaze:1']).toEqual(nextRadar)
    expect(Object.keys(stored.updates)).toEqual(['tvmaze:1:2'])
  })

  it('does not expose an uncommitted aggregate after a failed write', async () => {
    const initial: RadarStateStore = {
      schemaVersion: 1,
      radars: { 'tvmaze:1': radar() },
      updates: {},
    }
    seedStore({ [RADAR_STATE_KEY]: initial })
    forceStorageError('disk full')
    await expect(
      writeRadarState(
        addRadarUpdate(initial, 'tvmaze:1', radar('1', 2), update().event),
      ),
    ).rejects.toThrow('disk full')
    expect(getStoreSnapshot()[RADAR_STATE_KEY]).toEqual(initial)
  })

  it('acknowledges only exact unseen IDs and is stale-safe and idempotent', () => {
    const state: RadarStateStore = {
      schemaVersion: 1,
      radars: { 'tvmaze:1': radar('1', 3) },
      updates: { 'tvmaze:1:2': update(), 'tvmaze:1:3': update('tvmaze:1', 3) },
    }
    const acknowledged = acknowledgeRadarUpdates(
      state,
      ['tvmaze:1:2', 'missing'],
      '2026-11-24T12:00:00.000Z',
    )
    expect(acknowledged.updates['tvmaze:1:2'].seenAt).toBe(
      '2026-11-24T12:00:00.000Z',
    )
    expect(acknowledged.updates['tvmaze:1:3'].seenAt).toBeUndefined()
    expect(
      acknowledgeRadarUpdates(acknowledged, ['tvmaze:1:2'], 'later'),
    ).toEqual(acknowledged)
  })

  it('retains every unseen update and only the 20 newest seen updates', () => {
    const updates = Object.fromEntries(
      Array.from({ length: 24 }, (_, index) => {
        const revision = index + 2
        const item = update(
          'tvmaze:1',
          revision,
          revision === 25 ? undefined : '2026-11-24T12:00:00.000Z',
        )
        return [item.id, item]
      }),
    )
    const retained = retainUpdateHistory({
      schemaVersion: 1,
      radars: { 'tvmaze:1': radar('1', 25) },
      updates,
    })
    expect(
      Object.values(retained.updates).filter((item) => item.seenAt),
    ).toHaveLength(20)
    expect(retained.updates['tvmaze:1:25'].seenAt).toBeUndefined()
  })

  it('removes a Radar and all of its update history together', () => {
    const state: RadarStateStore = {
      schemaVersion: 1,
      radars: { 'tvmaze:1': radar('1', 2) },
      updates: { 'tvmaze:1:2': update() },
    }
    expect(removeRadarFromState(state, 'tvmaze:1')).toEqual(
      createEmptyRadarState(),
    )
  })

  it('reads mixed V3 and V4 records during migration', async () => {
    const v4: RadarRecordV4 = {
      schemaVersion: 4,
      revision: 2,
      show: radar('2').show,
      initialized: true,
      state: 'WAITING_FOR_SEASON',
      checkedAt: '2026-11-24T12:00:00.000Z',
      lastSuccessfulCheckDate: '2026-11-24',
      lastStartedSeason: {
        providerSeasonId: '2-1',
        number: 1,
        premiereDate: '2026-10-01',
        endDate: null,
        episodeOrder: null,
      },
    }
    const state: RadarStateStore = {
      schemaVersion: 1,
      radars: { 'tvmaze:1': radar(), 'tvmaze:2': v4 },
      updates: {},
    }
    seedStore({ [RADAR_STATE_KEY]: state })
    await expect(readRadarState()).resolves.toEqual(state)
  })

  it.each([
    {
      state: 'DATE_FOUND',
      targetSeasonNumber: 2,
      targetSeason: {
        providerSeasonId: '2',
        number: 3,
        premiereDate: '2027-01-01',
        endDate: null,
        episodeOrder: null,
      },
    },
    {
      state: 'SEASON_LISTED_DATE_TBA',
      targetSeasonNumber: 2,
      targetSeason: {
        providerSeasonId: '2',
        number: 2,
        premiereDate: '2027-01-01',
        endDate: null,
        episodeOrder: null,
      },
    },
    {
      state: 'PREMIERED',
      targetSeasonNumber: 2,
      targetSeason: {
        providerSeasonId: '2',
        number: 2,
        premiereDate: '2027-01-01',
        endDate: null,
        episodeOrder: null,
      },
    },
    { state: 'PAUSED' },
    {
      state: 'WAITING_FOR_SEASON',
      nextScheduledCheckAt: '2027-01-01T00:00:00.000Z',
    },
  ])('rejects incompatible V4 fields: %#', async (variant) => {
    const invalid = {
      schemaVersion: 4,
      revision: 1,
      show: radar().show,
      initialized: true,
      checkedAt: '2026-11-24T12:00:00.000Z',
      lastSuccessfulCheckDate: '2026-11-24',
      ...variant,
    }
    seedStore({
      [RADAR_STATE_KEY]: {
        schemaVersion: 1,
        radars: { 'tvmaze:1': invalid },
        updates: {},
      },
    })
    await expect(readRadarState()).rejects.toBeInstanceOf(
      RadarStateCorruptError,
    )
  })
})
