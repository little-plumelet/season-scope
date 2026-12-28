// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  DiscoverySnapshot,
  RadarId,
  RadarRecord,
  RadarShow,
} from './domain'
import type { RadarCommand, RadarCommandResult } from './background/commands'
import App from './App'
import { RADAR_STATE_KEY } from './storage/radarStateRepository'
import {
  installChromeMock,
  resetChromeMock,
  seedStore,
} from './test/chrome.mock'

const mocks = vi.hoisted(() => ({
  getDiscoverySnapshot: vi.fn(),
  listLegacyMigrationReviews: vi.fn(),
  searchShows: vi.fn(),
  sendRadarCommand: vi.fn(),
  scrollIntoView: vi.fn(),
}))

vi.mock('./providers/tvmaze', () => ({
  tvmazeClient: {
    getDiscoverySnapshot: mocks.getDiscoverySnapshot,
    searchShows: mocks.searchShows,
  },
}))

vi.mock('./storage/radarRepository', () => ({
  listLegacyMigrationReviews: mocks.listLegacyMigrationReviews,
}))

vi.mock('./background/commands', () => ({
  sendRadarCommand: mocks.sendRadarCommand,
}))

const show: RadarShow = {
  provider: 'tvmaze',
  providerId: '100',
  title: 'The Bear',
  premiered: '2022-06-23',
  status: 'running',
  posterUrl: 'https://static.tvmaze.com/uploads/images/the-bear.jpg',
  externalIds: { imdb: 'tt14452776' },
}

const discovery: DiscoverySnapshot = {
  show,
  seasons: [
    {
      providerSeasonId: 'season-5',
      number: 5,
      premiereDate: '2027-06-24',
      endDate: null,
      episodeOrder: null,
    },
  ],
  nextSeason: {
    providerSeasonId: 'season-5',
    number: 5,
    premiereDate: '2027-06-24',
    endDate: null,
    episodeOrder: null,
  },
  state: 'DATE_FOUND',
  checkedAt: '2026-11-11T18:00:00.000Z',
}

function recordFromDiscovery(value: DiscoverySnapshot): RadarRecord {
  return {
    schemaVersion: 3,
    revision: 0,
    show: value.show,
    targetSeasonNumber: value.nextSeason?.number,
    targetSeason: value.nextSeason,
    state: value.state,
    initialized: true,
    checkedAt: value.checkedAt,
  }
}

