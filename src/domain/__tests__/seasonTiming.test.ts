import { describe, expect, it } from 'vitest'

import { seasonTiming } from '../seasonTiming'
import type { RadarSeason } from '../types'

function season(
  premiereDate: string | null,
  endDate: string | null,
): RadarSeason {
  return {
    providerSeasonId: 'season-3',
    number: 3,
    premiereDate,
    endDate,
    episodeOrder: null,
  }
}

describe('seasonTiming', () => {
  it.each([
    ['2027-01-13', '2027-03-15', '2027-01-12', 'UPCOMING'],
    ['2027-01-12', '2027-03-15', '2027-01-12', 'PREMIERES_TODAY'],
    ['2027-01-01', '2027-03-15', '2027-02-01', 'AIRING'],
    ['2027-01-01', null, '2027-02-01', 'STARTED'],
    ['2027-01-01', '2027-03-15', '2027-03-15', 'AIRING'],
    ['2027-01-01', '2027-03-15', '2027-03-16', 'ENDED'],
    ['2027-01-12', '2027-01-12', '2027-01-12', 'PREMIERES_TODAY'],
    ['2027-01-12', '2027-01-12', '2027-01-13', 'ENDED'],
  ] as const)(
    'maps premiere %s, end %s, and today %s to %s',
    (premiereDate, endDate, today, expected) => {
      expect(seasonTiming(season(premiereDate, endDate), today)).toBe(expected)
    },
  )

  it('returns DATE_TBA when no dates are known', () => {
    expect(seasonTiming(season(null, null), '2027-01-12')).toBe('DATE_TBA')
  })

  it.each([
    ['2027-02-01', '2027-01-01', '2027-01-12'],
    ['2027-02-30', null, '2027-01-12'],
    ['2027-01-01', 'not-a-date', '2027-01-12'],
    ['2027-01-01', null, 'not-a-date'],
    [null, '2027-01-01', '2027-01-12'],
  ] as const)(
    'returns UNKNOWN without throwing for invalid dates (%s, %s, %s)',
    (premiereDate, endDate, today) => {
      expect(() =>
        seasonTiming(season(premiereDate, endDate), today),
      ).not.toThrow()
      expect(seasonTiming(season(premiereDate, endDate), today)).toBe('UNKNOWN')
    },
  )
})
