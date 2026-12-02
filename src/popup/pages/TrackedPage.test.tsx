// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RadarRecord } from '../../domain'
import {
  sendRadarCommand,
  type RadarCommandResult,
} from '../../background/commands'
import { listLegacyMigrationReviews } from '../../storage/radarRepository'
import { TrackedPage } from './TrackedPage'

const mocks = vi.hoisted(() => ({ useRadarState: vi.fn() }))

vi.mock('../../storage/radarRepository', () => ({
  listLegacyMigrationReviews: vi.fn(),
}))

vi.mock('../hooks/useRadarState', () => ({
  useRadarState: mocks.useRadarState,
}))

vi.mock('../../background/commands', () => ({
  sendRadarCommand: vi.fn(),
}))

const radar: RadarRecord = {
  schemaVersion: 3,
  revision: 4,
  show: {
    provider: 'tvmaze',
    providerId: '123',
    title: 'Numbering Trouble',
    status: 'running',
    externalIds: {},
  },
  targetSeasonNumber: 3,
  state: 'WAITING_FOR_SEASON',
  initialized: true,
  checkedAt: '2026-11-11T18:00:00.000Z',
  needsReview: true,
  lastError: {
    code: 'NETWORK',
    message: 'TVmaze is temporarily unavailable.',
    occurredAt: '2026-11-11T18:00:00.000Z',
  },
}

describe('TrackedPage', () => {
  beforeEach(() => {
    mocks.useRadarState.mockReturnValue({
      store: {
        schemaVersion: 1,
        radars: { 'tvmaze:123': radar },
        updates: {},
      },
      error: null,
      reload: vi.fn(),
    })
    vi.mocked(listLegacyMigrationReviews).mockResolvedValue([
      {
        legacyId: 99,
        title: 'Legacy Show',
        reason: 'Multiple exact-title TVmaze matches require review.',
      },
    ])
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  it('shows provider errors, renumbering review, and migration review', async () => {
    render(
      <MemoryRouter>
        <TrackedPage />
      </MemoryRouter>,
    )

    expect(
      await screen.findByText('Needs review — season numbering changed'),
    ).toBeTruthy()
    expect(
      screen.getByText('Last check failed: TVmaze is temporarily unavailable.'),
    ).toBeTruthy()
    expect(screen.getByText('Legacy shows need attention')).toBeTruthy()
    expect(screen.getByText('Legacy Show')).toBeTruthy()
    expect(
      screen.getByText('Multiple exact-title TVmaze matches require review.'),
    ).toBeTruthy()
  })

  it('exposes the refresh action and its busy state with an accessible name', async () => {
    let finishRefresh: (result: RadarCommandResult) => void = () => undefined
    vi.mocked(sendRadarCommand).mockReturnValueOnce(
      new Promise((resolve) => {
        finishRefresh = resolve
      }),
    )
    render(
      <MemoryRouter>
        <TrackedPage />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Refresh now' }))

    const button = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Refreshing…',
      busy: true,
    })
    expect(button.disabled).toBe(true)
    expect(sendRadarCommand).toHaveBeenCalledWith({ type: 'REFRESH_RADARS' })

    finishRefresh({ ok: true })
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Refresh now', busy: false }),
      ).toBe(button)
      expect(button.disabled).toBe(false)
    })
  })

  it('shows loading and failure feedback when retrying saved data', async () => {
    vi.useFakeTimers()
    const reload = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true)
    mocks.useRadarState.mockReturnValue({
      store: null,
      error: 'Your local Radar data could not be read.',
      reload,
    })
    render(
      <MemoryRouter>
        <TrackedPage />
      </MemoryRouter>,
    )

    const retry = screen.getByRole('button', { name: 'Try again' })
    const retryStatus = screen.getByRole('status')
    expect(retryStatus.textContent).toBe('')
    expect(retry.querySelector('[aria-hidden="true"]')).toBeNull()
    fireEvent.click(retry)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(
      screen
        .getByRole('button', { name: 'Retrying…', busy: true })
        .querySelector('[aria-hidden="true"]'),
    ).toBeTruthy()
    expect(
      screen.getByRole<HTMLButtonElement>('button', {
        name: 'Reset local Radar data',
      }).disabled,
    ).toBe(true)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(499)
    })
    expect(
      screen.getByRole('button', { name: 'Retrying…', busy: true }),
    ).toBeTruthy()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(screen.getByRole('status')).toBe(retryStatus)
    expect(retryStatus.textContent).toBe(
      'Retry failed. Your saved data was kept.',
    )
    const retryAfterFailure = screen.getByRole('button', {
      name: 'Try again',
      busy: false,
    })
    expect(retryAfterFailure.querySelector('[aria-hidden="true"]')).toBeNull()
    fireEvent.click(retryAfterFailure)
    mocks.useRadarState.mockReturnValue({
      store: {
        schemaVersion: 1,
        radars: { 'tvmaze:123': radar },
        updates: {},
      },
      error: null,
      reload,
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(screen.getByText('Numbering Trouble')).toBeTruthy()
    expect(reload).toHaveBeenCalledTimes(2)
    expect(sendRadarCommand).not.toHaveBeenCalled()
  })

  it('resets on the first click and allows a retry after an error', async () => {
    const reload = vi.fn()
    mocks.useRadarState.mockReturnValue({
      store: null,
      error: 'Your local Radar data could not be read.',
      reload,
    })
    let finishReset: (result: RadarCommandResult) => void = () => undefined
    vi.mocked(sendRadarCommand)
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finishReset = resolve
        }),
      )
      .mockResolvedValueOnce({ ok: true })
    render(
      <MemoryRouter>
        <TrackedPage />
      </MemoryRouter>,
    )

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Reset local Radar data',
        description:
          /permanently deletes all tracked shows and their update history/,
      }),
    )
    expect(sendRadarCommand).toHaveBeenCalledWith({ type: 'RESET_RADAR_STATE' })
    const pendingButton = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Resetting…',
    })
    expect(pendingButton.disabled).toBe(true)
    fireEvent.click(pendingButton)
    expect(sendRadarCommand).toHaveBeenCalledTimes(1)

    finishReset({ ok: false, code: 'FAILED', message: 'Reset failed.' })
    expect(await screen.findByText('Reset failed.')).toBeTruthy()
    fireEvent.click(
      screen.getByRole('button', { name: 'Reset local Radar data' }),
    )
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
    expect(sendRadarCommand).toHaveBeenCalledTimes(2)
  })
})
