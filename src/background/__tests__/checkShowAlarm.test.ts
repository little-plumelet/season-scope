import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  createRadarBaseline,
  discoverNextSeason,
  type DiscoverySnapshot,
  type RadarSeason,
  type RadarShow,
} from '../../domain'
import { tvmazeClient } from '../../providers/tvmaze'
import {
  RADAR_STATE_KEY,
  readRadarState,
} from '../../storage/radarStateRepository'
import {
  forceActionError,
  getActionStateCalls,
  installChromeMock,
  resetChromeMock,
  seedStore,
} from '../../test/chrome.mock'

const checkedAt = '2026-11-24T12:00:00.000Z'
const show = (providerId: string): RadarShow => ({
  provider: 'tvmaze',
  providerId,
  title: `Show ${providerId}`,
  status: 'running',
  externalIds: {},
})
const season = (number: number, premiereDate: string | null): RadarSeason => ({
  providerSeasonId: `season-${number}`,
  number,
  premiereDate,
  endDate: null,
  episodeOrder: null,
})
const discovery = (providerId: string, seasons: RadarSeason[]) =>
  discoverNextSeason(show(providerId), seasons, '2026-11-24', checkedAt)
const baseline = (providerId: string, date: string | null) =>
  createRadarBaseline(
    discovery(providerId, [season(1, '2020-01-01'), season(2, date)]),
  )

function seedRadars(records: ReturnType<typeof baseline>[]) {
  seedStore({
    [RADAR_STATE_KEY]: {
      schemaVersion: 1,
      radars: Object.fromEntries(
        records.map((record) => [`tvmaze:${record.show.providerId}`, record]),
      ),
      updates: {},
    },
  })
}

beforeEach(() => {
  installChromeMock()
  vi.useFakeTimers()
  vi.setSystemTime(new Date(checkedAt))
})
afterEach(async () => {
  await vi.runOnlyPendingTimersAsync()
  vi.restoreAllMocks()
  vi.useRealTimers()
  resetChromeMock()
})

