import { describe, expect, it } from 'vitest'

import type { RadarSeason } from '../../../domain'
import { radarTrackingLabel, seasonTimingLabel } from '../radarStateLabel'

const season: RadarSeason = {
  providerSeasonId: 'season-3',
  number: 3,
  premiereDate: '2027-01-12',
  endDate: '2027-03-15',
  episodeOrder: null,
}

describe('radarTrackingLabel', () => {
  it.each([
    ['WAITING_FOR_SEASON', undefined, 'Waiting for a future season listing'],
    [
      'SEASON_LISTED_DATE_TBA',
      { ...season, premiereDate: null },
      'Season 3 · date TBA',
    ],
    ['DATE_FOUND', season, 'Season 3 · 2027-01-12'],
    ['PREMIERED', season, 'Season 3 premieres today'],
    ['ARCHIVED', undefined, 'Archived'],
  ] as const)('formats %s', (state, value, expected) => {
    expect(radarTrackingLabel(state, value)).toBe(expected)
  })
})

describe('seasonTimingLabel', () => {
  it.each([
    ['2027-01-11', season, 'Season 3 · 2027-01-12'],
    ['2027-01-12', season, 'Season 3 premieres today'],
    ['2027-02-01', season, 'Season 3 is airing now'],
    [
      '2027-02-01',
      { ...season, endDate: null },
      'Season 3 premiered on 2027-01-12',
    ],
    ['2027-03-16', season, 'Season 3 ended 2027-03-15'],
    [
      '2027-02-01',
      { ...season, premiereDate: 'invalid' },
      'Season 3 timing unavailable',
    ],
  ] as const)('formats timing on %s', (today, value, expected) => {
    expect(seasonTimingLabel(value, today)).toBe(expected)
  })
})
