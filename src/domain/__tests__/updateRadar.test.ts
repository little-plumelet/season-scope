import { describe, expect, it } from 'vitest'

import { isRadarRecordV4 } from '../../storage/radarStateRepository'
import { discoverNextSeason } from '../discoverNextSeason'
import { createRadarBaseline, updateRadarFromDiscovery } from '../updateRadar'
import type {
  RadarRecord,
  RadarRecordV3,
  RadarSeason,
  RadarShow,
} from '../types'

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

  it('does not treat an empty ended snapshot as a successful baseline', () => {
    const result = createRadarBaseline(
      discoverNextSeason(
        { ...show, status: 'ended' },
        [],
        '2026-11-11',
        '2026-11-11T12:00:00.000Z',
      ),
      '2026-11-11',
    )
    expect(result).toMatchObject({ state: 'WAITING_FOR_SEASON' })
    expect(result.checkedAt).toBeUndefined()
    expect(result.lastSuccessfulCheckDate).toBeUndefined()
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

  it('pins the first newly listed TBA target ahead of a dated later season', () => {
    const previous = createRadarBaseline(discovery([season(1, '2020-01-01')]))
    const result = updateRadarFromDiscovery(
      previous,
      discovery([
        season(1, '2020-01-01'),
        season(2, null),
        season(3, '2027-01-01'),
      ]),
      '2026-11-11',
    )
    expect(result.record.targetSeasonNumber).toBe(2)
    expect(result.record.state).toBe('SEASON_LISTED_DATE_TBA')
    expect(result.event).toBeUndefined()
  })

  it('moves to the first later season after the pinned target premieres', () => {
    const previous = createRadarBaseline(
      discovery([season(1, '2020-01-01'), season(2, '2027-01-01')]),
    )
    const nextDiscovery = discoverNextSeason(
      show,
      [season(2, '2027-01-01'), season(3, null), season(4, '2028-01-01')],
      '2027-01-02',
      '2027-01-02T12:00:00.000Z',
    )
    const result = updateRadarFromDiscovery(
      previous,
      nextDiscovery,
      '2027-01-02',
    )
    expect(result.record.targetSeasonNumber).toBe(3)
    expect(result.record.state).toBe('SEASON_LISTED_DATE_TBA')
    expect(
      result.record.schemaVersion === 4
        ? result.record.lastStartedSeason?.number
        : undefined,
    ).toBe(2)
    expect(result.event).toBeUndefined()
  })

  it.each([2, 3])(
    'keeps season %i pinned when both seasons are listed',
    (number) => {
      const previous = createRadarBaseline(
        discovery([season(1, '2020-01-01'), season(number, null)]),
      )
      const result = updateRadarFromDiscovery(
        previous,
        discovery([season(1, '2020-01-01'), season(2, null), season(3, null)]),
        '2026-11-11',
      )

      expect(result.record.targetSeasonNumber).toBe(number)
      expect(result.event).toBeUndefined()
    },
  )

  it('preserves a valid pinned snapshot when a higher season premieres first', () => {
    const previous = createRadarBaseline(
      discovery([season(1, '2020-01-01'), season(2, null)]),
    )
    const result = updateRadarFromDiscovery(
      previous,
      discovery([
        season(1, '2020-01-01'),
        season(2, null),
        season(3, '2026-11-10'),
      ]),
      '2026-11-11',
    )

    expect(result.record).toMatchObject({
      targetSeasonNumber: 2,
      lastStartedSeason: { number: 1 },
      providerDataWarning: true,
      needsReview: true,
    })
    expect(isRadarRecordV4(result.record)).toBe(true)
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

  it('continuously follows airing, TBA, and dated next seasons', () => {
    const season3 = {
      ...season(3, '2026-11-01'),
      endDate: '2026-12-01',
    }
    const initial = createRadarBaseline(discovery([season3]), '2026-11-11')
    expect(initial).toMatchObject({
      schemaVersion: 4,
      state: 'WAITING_FOR_SEASON',
      lastStartedSeason: { number: 3 },
    })

    const listed = updateRadarFromDiscovery(
      initial,
      discovery([season3, season(4, null)]),
      '2026-11-11',
    )
    expect(listed.record).toMatchObject({
      targetSeasonNumber: 4,
      state: 'SEASON_LISTED_DATE_TBA',
    })
    expect(listed.event).toBeUndefined()

    const dated = updateRadarFromDiscovery(
      listed.record,
      discovery([season3, season(4, '2027-02-01')]),
      '2026-11-11',
    )
    expect(dated.record.state).toBe('DATE_FOUND')
    expect(dated.event).toMatchObject({
      type: 'DATE_FOUND',
      targetSeasonNumber: 4,
      premiereDate: '2027-02-01',
    })
  })

  it('holds the pinned season on premiere day, then advances next day', () => {
    const initial = createRadarBaseline(
      discoverNextSeason(
        show,
        [season(3, '2026-01-01'), season(4, '2026-11-12')],
        '2026-11-11',
        '2026-11-11T12:00:00.000Z',
      ),
      '2026-11-11',
    )
    const premiereDay = discoverNextSeason(
      show,
      [
        season(3, '2026-01-01'),
        season(4, '2026-11-12'),
        season(5, '2027-08-01'),
      ],
      '2026-11-12',
      '2026-11-12T12:00:00.000Z',
    )
    const premiered = updateRadarFromDiscovery(
      initial,
      premiereDay,
      '2026-11-12',
    )
    expect(premiered.record).toMatchObject({
      targetSeasonNumber: 4,
      state: 'PREMIERED',
    })

    const nextDay = updateRadarFromDiscovery(
      premiered.record,
      discoverNextSeason(
        show,
        premiereDay.seasons,
        '2026-11-13',
        '2026-11-13T12:00:00.000Z',
      ),
      '2026-11-13',
    )
    expect(nextDay.record).toMatchObject({
      targetSeasonNumber: 5,
      state: 'DATE_FOUND',
      lastStartedSeason: { number: 4 },
    })
    expect(nextDay.event).toMatchObject({
      type: 'DATE_FOUND',
      targetSeasonNumber: 5,
    })
  })

  it('keeps a baseline quiet when added on premiere day with a later season', () => {
    const snapshot = discoverNextSeason(
      show,
      [season(4, '2026-11-11'), season(5, '2027-08-01')],
      '2026-11-11',
      '2026-11-11T12:00:00.000Z',
    )
    const initial = createRadarBaseline(snapshot, '2026-11-11')
    expect(initial).toMatchObject({
      targetSeasonNumber: 5,
      lastStartedSeason: { number: 4 },
    })
    expect(
      updateRadarFromDiscovery(initial, snapshot, '2026-11-11').event,
    ).toBeUndefined()
  })

  it('reports a premiere found between checks and keeps only the latest season', () => {
    const initial = createRadarBaseline(
      discoverNextSeason(
        show,
        [season(3, '2026-10-01')],
        '2026-11-01',
        '2026-11-01T12:00:00.000Z',
      ),
      '2026-11-01',
    )
    const result = updateRadarFromDiscovery(
      initial,
      discoverNextSeason(
        show,
        [
          season(3, '2026-10-01'),
          season(4, '2026-11-04'),
          season(5, '2026-11-07'),
        ],
        '2026-11-10',
        '2026-11-10T12:00:00.000Z',
      ),
      '2026-11-10',
    )
    expect(result.record).toMatchObject({
      state: 'WAITING_FOR_SEASON',
      lastStartedSeason: { number: 5 },
    })
    expect(result.event).toMatchObject({
      type: 'DATE_FOUND',
      targetSeasonNumber: 5,
      premiereDate: '2026-11-07',
    })
  })

  it('keeps successful check metadata and the target on incomplete data', () => {
    const initial = createRadarBaseline(
      discovery([season(1, '2020-01-01'), season(2, '2027-01-01')]),
      '2026-11-11',
    )
    const result = updateRadarFromDiscovery(
      initial,
      discoverNextSeason(show, [], '2026-11-12', '2026-11-12T12:00:00.000Z'),
      '2026-11-12',
    )
    expect(result.record).toMatchObject({
      targetSeasonNumber: 2,
      checkedAt: '2026-11-11T12:00:00.000Z',
      lastSuccessfulCheckDate: '2026-11-11',
      providerDataWarning: true,
    })
  })

  it('migrates a V3 archived season and starts watching the next one', () => {
    const previous: RadarRecordV3 = {
      schemaVersion: 3,
      revision: 7,
      show,
      initialized: true,
      targetSeasonNumber: 3,
      targetSeason: season(3, '2026-10-01'),
      state: 'ARCHIVED',
      checkedAt: '2026-10-02T12:00:00.000Z',
    }
    const result = updateRadarFromDiscovery(
      previous,
      discovery([season(3, '2026-10-01'), season(4, null)]),
      '2026-11-11',
    )
    expect(result.record).toMatchObject({
      schemaVersion: 4,
      revision: 8,
      lastStartedSeason: { number: 3 },
      targetSeasonNumber: 4,
      state: 'SEASON_LISTED_DATE_TBA',
    })
    expect(result.event).toBeUndefined()
  })

  it('migrates unpinned V3 history without reporting old premieres', () => {
    const previous: RadarRecordV3 = {
      schemaVersion: 3,
      revision: 2,
      show,
      initialized: true,
      state: 'WAITING_FOR_SEASON',
    }
    const result = updateRadarFromDiscovery(
      previous,
      discovery([season(4, '2026-10-01')]),
      '2026-11-11',
    )
    expect(result.record).toMatchObject({
      schemaVersion: 4,
      lastStartedSeason: { number: 4 },
      state: 'WAITING_FOR_SEASON',
    })
    expect(result.event).toBeUndefined()
  })

  it('advances after a confirmed premiere when the old target disappears', () => {
    const previous: RadarRecord = {
      schemaVersion: 4,
      revision: 4,
      show,
      initialized: true,
      checkedAt: '2026-11-11T23:00:00.000Z',
      lastSuccessfulCheckDate: '2026-11-11',
      lastStartedSeason: season(3, '2026-01-01'),
      targetSeasonNumber: 4,
      targetSeason: season(4, '2026-11-11'),
      state: 'PREMIERED',
    }
    const result = updateRadarFromDiscovery(
      previous,
      discoverNextSeason(
        show,
        [season(3, '2026-01-01'), season(5, null)],
        '2026-11-12',
        '2026-11-12T12:00:00.000Z',
      ),
      '2026-11-12',
    )
    expect(result.record).toMatchObject({
      targetSeasonNumber: 5,
      lastStartedSeason: { number: 4 },
      state: 'SEASON_LISTED_DATE_TBA',
    })
    expect(result.record.providerDataWarning).toBeUndefined()
  })

  it('compares premiere dates to the saved local day rather than UTC', () => {
    const previous: RadarRecord = {
      schemaVersion: 4,
      revision: 2,
      show,
      initialized: true,
      checkedAt: '2026-11-11T01:00:00.000Z',
      lastSuccessfulCheckDate: '2026-11-10',
      lastStartedSeason: season(3, '2026-01-01'),
      state: 'WAITING_FOR_SEASON',
    }
    const result = updateRadarFromDiscovery(
      previous,
      discoverNextSeason(
        show,
        [season(3, '2026-01-01'), season(4, '2026-11-10')],
        '2026-11-11',
        '2026-11-11T13:00:00.000Z',
      ),
      '2026-11-11',
    )
    expect(result.event).toMatchObject({
      type: 'DATE_FOUND',
      targetSeasonNumber: 4,
      premiereDate: '2026-11-10',
    })
  })
})
