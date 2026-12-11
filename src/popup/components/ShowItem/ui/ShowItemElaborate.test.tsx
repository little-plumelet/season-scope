// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  DiscoverySnapshot,
  RadarSeason,
  RadarState,
} from '../../../../domain'
import { createRadarBaseline, radarIdFor } from '../../../../domain'
import { sendRadarCommand } from '../../../../background/commands'
import { readRadarState } from '../../../../storage/radarStateRepository'
import { ShowItemElaborate } from './ShowItemElaborate'

vi.mock('../../../../background/commands', () => ({
  sendRadarCommand: vi.fn(),
}))

vi.mock('../../../../storage/radarStateRepository', () => ({
  readRadarState: vi.fn(),
}))

const season = (premiereDate: string | null = '2027-01-12'): RadarSeason => ({
  providerSeasonId: 'season-3',
  number: 3,
  premiereDate,
  endDate: null,
  episodeOrder: null,
})

function discovery(
  state: RadarState,
  options: {
    nextSeason?: RadarSeason
    lastStartedSeason?: RadarSeason
    status?: DiscoverySnapshot['show']['status']
    posterUrl?: string
  } = {},
): DiscoverySnapshot {
  const nextSeason = options.nextSeason
  return {
    show: {
      provider: 'tvmaze',
      providerId: '123',
      title: 'Example Show',
      status: options.status ?? 'running',
      posterUrl: options.posterUrl,
      externalIds: {},
    },
    seasons: [options.lastStartedSeason, nextSeason].filter(
      (value): value is RadarSeason => value !== undefined,
    ),
    lastStartedSeason: options.lastStartedSeason,
    nextSeason,
    state,
    checkedAt: new Date(2026, 10, 11, 18, 5).toISOString(),
  }
}

