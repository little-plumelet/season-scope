// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import {
  createMemoryRouter,
  MemoryRouter,
  RouterProvider,
} from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  RadarRecordV3,
  RadarRecordV4,
  RadarUpdateItem,
} from '../../domain'
import { SeasonUpdatesView } from './SeasonUpdatesView'
import { groupUnseenUpdates } from './seasonUpdatesModel'

const radar: RadarRecordV3 = {
  schemaVersion: 3,
  revision: 4,
  show: {
    provider: 'tvmaze',
    providerId: '1',
    title: 'Example',
    posterUrl: 'https://static.tvmaze.com/example.jpg',
    status: 'running',
    externalIds: {},
  },
  targetSeasonNumber: 2,
  targetSeason: {
    providerSeasonId: 'season-2',
    number: 2,
    premiereDate: '2027-02-07',
    endDate: null,
    episodeOrder: null,
  },
  state: 'DATE_FOUND',
  initialized: true,
}

function item(
  id: string,
  event: RadarUpdateItem['event'],
  createdAt: string,
): RadarUpdateItem {
  return {
    id,
    radarId: 'tvmaze:1',
    radarRevision: Number(id.split(':').at(-1)),
    event,
    createdAt,
  }
}

afterEach(cleanup)

describe('season updates view', () => {
  it('focuses the card linked from Tracked without acknowledging it', () => {
    const onAcknowledge = vi.fn()
    const update = item(
      'tvmaze:1:4',
      {
        type: 'DATE_FOUND',
        targetSeasonNumber: 2,
        premiereDate: '2027-02-07',
        occurredAt: '2026-11-24T12:00:00Z',
      },
      '2026-11-24T12:00:00Z',
    )
    const target = {
      ...radar,
      show: { ...radar.show, providerId: '2', title: 'Target Show' },
    }
    const targetUpdate = {
      ...update,
      id: 'tvmaze:2:4',
      radarId: 'tvmaze:2' as const,
    }
    render(
      <MemoryRouter initialEntries={['/tracked?view=updates#update-2']}>
        <SeasonUpdatesView
          groups={groupUnseenUpdates(
            { 'tvmaze:1': radar, 'tvmaze:2': target },
            {
              [update.id]: update,
              [targetUpdate.id]: targetUpdate,
            },
          )}
          acknowledging={false}
          error={null}
          onAcknowledge={onAcknowledge}
        />
      </MemoryRouter>,
    )

    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: 'Target Show' }).closest('li'),
    )
    expect(onAcknowledge).not.toHaveBeenCalled()
  })

  it('groups multiple updates for one Radar without inflating the group count', () => {
    const updates = {
      'tvmaze:1:2': item(
        'tvmaze:1:2',
        {
          type: 'DATE_FOUND',
          targetSeasonNumber: 2,
          premiereDate: '2027-01-15',
          occurredAt: '2026-11-20T12:00:00Z',
        },
        '2026-11-20T12:00:00Z',
      ),
      'tvmaze:1:3': item(
        'tvmaze:1:3',
        {
          type: 'DATE_CHANGED',
          targetSeasonNumber: 2,
          previousPremiereDate: '2027-01-15',
          premiereDate: '2027-02-07',
          occurredAt: '2026-11-21T12:00:00Z',
        },
        '2026-11-21T12:00:00Z',
      ),
    }
    expect(groupUnseenUpdates({ 'tvmaze:1': radar }, updates)).toHaveLength(1)
    expect(
      groupUnseenUpdates({ 'tvmaze:1': radar }, updates)[0].updates,
    ).toHaveLength(2)
  })

  it('renders the tracked show summary and acknowledges only the rendered snapshot IDs', () => {
    const onAcknowledge = vi.fn()
    const checkedAt = new Date(2026, 10, 24, 9, 5).toISOString()
    const updates = {
      'tvmaze:1:4': item(
        'tvmaze:1:4',
        {
          type: 'DATE_CHANGED',
          targetSeasonNumber: 2,
          previousPremiereDate: '2027-01-15',
          premiereDate: '2027-02-07',
          occurredAt: checkedAt,
        },
        checkedAt,
      ),
    }
    render(
      <MemoryRouter>
        <SeasonUpdatesView
          groups={groupUnseenUpdates({ 'tvmaze:1': radar }, updates)}
          acknowledging={false}
          error={null}
          onAcknowledge={onAcknowledge}
          today="2026-11-24"
        />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Example' })).toBeTruthy()
    expect(
      screen.getByRole('img', { name: 'Example poster' }).getAttribute('src'),
    ).toBe(radar.show.posterUrl)
    expect(
      screen
        .getByText('Season 2 · 2027-02-07')
        .classList.contains('premiere-date'),
    ).toBe(false)
    expect(screen.getByText('PREMIERE DATE CHANGED')).toBeTruthy()
    expect(screen.getByText('January 15, 2027 → February 7, 2027')).toBeTruthy()
    expect(
      screen.getByText('Source: TVmaze · checked 2026-11-24 09:05'),
    ).toBeTruthy()
    expect(
      screen.getByRole('link', { name: /Example/ }).getAttribute('href'),
    ).toBe('/show/1?from=updates')
    fireEvent.click(screen.getByRole('button', { name: 'Mark all as seen' }))
    expect(onAcknowledge).toHaveBeenCalledWith(['tvmaze:1:4'])
  })

  it('shows current V4 tracking above its historical season event', () => {
    const current: RadarRecordV4 = {
      schemaVersion: 4,
      revision: 5,
      show: radar.show,
      initialized: true,
      checkedAt: '2026-11-24T12:00:00.000Z',
      lastSuccessfulCheckDate: '2026-11-24',
      lastStartedSeason: {
        providerSeasonId: 'season-4',
        number: 4,
        premiereDate: '2026-11-20',
        endDate: null,
        episodeOrder: null,
      },
      targetSeasonNumber: 5,
      targetSeason: {
        providerSeasonId: 'season-5',
        number: 5,
        premiereDate: null,
        endDate: null,
        episodeOrder: null,
      },
      state: 'SEASON_LISTED_DATE_TBA',
    }
    const update = item(
      'tvmaze:1:5',
      {
        type: 'DATE_FOUND',
        targetSeasonNumber: 4,
        premiereDate: '2026-11-20',
        occurredAt: '2026-11-24T12:00:00.000Z',
      },
      '2026-11-24T12:00:00.000Z',
    )
    render(
      <MemoryRouter>
        <SeasonUpdatesView
          groups={groupUnseenUpdates(
            { 'tvmaze:1': current },
            { [update.id]: update },
          )}
          acknowledging={false}
          error={null}
          onAcknowledge={vi.fn()}
          today="2026-11-24"
        />
      </MemoryRouter>,
    )

    expect(screen.getByText('Season 5 · date TBA')).toBeTruthy()
    expect(
      screen.getByText('Season 4 premiered on November 20, 2026'),
    ).toBeTruthy()
  })

  it('renders past found, today, withdrawn, and caught-up states', () => {
    const noop = vi.fn()
    const cases: RadarUpdateItem['event'][] = [
      {
        type: 'DATE_FOUND',
        targetSeasonNumber: 2,
        premiereDate: '2020-01-01',
        occurredAt: '2026-11-24T12:00:00Z',
      },
      {
        type: 'DATE_WITHDRAWN',
        targetSeasonNumber: 2,
        previousPremiereDate: '2027-01-15',
        occurredAt: '2026-11-24T12:00:00Z',
      },
    ]
    for (const [index, event] of cases.entries()) {
      const rendered = render(
        <MemoryRouter>
          <SeasonUpdatesView
            groups={groupUnseenUpdates(
              { 'tvmaze:1': radar },
              {
                [`tvmaze:1:${index + 2}`]: item(
                  `tvmaze:1:${index + 2}`,
                  event,
                  '2026-11-24T12:00:00Z',
                ),
              },
            )}
            acknowledging={false}
            error={null}
            onAcknowledge={noop}
          />
        </MemoryRouter>,
      )
      expect(
        screen.getByText(
          index === 0 ? 'PREMIERE DATE ADDED' : 'PREMIERE DATE WITHDRAWN',
        ),
      ).toBeTruthy()
      expect(
        screen.getByText(
          index === 0
            ? 'Season 2 premiered on January 1, 2020'
            : 'Previously: January 15, 2027',
        ),
      ).toBeTruthy()
      rendered.unmount()
    }
    render(
      <MemoryRouter>
        <SeasonUpdatesView
          groups={[]}
          acknowledging={false}
          error={null}
          onAcknowledge={noop}
        />
      </MemoryRouter>,
    )
    expect(screen.getByText("You're all caught up")).toBeTruthy()
    const backLink = screen.getByRole('link', { name: 'Back to Tracked' })
    expect(
      screen.getByRole('region', { name: "You're all caught up" })
        .firstElementChild,
    ).toBe(backLink)
    expect(backLink.getAttribute('href')).toBe('/tracked')
  })

  it('labels a premiere today and returns to Tracked without acknowledging', () => {
    const onAcknowledge = vi.fn()
    const foundToday = item(
      'tvmaze:1:4',
      {
        type: 'DATE_FOUND',
        targetSeasonNumber: 2,
        premiereDate: '2026-11-24',
        occurredAt: '2026-11-24T12:00:00Z',
      },
      '2026-11-24T12:00:00Z',
    )
    const router = createMemoryRouter(
      [
        {
          path: '/tracked',
          element: (
            <SeasonUpdatesView
              groups={groupUnseenUpdates(
                { 'tvmaze:1': radar },
                { [foundToday.id]: foundToday },
              )}
              acknowledging={false}
              error={null}
              onAcknowledge={onAcknowledge}
              today="2026-11-24"
            />
          ),
        },
      ],
      { initialEntries: ['/tracked?view=updates'] },
    )
    render(<RouterProvider router={router} />)
    expect(screen.getByText('PREMIERES TODAY')).toBeTruthy()
    expect(
      screen.getByText('November 24, 2026').classList.contains('premiere-date'),
    ).toBe(true)
    const backLink = screen.getByRole('link', { name: 'Back to Tracked' })
    expect(
      screen.getByRole('region', { name: 'What changed' }).firstElementChild,
    ).toBe(backLink)
    fireEvent.click(backLink)
    expect(router.state.location.pathname).toBe('/tracked')
    expect(router.state.location.search).toBe('')
    expect(onAcknowledge).not.toHaveBeenCalled()
  })
})