describe('background aggregate refresh', () => {
  it.each([
    ['DATE_FOUND', null, '2027-01-15'],
    ['DATE_CHANGED', '2027-01-15', '2027-02-07'],
    ['DATE_WITHDRAWN', '2027-01-15', null],
  ] as const)(
    'commits %s with its Radar snapshot and updates the badge',
    async (type, before, after) => {
      seedRadars([baseline('1', before)])
      vi.spyOn(tvmazeClient, 'getDiscoverySnapshot').mockResolvedValue(
        discovery('1', [season(1, '2020-01-01'), season(2, after)]),
      )
      const { handleCheckShowAlarm } = await import('../checkShowAlarm')
      await handleCheckShowAlarm()
      const state = await readRadarState()
      expect(state.radars['tvmaze:1'].targetSeason?.premiereDate ?? null).toBe(
        after,
      )
      expect(state.updates['tvmaze:1:2'].event.type).toBe(type)
      expect(getActionStateCalls().badgeText.at(-1)).toBe('1')
      await vi.advanceTimersByTimeAsync(999)
      expect(getActionStateCalls().badgeColor).toEqual(['#ffe0a6'])

      await vi.advanceTimersByTimeAsync(1)
      expect(getActionStateCalls().badgeColor).toEqual(['#ffe0a6', '#f2a63b'])

      await handleCheckShowAlarm()
      expect(getActionStateCalls().badgeColor.at(-1)).toBe('#f2a63b')
      expect(Object.keys((await readRadarState()).updates)).toEqual([
        'tvmaze:1:2',
      ])
    },
  )

  it('keeps the baseline and identical snapshots silent', async () => {
    seedRadars([baseline('1', '2027-01-15')])
    vi.spyOn(tvmazeClient, 'getDiscoverySnapshot').mockResolvedValue(
      discovery('1', [season(1, '2020-01-01'), season(2, '2027-01-15')]),
    )
    const { handleCheckShowAlarm } = await import('../checkShowAlarm')
    await handleCheckShowAlarm()
    expect((await readRadarState()).updates).toEqual({})
  })

  it('adds three quiet baselines and badges only post-baseline premiere dates', async () => {
    const started = season(1, '2020-01-01')
    const exactDate = '2027-01-15'
    const { handleRadarCommand, handleCheckShowAlarm } =
      await import('../checkShowAlarm')

    for (const initial of [
      discovery('1', [started, season(2, exactDate)]),
      discovery('2', [started, season(2, null)]),
      discovery('3', [started]),
    ]) {
      await expect(
        handleRadarCommand({ type: 'ADD_RADAR', discovery: initial }),
      ).resolves.toMatchObject({ ok: true })
    }
    expect((await readRadarState()).updates).toEqual({})
    expect(getActionStateCalls().badgeText).toEqual([])

    const snapshots = new Map([
      ['1', discovery('1', [started, season(2, exactDate)])],
      ['2', discovery('2', [started, season(2, '2026-11-23')])],
      ['3', discovery('3', [started, season(2, exactDate)])],
    ])
    vi.spyOn(tvmazeClient, 'getDiscoverySnapshot').mockImplementation(
      (providerId) => {
        const snapshot = snapshots.get(providerId)
        if (!snapshot)
          return Promise.reject(new Error(`Unexpected provider: ${providerId}`))
        return Promise.resolve(snapshot)
      },
    )
    await handleCheckShowAlarm()

    const state = await readRadarState()
    expect(state.radars['tvmaze:2'].state).toBe('WAITING_FOR_SEASON')
    expect(state.radars['tvmaze:3'].targetSeasonNumber).toBe(2)
    expect(Object.keys(state.updates).sort()).toEqual([
      'tvmaze:2:2',
      'tvmaze:3:2',
    ])
    expect(state.updates['tvmaze:2:2'].event).toMatchObject({
      type: 'DATE_FOUND',
      premiereDate: '2026-11-23',
    })
    expect(state.updates['tvmaze:3:2'].event).toMatchObject({
      type: 'DATE_FOUND',
      premiereDate: exactDate,
    })
    expect(getActionStateCalls().badgeText.at(-1)).toBe('2')
  })

  it('persists provider results even when the badge API fails', async () => {
    seedRadars([baseline('1', null)])
    forceActionError('action unavailable')
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(tvmazeClient, 'getDiscoverySnapshot').mockResolvedValue(
      discovery('1', [season(1, '2020-01-01'), season(2, '2027-01-15')]),
    )
    const { handleCheckShowAlarm } = await import('../checkShowAlarm')
    await handleCheckShowAlarm()
    expect((await readRadarState()).updates).toHaveProperty('tvmaze:1:2')
  })

  it('serializes refresh and exact-ID acknowledgement without hiding a later event', async () => {
    seedRadars([baseline('1', null)])
    vi.spyOn(tvmazeClient, 'getDiscoverySnapshot')
      .mockResolvedValueOnce(
        discovery('1', [season(1, '2020-01-01'), season(2, '2027-01-15')]),
      )
      .mockResolvedValueOnce(
        discovery('1', [season(1, '2020-01-01'), season(2, '2027-02-07')]),
      )
    const { handleCheckShowAlarm, handleRadarCommand } =
      await import('../checkShowAlarm')
    await handleCheckShowAlarm()
    await Promise.all([
      handleRadarCommand({
        type: 'ACKNOWLEDGE_UPDATES',
        eventIds: ['tvmaze:1:2'],
      }),
      handleCheckShowAlarm(),
    ])
    const state = await readRadarState()
    expect(state.updates['tvmaze:1:2'].seenAt).toBeDefined()
    expect(state.updates['tvmaze:1:3'].seenAt).toBeUndefined()
    expect(getActionStateCalls().badgeColor).toEqual([
      '#ffe0a6',
      '#f2a63b',
      '#ffe0a6',
    ])
  })

  it('queues acknowledgement and removal during refresh without losing unseen events', async () => {
    seedRadars([baseline('1', null), baseline('2', null)])
    const snapshot = (id: string, date: string) =>
      discovery(id, [season(1, '2020-01-01'), season(2, date)])
    const fetch = vi
      .spyOn(tvmazeClient, 'getDiscoverySnapshot')
      .mockImplementation((id) => Promise.resolve(snapshot(id, '2027-01-15')))
    const { handleCheckShowAlarm, handleRadarCommand } =
      await import('../checkShowAlarm')
    await handleCheckShowAlarm()
    expect(getActionStateCalls().badgeText.at(-1)).toBe('2')

    let finishRefresh: (value: DiscoverySnapshot) => void = () => undefined
    const delayed = new Promise<DiscoverySnapshot>((resolve) => {
      finishRefresh = resolve
    })
    let notifyStarted: () => void = () => undefined
    const started = new Promise<void>((resolve) => {
      notifyStarted = resolve
    })
    fetch.mockImplementation(async (id) => {
      if (id === '2') return snapshot(id, '2027-01-15')
      notifyStarted()
      return delayed
    })

    const refresh = handleCheckShowAlarm()
    await started
    const acknowledge = handleRadarCommand({
      type: 'ACKNOWLEDGE_UPDATES',
      eventIds: ['tvmaze:1:2'],
    })
    const staleRemove = handleRadarCommand({
      type: 'REMOVE_RADAR',
      radarId: 'tvmaze:2',
      expectedRevision: 2,
    })
    finishRefresh(snapshot('1', '2027-02-07'))

    await refresh
    await expect(acknowledge).resolves.toEqual({ ok: true })
    await expect(staleRemove).resolves.toMatchObject({
      ok: false,
      code: 'STALE',
    })
    const refreshed = await readRadarState()
    await expect(
      handleRadarCommand({
        type: 'REMOVE_RADAR',
        radarId: 'tvmaze:2',
        expectedRevision: refreshed.radars['tvmaze:2'].revision,
      }),
    ).resolves.toEqual({ ok: true })

    const state = await readRadarState()
    expect(Object.keys(state.radars)).toEqual(['tvmaze:1'])
    expect(Object.keys(state.updates)).toEqual(['tvmaze:1:2', 'tvmaze:1:3'])
    expect(state.updates['tvmaze:1:2'].seenAt).toBeDefined()
    expect(state.updates['tvmaze:1:3'].seenAt).toBeUndefined()
    expect(getActionStateCalls().badgeText.at(-1)).toBe('1')
  })

  it('fails closed on corrupt canonical state', async () => {
    seedStore({ [RADAR_STATE_KEY]: { broken: true } })
    const fetch = vi.spyOn(tvmazeClient, 'getDiscoverySnapshot')
    const { handleRadarCommand } = await import('../checkShowAlarm')
    await expect(
      handleRadarCommand({ type: 'REFRESH_RADARS' }),
    ).resolves.toMatchObject({ ok: false, code: 'FAILED' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('skips a paused Radar until due but refreshes it manually', async () => {
    const paused = createRadarBaseline(
      discoverNextSeason(
        { ...show('1'), status: 'ended' },
        [season(1, '2020-01-01')],
        '2026-11-24',
        checkedAt,
      ),
      '2026-11-24',
    )
    seedRadars([paused])
    const fetch = vi
      .spyOn(tvmazeClient, 'getDiscoverySnapshot')
      .mockResolvedValue(discovery('1', [season(1, '2020-01-01')]))
    const { handleCheckShowAlarm, handleRadarCommand } =
      await import('../checkShowAlarm')

    await handleCheckShowAlarm()
    expect(fetch).not.toHaveBeenCalled()

    await expect(
      handleRadarCommand({ type: 'REFRESH_RADARS' }),
    ).resolves.toEqual({ ok: true })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect((await readRadarState()).radars['tvmaze:1'].state).toBe(
      'WAITING_FOR_SEASON',
    )
  })

  it('includes a paused Radar in the first regular check after it is due', async () => {
    const paused = createRadarBaseline(
      discoverNextSeason(
        { ...show('1'), status: 'ended' },
        [season(1, '2020-01-01')],
        '2026-11-24',
        checkedAt,
      ),
      '2026-11-24',
    )
    seedRadars([paused])
    vi.setSystemTime(new Date('2026-12-25T12:00:00.000Z'))
    const fetch = vi
      .spyOn(tvmazeClient, 'getDiscoverySnapshot')
      .mockResolvedValue(
        discoverNextSeason(
          { ...show('1'), status: 'ended' },
          [season(1, '2020-01-01')],
          '2026-12-25',
          '2026-12-25T12:00:00.000Z',
        ),
      )
    const { handleCheckShowAlarm } = await import('../checkShowAlarm')

    await handleCheckShowAlarm()
    expect(fetch).toHaveBeenCalledTimes(1)
    const record = (await readRadarState()).radars['tvmaze:1']
    expect(record.state).toBe('PAUSED')
  })

  it('retries a failed early manual check on the regular schedule', async () => {
    const paused = createRadarBaseline(
      discoverNextSeason(
        { ...show('1'), status: 'ended' },
        [season(1, '2020-01-01')],
        '2026-11-24',
        checkedAt,
      ),
      '2026-11-24',
    )
    seedRadars([paused])
    vi.spyOn(tvmazeClient, 'getDiscoverySnapshot').mockRejectedValue(
      new Error('offline'),
    )
    const { handleRadarCommand } = await import('../checkShowAlarm')

    await handleRadarCommand({ type: 'REFRESH_RADARS' })
    const record = (await readRadarState()).radars['tvmaze:1']
    expect(record.state).toBe('WAITING_FOR_SEASON')
    expect(record.lastError?.message).toBe('offline')
    expect(record.checkedAt).toBe(checkedAt)
    expect(
      record.schemaVersion === 4 ? record.lastSuccessfulCheckDate : undefined,
    ).toBe('2026-11-24')
  })

  it('resumes a paused ended show when a later season appears', async () => {
    const paused = createRadarBaseline(
      discoverNextSeason(
        { ...show('1'), status: 'ended' },
        [season(3, '2020-01-01')],
        '2026-11-24',
        checkedAt,
      ),
      '2026-11-24',
    )
    seedRadars([paused])
    vi.spyOn(tvmazeClient, 'getDiscoverySnapshot').mockResolvedValue(
      discoverNextSeason(
        { ...show('1'), status: 'ended' },
        [season(3, '2020-01-01'), season(4, null)],
        '2026-11-24',
        checkedAt,
      ),
    )
    const { handleRadarCommand } = await import('../checkShowAlarm')

    await handleRadarCommand({ type: 'REFRESH_RADARS' })
    const record = (await readRadarState()).radars['tvmaze:1']
    expect(record).toMatchObject({
      targetSeasonNumber: 4,
      state: 'SEASON_LISTED_DATE_TBA',
    })
    expect(
      record.schemaVersion === 4 ? record.nextScheduledCheckAt : undefined,
    ).toBeUndefined()
  })

  it('records only the higher-season event from one catch-up refresh', async () => {
    const initial = createRadarBaseline(
      discoverNextSeason(
        show('1'),
        [season(3, '2026-11-01')],
        '2026-11-02',
        '2026-11-02T12:00:00.000Z',
      ),
      '2026-11-02',
    )
    seedRadars([initial])
    vi.spyOn(tvmazeClient, 'getDiscoverySnapshot').mockResolvedValue(
      discoverNextSeason(
        show('1'),
        [
          season(3, '2026-11-01'),
          season(4, '2026-11-10'),
          season(5, '2027-02-01'),
        ],
        '2026-11-24',
        checkedAt,
      ),
    )
    const { handleCheckShowAlarm } = await import('../checkShowAlarm')

    await handleCheckShowAlarm()
    const state = await readRadarState()
    expect(Object.values(state.updates)).toHaveLength(1)
    expect(Object.values(state.updates)[0].event).toMatchObject({
      type: 'DATE_FOUND',
      targetSeasonNumber: 5,
    })
  })
})
