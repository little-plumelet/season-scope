// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react'
import {
  createMemoryRouter,
  MemoryRouter,
  Route,
  RouterProvider,
  Routes,
} from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DiscoverySnapshot } from '../../domain'
import { tvmazeClient } from '../../providers/tvmaze'
import { readRadarState } from '../../storage/radarStateRepository'
import { installChromeMock, resetChromeMock } from '../../test/chrome.mock'
import { ShowPage } from './ShowPage'

vi.mock('../../providers/tvmaze', () => ({
  tvmazeClient: { getDiscoverySnapshot: vi.fn() },
}))
vi.mock('../../storage/radarStateRepository', async (importOriginal) => ({
  ...(await importOriginal()),
  readRadarState: vi.fn(),
}))
beforeEach(() => {
  installChromeMock()
  vi.mocked(readRadarState).mockResolvedValue({
    schemaVersion: 1,
    radars: {},
    updates: {},
  })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.clearAllMocks()
  resetChromeMock()
})

describe('tracked show details', () => {
  it('clears the previous show and error when navigating between show routes', async () => {
    const snapshot = (
      providerId: string,
      title: string,
    ): DiscoverySnapshot => ({
      show: {
        provider: 'tvmaze',
        providerId,
        title,
        status: 'running',
        externalIds: {},
      },
      seasons: [],
      state: 'WAITING_FOR_SEASON',
      checkedAt: '2026-11-24T12:00:00Z',
    })
    let rejectShow: (error: Error) => void = () => undefined
    let resolveShow: (show: DiscoverySnapshot) => void = () => undefined
    vi.spyOn(tvmazeClient, 'getDiscoverySnapshot')
      .mockResolvedValueOnce(snapshot('1', 'First Show'))
      .mockReturnValueOnce(
        new Promise((_, reject) => {
          rejectShow = reject
        }),
      )
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveShow = resolve
        }),
      )
    const router = createMemoryRouter(
      [{ path: '/show/:id', element: <ShowPage /> }],
      { initialEntries: ['/show/1'] },
    )
    render(<RouterProvider router={router} />)
    expect(
      await screen.findByRole('heading', { name: 'First Show' }),
    ).toBeTruthy()

    await act(() => router.navigate('/show/2'))
    expect(screen.getByText('Loading…')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'First Show' })).toBeNull()
    await act(() => {
      rejectShow(new Error('Show unavailable.'))
      return Promise.resolve()
    })
    expect(screen.getByRole('alert').textContent).toBe('Show unavailable.')

    await act(() => router.navigate('/show/3'))
    expect(screen.getByText('Loading…')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    await act(() => {
      resolveShow(snapshot('3', 'Third Show'))
      return Promise.resolve()
    })
    expect(screen.getByRole('heading', { name: 'Third Show' })).toBeTruthy()
  })

  it('uses the canonical Radar snapshot instead of bypassing update creation with a provider read', async () => {
    const providerRead = vi.spyOn(tvmazeClient, 'getDiscoverySnapshot')
    vi.mocked(readRadarState).mockResolvedValue({
      schemaVersion: 1,
      radars: {
        'tvmaze:1': {
          schemaVersion: 3,
          revision: 2,
          show: {
            provider: 'tvmaze',
            providerId: '1',
            title: 'Stored Show',
            status: 'running',
            externalIds: {},
          },
          targetSeason: {
            providerSeasonId: '2',
            number: 2,
            premiereDate: '2027-01-15',
            endDate: null,
            episodeOrder: null,
          },
          targetSeasonNumber: 2,
          state: 'DATE_FOUND',
          initialized: true,
          checkedAt: '2026-11-24T12:00:00Z',
        },
      },
      updates: {},
    })

    render(
      <MemoryRouter initialEntries={['/show/1?from=updates']}>
        <Routes>
          <Route path="/show/:id" element={<ShowPage />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByText('Season 2 · 2027-01-15')).toBeTruthy()
    expect(
      screen
        .getByRole('link', { name: 'Back to Updates' })
        .getAttribute('href'),
    ).toContain('/tracked?view=updates')
    expect(providerRead).not.toHaveBeenCalled()
  })

  it.each(['tracked', 'updates'])(
    'shows an airing tracked season and completed premiere tracking in details from %s',
    async (source) => {
      const providerRead = vi.spyOn(tvmazeClient, 'getDiscoverySnapshot')
      vi.setSystemTime(new Date(2026, 10, 24, 12))
      vi.mocked(readRadarState).mockResolvedValue({
        schemaVersion: 1,
        radars: {
          'tvmaze:1': {
            schemaVersion: 3,
            revision: 2,
            show: {
              provider: 'tvmaze',
              providerId: '1',
              title: 'Stored Show',
              status: 'running',
              externalIds: {},
            },
            targetSeason: {
              providerSeasonId: '2',
              number: 2,
              premiereDate: '2026-11-01',
              endDate: '2026-12-01',
              episodeOrder: null,
            },
            targetSeasonNumber: 2,
            state: 'ARCHIVED',
            initialized: true,
            checkedAt: '2026-11-24T12:00:00Z',
          },
        },
        updates: {},
      })

      render(
        <MemoryRouter initialEntries={[`/show/1?from=${source}`]}>
          <Routes>
            <Route path="/show/:id" element={<ShowPage />} />
          </Routes>
        </MemoryRouter>,
      )

      expect(await screen.findByText('Season 2 is airing now')).toBeTruthy()
      expect(screen.queryByText('Premiere date tracking ended')).toBeNull()
      expect(screen.queryByText(/Archived|no future season listed/)).toBeNull()
      expect(providerRead).not.toHaveBeenCalled()
    },
  )

  it('updates open V4 details from storage without reloading the page', async () => {
    const base = {
      schemaVersion: 4 as const,
      revision: 1,
      show: {
        provider: 'tvmaze' as const,
        providerId: '1',
        title: 'Stored Show',
        status: 'running' as const,
        externalIds: {},
      },
      initialized: true as const,
      checkedAt: '2026-11-24T12:00:00.000Z',
      lastSuccessfulCheckDate: '2026-11-24',
      lastStartedSeason: {
        providerSeasonId: '3',
        number: 3,
        premiereDate: '2026-11-01',
        endDate: '2026-12-01',
        episodeOrder: null,
      },
    }
    const waiting = { ...base, state: 'WAITING_FOR_SEASON' as const }
    vi.mocked(readRadarState).mockResolvedValue({
      schemaVersion: 1,
      radars: { 'tvmaze:1': waiting },
      updates: {},
    })
    render(
      <MemoryRouter initialEntries={['/show/1?from=tracked']}>
        <Routes>
          <Route path="/show/:id" element={<ShowPage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Watching for Season 4')).toBeTruthy()

    const dated = {
      ...base,
      revision: 2,
      state: 'DATE_FOUND' as const,
      targetSeasonNumber: 4,
      targetSeason: {
        providerSeasonId: '4',
        number: 4,
        premiereDate: '2027-02-01',
        endDate: null,
        episodeOrder: null,
      },
    }
    await act(
      () =>
        new Promise<void>((resolve) => {
          chrome.storage.local.set(
            {
              radarStateV1: {
                schemaVersion: 1,
                radars: { 'tvmaze:1': dated },
                updates: {},
              },
            },
            resolve,
          )
        }),
    )
    expect(await screen.findByText('Season 4 · 2027-02-01')).toBeTruthy()
    expect(screen.queryByText('Watching for Season 4')).toBeNull()

    const providerSnapshot: DiscoverySnapshot = {
      show: base.show,
      seasons: [],
      state: 'WAITING_FOR_SEASON',
      checkedAt: '2026-11-24T13:00:00.000Z',
    }
    vi.spyOn(tvmazeClient, 'getDiscoverySnapshot').mockResolvedValue(
      providerSnapshot,
    )
    vi.mocked(readRadarState).mockResolvedValue({
      schemaVersion: 1,
      radars: {},
      updates: {},
    })
    await act(
      () =>
        new Promise<void>((resolve) => {
          chrome.storage.local.set(
            {
              radarStateV1: { schemaVersion: 1, radars: {}, updates: {} },
            },
            resolve,
          )
        }),
    )
    expect(await screen.findByText('Next season not listed yet')).toBeTruthy()
  })
})
