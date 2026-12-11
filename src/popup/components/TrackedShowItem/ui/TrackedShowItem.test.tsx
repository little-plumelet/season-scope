// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  RadarRecord,
  RadarRecordV3,
  RadarSeason,
} from '../../../../domain'
import { TrackedShowItem } from './TrackedShowItem'

vi.mock('../../../../background/commands', () => ({
  sendRadarCommand: vi.fn(),
}))

const targetSeason: RadarSeason = {
  providerSeasonId: 'season-3',
  number: 3,
  premiereDate: '2026-10-01',
  endDate: '2026-12-01',
  episodeOrder: null,
}

function radar(overrides: Partial<RadarRecordV3> = {}): RadarRecordV3 {
  return {
    schemaVersion: 3,
    revision: 1,
    show: {
      provider: 'tvmaze',
      providerId: '123',
      title: 'Example Show',
      status: 'running',
      externalIds: {},
    },
    targetSeasonNumber: 3,
    targetSeason,
    state: 'ARCHIVED',
    initialized: true,
    ...overrides,
  }
}

function renderItem(value: RadarRecord) {
  render(
    <MemoryRouter>
      <TrackedShowItem
        radarId="tvmaze:123"
        radar={value}
        onRemoved={vi.fn()}
        today="2026-11-11"
      />
    </MemoryRouter>,
  )
}

describe('TrackedShowItem', () => {
  afterEach(cleanup)

  it('uses exact timing instead of a stale archived state', () => {
    renderItem(radar())

    expect(screen.getByText('Season 3 is airing now')).toBeTruthy()
    expect(screen.queryByText('Archived')).toBeNull()
  })

  it('shows the end date for an ended season', () => {
    renderItem(
      radar({
        targetSeason: { ...targetSeason, endDate: '2026-10-31' },
      }),
    )

    expect(screen.getByText('Season 3 ended 2026-10-31')).toBeTruthy()
  })

  it('does not claim a season is airing when its end date is unknown', () => {
    renderItem(
      radar({
        targetSeason: { ...targetSeason, endDate: null },
      }),
    )

    expect(screen.getByText('Season 3 premiered on 2026-10-01')).toBeTruthy()
    expect(screen.queryByText(/is airing now/)).toBeNull()
  })

  it('keeps review, provider warning, and provider error ahead of timing', () => {
    renderItem(
      radar({
        needsReview: true,
        providerDataWarning: true,
        lastError: {
          code: 'NETWORK',
          message: 'TVmaze is unavailable.',
          occurredAt: '2026-11-11T18:00:00.000Z',
        },
      }),
    )

    const details = screen.getAllByText(
      /Needs review|Last check failed|Provider season data|is airing now/,
    )
    expect(details.map((element) => element.textContent)).toEqual([
      'Needs review — season numbering changed',
      'Last check failed: TVmaze is unavailable.',
      'Provider season data may be incomplete',
      'Season 3 is airing now',
    ])
  })

  it('renders continuous V4 season and tracking lines', () => {
    renderItem({
      schemaVersion: 4,
      revision: 3,
      show: radar().show,
      initialized: true,
      checkedAt: '2026-11-11T12:00:00.000Z',
      lastSuccessfulCheckDate: '2026-11-11',
      lastStartedSeason: targetSeason,
      targetSeasonNumber: 5,
      targetSeason: {
        ...targetSeason,
        providerSeasonId: 'season-5',
        number: 5,
        premiereDate: null,
        endDate: null,
      },
      state: 'SEASON_LISTED_DATE_TBA',
    })

    expect(screen.getByText('Season 3 is airing now')).toBeTruthy()
    expect(screen.getByText('Season 5 · date TBA')).toBeTruthy()
  })
})