describe('SPA flow', () => {
  let stored: Array<[RadarId, RadarRecord]>

  beforeEach(() => {
    installChromeMock()
    window.location.hash = '#/'
    stored = []
    mocks.searchShows.mockReset().mockResolvedValue([show])
    mocks.scrollIntoView.mockReset()
    window.HTMLElement.prototype.scrollIntoView = mocks.scrollIntoView
    mocks.getDiscoverySnapshot.mockReset().mockResolvedValue(discovery)
    mocks.listLegacyMigrationReviews.mockReset().mockResolvedValue([])
    seedStore({
      [RADAR_STATE_KEY]: { schemaVersion: 1, radars: {}, updates: {} },
    })
    mocks.sendRadarCommand
      .mockReset()
      .mockImplementation(
        (command: RadarCommand): Promise<RadarCommandResult> => {
          if (command.type === 'ADD_RADAR') {
            const record = recordFromDiscovery(command.discovery)
            stored = [[`tvmaze:${command.discovery.show.providerId}`, record]]
            return new Promise((resolve) => {
              chrome.storage.local.set(
                {
                  [RADAR_STATE_KEY]: {
                    schemaVersion: 1,
                    radars: Object.fromEntries(stored),
                    updates: {},
                  },
                },
                () => resolve({ ok: true, radar: record }),
              )
            })
          }
          if (command.type === 'REMOVE_RADAR') {
            stored = stored.filter(([id]) => id !== command.radarId)
            seedStore({
              [RADAR_STATE_KEY]: {
                schemaVersion: 1,
                radars: Object.fromEntries(stored),
                updates: {},
              },
            })
          }
          return Promise.resolve({ ok: true })
        },
      )
  })

  afterEach(() => {
    cleanup()
    resetChromeMock()
    vi.clearAllMocks()
  })

  it('searches, opens, tracks, reopens, refreshes, and removes a Radar', async () => {
    render(<App />)

    expect(screen.getByText(/Searches go directly to TVmaze/i)).toBeTruthy()

    fireEvent.change(screen.getByRole('textbox', { name: 'Series name' }), {
      target: { value: 'The Bear' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Search' }))

    const searchResult = await screen.findByRole('link', { name: /The Bear/ })
    await waitFor(() =>
      expect(mocks.scrollIntoView).toHaveBeenCalledWith({
        behavior: 'smooth',
        block: 'start',
      }),
    )
    expect(
      screen.getByRole('img', { name: 'The Bear poster' }).getAttribute('src'),
    ).toBe(show.posterUrl)
    fireEvent.click(searchResult)

    expect(await screen.findByText('Next: Season 5 · 2027-06-24')).toBeTruthy()
    const trackButton = screen.getByRole('button', {
      name: 'Track show',
    })
    await waitFor(() =>
      expect(trackButton.hasAttribute('disabled')).toBe(false),
    )
    fireEvent.click(trackButton)
    expect(
      await screen.findByRole('button', { name: 'Tracking started' }),
    ).toBeTruthy()
    expect(screen.getByText('Season 5 · 2027-06-24')).toBeTruthy()

    fireEvent.click(screen.getByRole('link', { name: 'Tracked' }))
    expect(await screen.findByText('The Bear')).toBeTruthy()

    fireEvent.click(screen.getByRole('link', { name: 'Open The Bear details' }))
    expect(
      await screen.findByRole('link', { name: 'Back to Tracked' }),
    ).toBeTruthy()
    expect(
      await screen.findByRole('button', { name: 'Already tracked' }),
    ).toBeTruthy()

    fireEvent.click(screen.getByRole('link', { name: 'Back to Tracked' }))

    cleanup()
    window.location.hash = '#/tracked'
    render(<App />)
    expect(await screen.findByText('The Bear')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Refresh now' }))
    await waitFor(() =>
      expect(mocks.sendRadarCommand).toHaveBeenCalledWith({
        type: 'REFRESH_RADARS',
      }),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(screen.queryByText('The Bear')).toBeNull())
    expect(stored).toEqual([])
  })

  it('opens Search from the About page on first launch', async () => {
    window.location.hash = '#/about'
    render(<App />)

    fireEvent.click(screen.getByRole('link', { name: 'Search shows' }))

    expect(
      await screen.findByRole('textbox', { name: 'Series name' }),
    ).toBeTruthy()
    expect(window.location.hash).toBe('#/')
  })

  it('updates pin instructions in place and ignores a stale settings read', async () => {
    window.location.hash = '#/about'
    const initial = Promise.resolve({ isOnToolbar: false })
    const addListener =
      vi.fn<typeof chrome.action.onUserSettingsChanged.addListener>()
    const removeListener = vi.fn()
    Object.assign(chrome.action, {
      getUserSettings: () => initial,
      onUserSettingsChanged: { addListener, removeListener },
    })
    render(<App />)
    const notify = addListener.mock.calls[0][0]
    const status = screen.getByRole('status')
    const search = screen.getByRole('link', { name: 'Search shows' })
    expect(
      status.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    await act(async () => {
      notify({ isOnToolbar: true })
      await initial
    })
    expect(status.textContent).toContain('Pinned to the toolbar')
    expect(screen.queryByText('pin icon')).toBeNull()
    act(() => notify({ isOnToolbar: false }))
    expect(screen.getByText('pin icon')).toBeTruthy()
    fireEvent.click(search)
    expect(removeListener).toHaveBeenCalledWith(notify)
  })

  it('reads the initial pin state and falls back to instructions if a focus refresh fails', async () => {
    window.location.hash = '#/about'
    const getUserSettings = vi
      .fn()
      .mockResolvedValueOnce({ isOnToolbar: true })
      .mockRejectedValueOnce(new Error('Settings unavailable'))
    Object.assign(chrome.action, { getUserSettings })
    render(<App />)
    expect(await screen.findByText(/Pinned to the toolbar/)).toBeTruthy()
    fireEvent.focus(window)
    expect(await screen.findByText('pin icon')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Search shows' })).toBeTruthy()
  })

  it('shows a single attribution and privacy footer only on About', () => {
    window.location.hash = '#/about'
    render(<App />)
    const footer = within(screen.getByRole('contentinfo'))
    expect(footer.getByRole('link', { name: 'TVmaze' })).toBeTruthy()
    expect(
      footer.getByRole('link', { name: 'CC BY-SA licensing terms' }),
    ).toBeTruthy()
    expect(
      screen.getAllByRole('link', { name: /privacy notice/i }),
    ).toHaveLength(1)
    expect(footer.queryByRole('link', { name: 'About product' })).toBeNull()

    fireEvent.click(screen.getByRole('link', { name: 'Search shows' }))
    const searchFooter = within(screen.getByRole('contentinfo'))
    expect(
      searchFooter.getByRole('link', { name: 'About product' }),
    ).toBeTruthy()
    expect(
      searchFooter.getByRole('link', { name: 'Privacy notice' }),
    ).toBeTruthy()
  })

  it('exposes attribution, licensing, and privacy routes', async () => {
    render(<App />)

    fireEvent.click(screen.getByRole('link', { name: 'About' }))
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Keep track of upcoming seasons.',
      }),
    ).toBeTruthy()
    expect(screen.getByText(/Follow up to 5 shows/)).toBeTruthy()
    expect(
      screen.getByRole('heading', { name: 'Pin to see toolbar alerts' }),
    ).toBeTruthy()
    expect(screen.getByText('Extensions', { exact: true })).toBeTruthy()
    expect(screen.getByText('pin icon', { exact: true })).toBeTruthy()
    expect(
      screen.getByRole('link', { name: 'TVmaze' }).getAttribute('href'),
    ).toBe('https://www.tvmaze.com')
    expect(
      screen
        .getByRole('link', { name: 'CC BY-SA licensing terms' })
        .getAttribute('href'),
    ).toBe('https://www.tvmaze.com/api#licensing')

    fireEvent.click(
      screen.getByRole('link', { name: 'Read the privacy notice' }),
    )
    expect(await screen.findByRole('heading', { name: 'Privacy' })).toBeTruthy()
    expect(
      screen.getByText(
        /no account, backend, payment, cloud sync, or analytics/i,
      ),
    ).toBeTruthy()
  })
})
