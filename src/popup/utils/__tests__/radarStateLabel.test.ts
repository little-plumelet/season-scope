import { describe, expect, it } from 'vitest'

import type { RadarRecordV4, RadarSeason } from '../../../domain'
import {
  radarStatusLines,
  radarTrackingLabel,
  seasonTimingLabel,
} from '../radarStateLabel'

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

describe('radarStatusLines', () => {
  const base = {
    schemaVersion: 4 as const,
    revision: 2,
    show: {
      provider: 'tvmaze' as const,
      providerId: '1',
      title: 'Example',
      status: 'running' as const,
      externalIds: {},
    },
    initialized: true as const,
    checkedAt: '2026-12-01T12:00:00.000Z',
    lastSuccessfulCheckDate: '2026-12-01',
  }

  it('shows current season and the exact next season separately', () => {
    const radar: RadarRecordV4 = {
      ...base,
      state: 'DATE_FOUND',
      lastStartedSeason: {
        ...season,
        premiereDate: '2026-12-01',
        endDate: '2027-01-01',
      },
      targetSeasonNumber: 5,
      targetSeason: { ...season, number: 5 },
    }
    expect(radarStatusLines(radar, '2026-12-02')).toEqual({
      seasonLine: 'Season 3 is airing now',
      trackingLine: 'Season 5 · 2027-01-12',
      premiereIsUpcoming: true,
    })
  })

  it('shows only one line on premiere day', () => {
    const radar: RadarRecordV4 = {
      ...base,
      state: 'PREMIERED',
      lastStartedSeason: { ...season, premiereDate: '2027-01-12' },
      targetSeasonNumber: 3,
      targetSeason: season,
    }
    expect(radarStatusLines(radar, '2027-01-12')).toEqual({
      seasonLine: 'Season 3 premieres today',
    })
  })

  it('labels ended shows while keeping the last season line', () => {
    const radar: RadarRecordV4 = {
      ...base,
      show: { ...base.show, status: 'ended' },
      state: 'PAUSED',
      lastStartedSeason: season,
      nextScheduledCheckAt: '2027-01-01T12:00:00.000Z',
    }
    expect(radarStatusLines(radar, '2027-03-16')).toEqual({
      seasonLine: 'Season 3 ended 2027-03-15',
      trackingLine: 'Show ended',
      premiereIsUpcoming: false,
    })
  })
})