describe('ShowItemElaborate', () => {
  beforeEach(() => {
    vi.mocked(sendRadarCommand).mockReset()
    vi.mocked(readRadarState).mockResolvedValue({
      schemaVersion: 1,
      radars: {},
      updates: {},
    })
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllEnvs()
  })

  it.each([
    ['WAITING_FOR_SEASON', undefined, 'Next season not listed yet'],
    ['SEASON_LISTED_DATE_TBA', season(null), 'Next: Season 3 · date TBA'],
    ['DATE_FOUND', season(), 'Next: Season 3 · 2027-01-12'],
  ] satisfies Array<[RadarState, RadarSeason | undefined, string]>)(
    'renders the %s tracking state',
    (state, nextSeason, label) => {
      render(
        <ShowItemElaborate
          discovery={discovery(state, { nextSeason })}
          today="2026-11-11"
        />,
      )

      expect(screen.getByText(label)).toBeTruthy()
      expect(
        screen.getByText('Source: TVmaze · checked 2026-11-11 18:05'),
      ).toBeTruthy()
    },
  )

  it('does not offer tracking for an ended show without a future season', () => {
    render(
      <ShowItemElaborate
        discovery={discovery('ARCHIVED', { status: 'ended' })}
        today="2026-11-11"
      />,
    )

    expect(screen.getByText('Ended — no future season listed')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('keeps an already tracked paused show in the UI', () => {
    const value = discovery('ARCHIVED', {
      status: 'ended',
      lastStartedSeason: season('2026-01-01'),
    })
    render(
      <ShowItemElaborate
        discovery={value}
        radar={{
          schemaVersion: 4,
          revision: 2,
          show: value.show,
          initialized: true,
          checkedAt: value.checkedAt,
          lastSuccessfulCheckDate: '2026-11-11',
          lastStartedSeason: season('2026-01-01'),
          state: 'PAUSED',
          nextScheduledCheckAt: '2026-12-11T18:05:00.000Z',
        }}
        today="2026-11-11"
      />,
    )

    expect(screen.getByText('Show ended')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Already tracked' })).toBeTruthy()
  })

  it('shows an airing season separately when no next season is listed', () => {
    const current = {
      ...season('2026-10-01'),
      endDate: '2026-12-01',
    }
    render(
      <ShowItemElaborate
        discovery={discovery('WAITING_FOR_SEASON', {
          lastStartedSeason: current,
        })}
        today="2026-11-11"
      />,
    )

    expect(screen.getByText('Season 3 is airing now')).toBeTruthy()
    expect(screen.getByText('Next season not listed yet')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Track show' })).toBeTruthy()
  })

  it('shows current and future seasons on separate lines', () => {
    const current = {
      ...season('2026-10-01'),
      endDate: '2026-12-01',
    }
    const next = { ...season('2027-02-01'), number: 4 }
    render(
      <ShowItemElaborate
        discovery={discovery('DATE_FOUND', {
          lastStartedSeason: current,
          nextSeason: next,
        })}
        today="2026-11-11"
      />,
    )

    expect(screen.getByText('Season 3 is airing now')).toBeTruthy()
    expect(screen.getByText('Next: Season 4 · 2027-02-01')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Track show' })).toBeTruthy()
  })

  it('uses a neutral latest label when the end date is unknown', () => {
    render(
      <ShowItemElaborate
        discovery={discovery('WAITING_FOR_SEASON', {
          lastStartedSeason: season('2026-10-01'),
        })}
        today="2026-11-11"
      />,
    )

    expect(
      screen.getByText('Latest: Season 3 premiered on 2026-10-01'),
    ).toBeTruthy()
    expect(screen.queryByText(/is airing now/)).toBeNull()
  })

  it('does not mark an ended season as airing', () => {
    const ended = {
      ...season('2026-01-01'),
      endDate: '2026-03-01',
    }
    render(
      <ShowItemElaborate
        discovery={discovery('WAITING_FOR_SEASON', {
          lastStartedSeason: ended,
        })}
        today="2026-11-11"
      />,
    )

    expect(screen.getByText('Latest: Season 3 ended 2026-03-01')).toBeTruthy()
    expect(screen.queryByText(/is airing now/)).toBeNull()
  })

  it('renders a missing poster without a broken image', () => {
    render(
      <ShowItemElaborate
        discovery={discovery('DATE_FOUND', { nextSeason: season() })}
        today="2026-11-11"
      />,
    )

    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.getByText('Example Show')).toBeTruthy()
  })

  it('tracks the normalized discovery and confirms success', async () => {
    const value = discovery('DATE_FOUND', {
      nextSeason: season(),
      posterUrl: 'https://static.tvmaze.com/example.jpg',
    })
    vi.mocked(sendRadarCommand).mockResolvedValue({ ok: true })
    render(<ShowItemElaborate discovery={value} today="2026-11-11" />)

    const button = screen.getByRole('button', { name: 'Track show' })
    await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false))
    fireEvent.click(button)

    expect(
      await screen.findByRole('button', { name: 'Tracking started' }),
    ).toBeTruthy()
    expect(sendRadarCommand).toHaveBeenCalledWith({
      type: 'ADD_RADAR',
      discovery: value,
    })
    expect(
      screen
        .getByRole('button', { name: 'Tracking started' })
        .hasAttribute('disabled'),
    ).toBe(true)
  })

  it('clears a previous error when a retry succeeds', async () => {
    const value = discovery('DATE_FOUND', { nextSeason: season() })
    vi.mocked(sendRadarCommand)
      .mockResolvedValueOnce({
        ok: false,
        code: 'FAILED',
        message: 'Could not save this show.',
      })
      .mockResolvedValueOnce({ ok: true })
    render(<ShowItemElaborate discovery={value} today="2026-11-11" />)

    const button = screen.getByRole('button', { name: 'Track show' })
    await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false))
    fireEvent.click(button)

    expect(await screen.findByText('Could not save this show.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Track show' }))

    expect(
      await screen.findByRole('button', { name: 'Tracking started' }),
    ).toBeTruthy()
    expect(screen.queryByText('Could not save this show.')).toBeNull()
  })

  it.each([
    ['production', true],
    ['qa', false],
  ] as const)(
    'applies the UI tracking limit in %s mode',
    async (mode, limited) => {
      vi.stubEnv('MODE', mode)
      const value = discovery('DATE_FOUND', { nextSeason: season() })
      const radars = Array.from({ length: 5 }, (_, index) => {
        const radar = createRadarBaseline({
          ...value,
          show: { ...value.show, providerId: String(index + 1) },
        })
        return [radarIdFor(radar), radar] as const
      })
      vi.mocked(readRadarState).mockResolvedValue({
        schemaVersion: 1,
        radars: Object.fromEntries(radars),
        updates: {},
      })
      render(<ShowItemElaborate discovery={value} today="2026-11-11" />)

      const button = screen.getByRole('button', { name: 'Track show' })
      if (limited) {
        expect(
          await screen.findByText(/You can track up to 5 shows/),
        ).toBeTruthy()
        expect(button.hasAttribute('disabled')).toBe(true)
      } else {
        await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false))
        expect(screen.queryByText(/You can track up to 5 shows/)).toBeNull()
      }
    },
  )
})
