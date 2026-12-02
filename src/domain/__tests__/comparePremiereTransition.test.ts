import { describe, expect, it } from 'vitest'

import { comparePremiereTransition } from '../comparePremiereTransition'
import type { RadarSeason } from '../types'

const occurredAt = '2026-11-09T12:00:00.000Z'

const season = (premiereDate: string | null, number = 3): RadarSeason => ({
  providerSeasonId: '3',
  number,
  premiereDate,
  endDate: null,
  episodeOrder: null,
})

describe('comparePremiereTransition', () => {
  it('emits DATE_FOUND from unknown or TBA to an exact date', () => {
    expect(
      comparePremiereTransition(3, season(null), season('2027-01-15'), {
        initialized: true,
        occurredAt,
      }),
    ).toEqual({
      type: 'DATE_FOUND',
      targetSeasonNumber: 3,
      premiereDate: '2027-01-15',
      occurredAt,
    })
  })

  it('emits DATE_CHANGED when the exact date changes', () => {
    expect(
      comparePremiereTransition(3, season('2027-01-15'), season('2027-02-01'), {
        initialized: true,
        occurredAt,
      }),
    ).toEqual({
      type: 'DATE_CHANGED',
      targetSeasonNumber: 3,
      previousPremiereDate: '2027-01-15',
      premiereDate: '2027-02-01',
      occurredAt,
    })
  })

  it.each([season(null), undefined])(
    'emits DATE_WITHDRAWN when a dated target becomes TBA or missing',
    (currentTarget) => {
      expect(
        comparePremiereTransition(3, season('2027-01-15'), currentTarget, {
          initialized: true,
          occurredAt,
        }),
      ).toEqual({
        type: 'DATE_WITHDRAWN',
        targetSeasonNumber: 3,
        previousPremiereDate: '2027-01-15',
        occurredAt,
      })
    },
  )

  it.each([
    [season(null), season(null)],
    [season('2027-01-15'), season('2027-01-15')],
    [undefined, undefined],
  ])('does not emit for identical date information', (previous, current) => {
    expect(
      comparePremiereTransition(3, previous, current, {
        initialized: true,
        occurredAt,
      }),
    ).toBeUndefined()
  })

  it('suppresses every event during the initial baseline', () => {
    expect(
      comparePremiereTransition(3, undefined, season('2027-01-15'), {
        initialized: false,
        occurredAt,
      }),
    ).toBeUndefined()
  })

  it.each([
    [season('2027-01-15'), season('2027-02-01', 4)],
    [season('2027-01-15', 4), season('2027-02-01')],
  ])(
    'does not emit when either snapshot belongs to a different season',
    (previous, current) => {
      expect(
        comparePremiereTransition(3, previous, current, {
          initialized: true,
          occurredAt,
        }),
      ).toBeUndefined()
    },
  )

  it('allows A -> B -> A to produce two distinct changes', () => {
    const first = comparePremiereTransition(
      3,
      season('2027-01-15'),
      season('2027-02-01'),
      { initialized: true, occurredAt },
    )
    const second = comparePremiereTransition(
      3,
      season('2027-02-01'),
      season('2027-01-15'),
      { initialized: true, occurredAt: '2026-11-10T12:00:00.000Z' },
    )

    expect(first?.type).toBe('DATE_CHANGED')
    expect(second).toMatchObject({
      type: 'DATE_CHANGED',
      previousPremiereDate: '2027-02-01',
      premiereDate: '2027-01-15',
    })
  })
})
