import { describe, expect, it } from 'vitest'

import { discoverNextSeason } from '../discoverNextSeason'
import { calculatePinnedTargetState } from '../pinnedTarget'
import type { RadarSeason, RadarShow } from '../types'

const show: RadarShow = {
  provider: 'tvmaze',
  providerId: '1',
  title: 'Example',
  status: 'running',
  externalIds: {},
}

const season = (number: number, premiereDate: string | null): RadarSeason => ({
  providerSeasonId: String(number),
  number,
  premiereDate,
  endDate: null,
  episodeOrder: null,
})

function discovery(seasons: RadarSeason[]) {
  return discoverNextSeason(
    show,
    seasons,
    '2026-11-09',
    '2026-11-09T12:00:00.000Z',
  )
}

describe('calculatePinnedTargetState', () => {
  it.each([
    ['2026-11-10', 'DATE_FOUND'],
    ['2026-11-09', 'PREMIERED'],
    ['2026-11-08', 'ARCHIVED'],
    [null, 'SEASON_LISTED_DATE_TBA'],
  ] as const)('maps target date %s to %s', (date, expectedState) => {
    const result = calculatePinnedTargetState(
      3,
      discovery([season(2, '2025-01-01'), season(3, date)]),
      '2026-11-09',
    )

    expect(result.state).toBe(expectedState)
    expect(result.needsReview).toBe(false)
    expect(result.providerDataWarning).toBe(false)
  })

  it('keeps a missing target pinned and warns without remapping it', () => {
    const result = calculatePinnedTargetState(
      3,
      discovery([season(2, '2025-01-01')]),
      '2026-11-09',
    )

    expect(result).toEqual({
      state: 'WAITING_FOR_SEASON',
      needsReview: false,
      providerDataWarning: true,
    })
  })

  it('marks a different candidate season as needing review', () => {
    const result = calculatePinnedTargetState(
      3,
      discovery([season(2, '2025-01-01'), season(4, null)]),
      '2026-11-09',
    )

    expect(result.targetSeason).toBeUndefined()
    expect(result.needsReview).toBe(true)
    expect(result.state).toBe('WAITING_FOR_SEASON')
  })
})
