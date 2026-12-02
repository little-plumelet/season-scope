import { describe, expect, it } from 'vitest'

import { discoverNextSeason } from '../discoverNextSeason'
import { createRadarBaseline, updateRadarFromDiscovery } from '../updateRadar'
import type { RadarRecord, RadarSeason, RadarShow } from '../types'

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

function discovery(
  seasons: RadarSeason[],
  checkedAt = '2026-11-11T12:00:00.000Z',
) {
  return discoverNextSeason(show, seasons, '2026-11-11', checkedAt)
}

describe('Radar lifecycle updates', () => {
  it('creates a silent initialized baseline pinned to the candidate', () => {
    const result = createRadarBaseline(
      discovery([season(1, '2020-01-01'), season(2, '2027-01-01')]),
    )
    expect(result).toMatchObject({
      revision: 1,
      initialized: true,
      targetSeasonNumber: 2,
      state: 'DATE_FOUND',
    })
  })

  it('pins a newly listed target and emits DATE_FOUND after baseline', () => {
    const previous = createRadarBaseline(discovery([season(1, '2020-01-01')]))
    const result = updateRadarFromDiscovery(
      previous,
      discovery([season(1, '2020-01-01'), season(2, '2027-01-01')]),
      '2026-11-11',
    )
    expect(result.record.targetSeasonNumber).toBe(2)
    expect(result.event?.type).toBe('DATE_FOUND')
    expect(result.event?.type).toBe('DATE_FOUND')
  })

  it('pins a newly listed TBA target without notifying', () => {
    const previous = createRadarBaseline(discovery([season(1, '2020-01-01')]))
    const result = updateRadarFromDiscovery(
      previous,
      discovery([season(1, '2020-01-01'), season(2, null)]),
      '2026-11-11',
    )
    expect(result.record.targetSeasonNumber).toBe(2)
    expect(result.record.state).toBe('SEASON_LISTED_DATE_TBA')
    expect(result.event).toBeUndefined()
  })

  it('does not move to a later season after the pinned target premieres', () => {
    const previous = createRadarBaseline(
      discovery([season(1, '2020-01-01'), season(2, '2027-01-01')]),
    )
    const nextDiscovery = discoverNextSeason(
      show,
      [season(2, '2027-01-01'), season(3, null)],
      '2027-01-02',
      '2027-01-02T12:00:00.000Z',
    )
    const result = updateRadarFromDiscovery(
      previous,
      nextDiscovery,
      '2027-01-02',
    )
    expect(result.record.targetSeasonNumber).toBe(2)
    expect(result.record.state).toBe('ARCHIVED')
    expect(result.event).toBeUndefined()
  })

  it('flags replacement numbering without withdrawing a previously dated target', () => {
    const previous = createRadarBaseline(
      discovery([season(1, '2020-01-01'), season(2, '2027-01-01')]),
    )
    const result = updateRadarFromDiscovery(
      previous,
      discovery([season(1, '2020-01-01'), season(3, null)]),
      '2026-11-11',
    )
    expect(result.record.targetSeasonNumber).toBe(2)
    expect(result.record.needsReview).toBe(true)
    expect(result.record.providerDataWarning).toBe(true)
    expect(result.event).toBeUndefined()
  })

  it.each([
    ['a late past date', '2026-11-10'],
    ['a date equal to today', '2026-11-11'],
  ])('emits DATE_FOUND for %s after a silent baseline', (_label, date) => {
    const previous = createRadarBaseline(
      discovery([season(1, '2020-01-01'), season(2, null)]),
    )

    const result = updateRadarFromDiscovery(
      previous,
      discovery([season(1, '2020-01-01'), season(2, date)]),
      '2026-11-11',
    )

    expect(result.event).toMatchObject({
      type: 'DATE_FOUND',
      premiereDate: date,
    })
  })

  it('does not withdraw the last known date for an empty seasons response', () => {
    const previous = createRadarBaseline(
      discovery([season(1, '2020-01-01'), season(2, '2027-01-01')]),
    )
    const result = updateRadarFromDiscovery(
      previous,
      discovery([]),
      '2026-11-11',
    )

    expect(result.record.targetSeason).toEqual(previous.targetSeason)
    expect(result.record.state).toBe('DATE_FOUND')
    expect(result.record.providerDataWarning).toBe(true)
    expect(result.event).toBeUndefined()
  })

  it('creates distinct revisions for A to B to A', () => {
    const initial = createRadarBaseline(
      discovery([season(1, '2020-01-01'), season(2, '2027-01-01')]),
    )
    const first = updateRadarFromDiscovery(
      initial,
      discovery([season(1, '2020-01-01'), season(2, '2027-02-01')]),
      '2026-11-11',
    )
    const acknowledged: RadarRecord = { ...first.record }
    const second = updateRadarFromDiscovery(
      acknowledged,
      discovery(
        [season(1, '2020-01-01'), season(2, '2027-01-01')],
        '2026-11-12T12:00:00.000Z',
      ),
      '2026-11-12',
    )
    expect(first.record.revision).toBe(2)
    expect(second.record.revision).toBe(3)
    expect(first.event?.type).toBe('DATE_CHANGED')
    expect(second.event?.type).toBe('DATE_CHANGED')
  })
})
