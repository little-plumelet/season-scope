import { describe, expect, it } from 'vitest'

import { discoverNextSeason } from '../discoverNextSeason'
import type { RadarSeason, RadarShow } from '../types'

const checkedAt = '2026-11-09T18:00:00.000Z'

const runningShow: RadarShow = {
  provider: 'tvmaze',
  providerId: '44933',
  title: 'Severance',
  premiered: '2022-02-18',
  status: 'running',
  externalIds: { imdb: 'tt11280740', tvdb: 371980 },
}

function season(number: number, premiereDate: string | null): RadarSeason {
  return {
    providerSeasonId: String(number),
    number,
    premiereDate,
    endDate: null,
    episodeOrder: null,
  }
}

describe('discoverNextSeason', () => {
  it('discovers Severance season 3 as date TBA', () => {
    const result = discoverNextSeason(
      runningShow,
      [season(1, '2022-02-18'), season(2, '2025-01-17'), season(3, null)],
      '2026-11-09',
      checkedAt,
    )

    expect(result.lastStartedSeason?.number).toBe(2)
    expect(result.nextSeason?.number).toBe(3)
    expect(result.state).toBe('SEASON_LISTED_DATE_TBA')
  })

  it('ignores season zero and sorts unsorted seasons', () => {
    const result = discoverNextSeason(
      runningShow,
      [
        season(3, '2027-02-01'),
        season(0, '2026-12-01'),
        season(2, '2025-01-17'),
      ],
      '2026-11-09',
      checkedAt,
    )

    expect(result.seasons.map(({ number }) => number)).toEqual([2, 3])
    expect(result.nextSeason?.number).toBe(3)
    expect(result.state).toBe('DATE_FOUND')
  })

  it('selects the first upcoming season even if only a later one has a date', () => {
    const result = discoverNextSeason(
      runningShow,
      [season(4, '2027-02-01'), season(2, '2025-01-17'), season(3, null)],
      '2026-11-09',
      checkedAt,
    )

    expect(result.nextSeason?.number).toBe(3)
    expect(result.state).toBe('SEASON_LISTED_DATE_TBA')
  })

  it('treats a premiere today as already started', () => {
    const result = discoverNextSeason(
      runningShow,
      [season(2, '2026-11-09'), season(3, '2027-02-01')],
      '2026-11-09',
      checkedAt,
    )

    expect(result.lastStartedSeason?.number).toBe(2)
    expect(result.nextSeason?.number).toBe(3)
  })

  it('filters non-positive and non-integer season numbers', () => {
    const result = discoverNextSeason(
      runningShow,
      [season(-1, null), season(0, null), season(1.5, null), season(2, null)],
      '2026-11-09',
      checkedAt,
    )

    expect(result.seasons.map(({ number }) => number)).toEqual([2])
  })

  it.each([
    ['running', 'WAITING_FOR_SEASON'],
    ['unknown', 'WAITING_FOR_SEASON'],
    ['ended', 'ARCHIVED'],
    ['canceled', 'ARCHIVED'],
  ] as const)(
    'uses show status %s when no candidate exists',
    (status, state) => {
      const result = discoverNextSeason(
        { ...runningShow, status },
        [season(2, '2025-01-17')],
        '2026-11-09',
        checkedAt,
      )

      expect(result.state).toBe(state)
    },
  )

  it('treats all-at-once and split seasons only by provider numbering', () => {
    const allAtOnce = { ...season(3, '2027-02-01'), episodeOrder: 10 }
    const result = discoverNextSeason(
      runningShow,
      [season(2, '2025-01-17'), allAtOnce],
      '2026-11-09',
      checkedAt,
    )

    expect(result.nextSeason).toEqual(allAtOnce)
    expect(result.state).toBe('DATE_FOUND')
  })

  it('does not accept an episode-shaped value as a season date fallback', () => {
    const result = discoverNextSeason(
      runningShow,
      [season(2, '2025-01-17')],
      '2026-11-09',
      checkedAt,
    )

    expect(result.nextSeason).toBeUndefined()
    expect(result.state).toBe('WAITING_FOR_SEASON')
  })

  it('rejects partial or impossible calendar dates', () => {
    expect(() =>
      discoverNextSeason(
        runningShow,
        [season(3, '2027-02')],
        '2026-11-09',
        checkedAt,
      ),
    ).toThrow('ISO calendar date')

    expect(() =>
      discoverNextSeason(
        runningShow,
        [season(3, '2027-02-30')],
        '2026-11-09',
        checkedAt,
      ),
    ).toThrow('ISO calendar date')
  })
})
