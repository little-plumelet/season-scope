import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { discoverNextSeason } from '../../domain'
import { readRadarState } from '../../storage/radarStateRepository'
import {
  getStoreSnapshot,
  installChromeMock,
  resetChromeMock,
  seedStore,
} from '../../test/chrome.mock'

function discovery(providerId: string) {
  return discoverNextSeason(
    {
      provider: 'tvmaze',
      providerId,
      title: `Show ${providerId}`,
      status: 'running',
      externalIds: {},
    },
    [
      {
        providerSeasonId: `${providerId}-2`,
        number: 2,
        premiereDate: null,
        endDate: null,
        episodeOrder: null,
      },
    ],
    '2026-11-11',
    '2026-11-11T12:00:00.000Z',
  )
}

beforeEach(installChromeMock)
afterEach(() => {
  resetChromeMock()
  vi.unstubAllEnvs()
})

describe('serialized Radar commands', () => {
  it('rejects malformed discovery data before touching storage', async () => {
    const { handleRadarCommand } = await import('../checkShowAlarm')
    const original = getStoreSnapshot()
    const valid = discovery('1')
    for (const invalid of [
      { ...valid, show: { ...valid.show, title: null } },
      { ...valid, seasons: [null] },
      {
        ...valid,
        nextSeason: { ...valid.nextSeason, premiereDate: '2026-02-30' },
      },
      { ...valid, state: 'UNKNOWN' },
      { ...valid, checkedAt: 'yesterday' },
    ]) {
      await expect(
        handleRadarCommand({ type: 'ADD_RADAR', discovery: invalid }),
      ).resolves.toMatchObject({ ok: false, code: 'INVALID' })
    }
    expect(getStoreSnapshot()).toEqual(original)
  })

  it('prevents duplicate Radars', async () => {
    const { handleRadarCommand } = await import('../checkShowAlarm')
    await handleRadarCommand({ type: 'ADD_RADAR', discovery: discovery('1') })
    await handleRadarCommand({ type: 'ADD_RADAR', discovery: discovery('1') })
    expect(Object.keys((await readRadarState()).radars)).toEqual(['tvmaze:1'])
  })

  it('rejects a stale remove revision', async () => {
    const { handleRadarCommand } = await import('../checkShowAlarm')
    await handleRadarCommand({ type: 'ADD_RADAR', discovery: discovery('1') })
    await expect(
      handleRadarCommand({
        type: 'REMOVE_RADAR',
        radarId: 'tvmaze:1',
        expectedRevision: 99,
      }),
    ).resolves.toMatchObject({ ok: false, code: 'STALE' })
    expect((await readRadarState()).radars).toHaveProperty('tvmaze:1')
  })

  it('serializes overlapping additions without losing either Radar', async () => {
    const { handleRadarCommand } = await import('../checkShowAlarm')
    await Promise.all([
      handleRadarCommand({ type: 'ADD_RADAR', discovery: discovery('1') }),
      handleRadarCommand({ type: 'ADD_RADAR', discovery: discovery('2') }),
    ])
    expect(Object.keys((await readRadarState()).radars).sort()).toEqual([
      'tvmaze:1',
      'tvmaze:2',
    ])
  })

  it('enforces the five-Radar limit without rejecting a duplicate', async () => {
    vi.stubEnv('MODE', 'production')
    const { handleRadarCommand } = await import('../checkShowAlarm')
    for (let index = 1; index <= 5; index += 1) {
      await handleRadarCommand({
        type: 'ADD_RADAR',
        discovery: discovery(String(index)),
      })
    }
    await expect(
      handleRadarCommand({ type: 'ADD_RADAR', discovery: discovery('6') }),
    ).resolves.toMatchObject({ ok: false, code: 'LIMIT_REACHED' })
    await expect(
      handleRadarCommand({ type: 'ADD_RADAR', discovery: discovery('1') }),
    ).resolves.toMatchObject({ ok: true })
    expect(Object.keys((await readRadarState()).radars)).toHaveLength(5)
  })

  it('allows more than five Radars in QA mode', async () => {
    vi.stubEnv('MODE', 'qa')
    const { handleRadarCommand } = await import('../checkShowAlarm')

    for (let index = 1; index <= 7; index += 1) {
      await expect(
        handleRadarCommand({
          type: 'ADD_RADAR',
          discovery: discovery(String(index)),
        }),
      ).resolves.toMatchObject({ ok: true })
    }
    expect(Object.keys((await readRadarState()).radars)).toHaveLength(7)
  })

  it('rejects a new ended show but returns an existing paused Radar', async () => {
    vi.stubEnv('MODE', 'production')
    const ended = discoverNextSeason(
      { ...discovery('1').show, status: 'ended' },
      [
        {
          providerSeasonId: '1-1',
          number: 1,
          premiereDate: '2020-01-01',
          endDate: '2020-02-01',
          episodeOrder: null,
        },
      ],
      '2026-11-11',
      '2026-11-11T12:00:00.000Z',
    )
    const { handleRadarCommand } = await import('../checkShowAlarm')
    await expect(
      handleRadarCommand({ type: 'ADD_RADAR', discovery: ended }),
    ).resolves.toMatchObject({ ok: false, code: 'INVALID' })

    const radars = Object.fromEntries(
      Array.from({ length: 5 }, (_, index) => {
        const providerId = String(index + 1)
        return [
          `tvmaze:${providerId}`,
          index === 0
            ? {
                schemaVersion: 4,
                revision: 2,
                show: ended.show,
                initialized: true,
                state: 'PAUSED',
                nextScheduledCheckAt: '2027-01-01T00:00:00.000Z',
              }
            : {
                schemaVersion: 4,
                revision: 1,
                show: discovery(providerId).show,
                initialized: true,
                state: 'WAITING_FOR_SEASON',
              },
        ]
      }),
    )
    seedStore({
      radarStateV1: {
        schemaVersion: 1,
        radars,
        updates: {},
      },
    })
    await expect(
      handleRadarCommand({ type: 'ADD_RADAR', discovery: ended }),
    ).resolves.toMatchObject({
      ok: true,
      radar: { state: 'PAUSED' },
    })
  })

  it('allows an ended show when a future TBA season is listed', async () => {
    const value = discoverNextSeason(
      { ...discovery('7').show, status: 'ended' },
      [
        {
          providerSeasonId: '7-2',
          number: 2,
          premiereDate: null,
          endDate: null,
          episodeOrder: null,
        },
      ],
      '2026-11-11',
      '2026-11-11T12:00:00.000Z',
    )
    const { handleRadarCommand } = await import('../checkShowAlarm')
    await expect(
      handleRadarCommand({ type: 'ADD_RADAR', discovery: value }),
    ).resolves.toMatchObject({
      ok: true,
      radar: { state: 'SEASON_LISTED_DATE_TBA' },
    })
  })

  it('dismisses an unresolved legacy migration through the command queue', async () => {
    seedStore({
      trackedShows: [{ id: 42, name: 'Example', poster_path: null }],
      legacyMigrationV2: {
        '42': { status: 'needsReview', reason: 'No exact match.' },
      },
    })
    const { handleRadarCommand } = await import('../checkShowAlarm')

    await expect(
      handleRadarCommand({
        type: 'DISMISS_LEGACY_MIGRATION',
        legacyId: 42,
      }),
    ).resolves.toEqual({ ok: true })
    expect(getStoreSnapshot()).toMatchObject({
      trackedShows: [],
      legacyMigrationV2: {},
    })
  })
})
