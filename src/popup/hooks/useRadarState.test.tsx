// @vitest-environment jsdom

import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { RadarStateStore } from '../../domain'
import { RADAR_STATE_KEY } from '../../storage/radarStateRepository'
import {
  deferNextStorageGet,
  getPendingStorageGetCount,
  installChromeMock,
  releasePendingStorageGets,
  resetChromeMock,
  seedStore,
} from '../../test/chrome.mock'
import { useRadarState } from './useRadarState'

const initial: RadarStateStore = { schemaVersion: 1, radars: {}, updates: {} }
const newer: RadarStateStore = {
  schemaVersion: 1,
  radars: {
    'tvmaze:1': {
      schemaVersion: 3,
      revision: 1,
      show: {
        provider: 'tvmaze',
        providerId: '1',
        title: 'New',
        status: 'running',
        externalIds: {},
      },
      state: 'WAITING_FOR_SEASON',
      initialized: true,
    },
  },
  updates: {},
}

beforeEach(installChromeMock)
afterEach(() => {
  cleanup()
  resetChromeMock()
})

describe('live Radar state query', () => {
  it('returns the outcome of an explicit retry', async () => {
    seedStore({ [RADAR_STATE_KEY]: { broken: true } })
    const { result } = renderHook(() => useRadarState())
    await waitFor(() => expect(result.current.error).toBeTruthy())

    await act(async () => {
      expect(await result.current.reload()).toBe(false)
    })

    seedStore({ [RADAR_STATE_KEY]: newer })
    await act(async () => {
      expect(await result.current.reload()).toBe(true)
    })
    expect(result.current.error).toBeNull()
    expect(result.current.store).toEqual(newer)
  })

  it('keeps a subscription update when an older initial read resolves later', async () => {
    seedStore({ [RADAR_STATE_KEY]: initial })
    deferNextStorageGet()
    const { result } = renderHook(() => useRadarState())
    await waitFor(() => expect(getPendingStorageGetCount()).toBe(1))

    await new Promise<void>((resolve) => {
      chrome.storage.local.set({ [RADAR_STATE_KEY]: newer }, resolve)
    })
    await waitFor(() => expect(result.current.store).toEqual(newer))

    releasePendingStorageGets()
    await Promise.resolve()
    expect(result.current.store).toEqual(newer)
  })

  it('unsubscribes cleanly on unmount', async () => {
    seedStore({ [RADAR_STATE_KEY]: initial })
    const { result, unmount } = renderHook(() => useRadarState())
    await waitFor(() => expect(result.current.store).toEqual(initial))
    unmount()
    await new Promise<void>((resolve) => {
      chrome.storage.local.set({ [RADAR_STATE_KEY]: newer }, resolve)
    })
  })
})
