import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RADAR_STATE_KEY } from '../../storage/radarStateRepository'
import {
  forceStorageError,
  getTabActivity,
  installChromeMock,
  resetChromeMock,
  seedStore,
  seedTab,
} from '../../test/chrome.mock'
import { openOrFocusAppTab } from '../openAppTab'

function seedUpdates() {
  seedStore({
    [RADAR_STATE_KEY]: {
      schemaVersion: 1,
      radars: {
        'tvmaze:1': {
          schemaVersion: 3,
          revision: 2,
          show: {
            provider: 'tvmaze',
            providerId: '1',
            title: 'Example',
            status: 'running',
            externalIds: {},
          },
          state: 'DATE_FOUND',
          initialized: true,
        },
      },
      updates: {
        'tvmaze:1:2': {
          id: 'tvmaze:1:2',
          radarId: 'tvmaze:1',
          radarRevision: 2,
          event: {
            type: 'DATE_FOUND',
            targetSeasonNumber: 2,
            premiereDate: '2027-01-15',
            occurredAt: '2026-11-24T12:00:00Z',
          },
          createdAt: '2026-11-24T12:00:00Z',
        },
      },
    },
  })
}

beforeEach(installChromeMock)
afterEach(resetChromeMock)

describe('action navigation', () => {
  it('opens Updates for unseen events without acknowledging them', async () => {
    seedUpdates()
    await openOrFocusAppTab()
    expect(getTabActivity().created[0].url).toBe(
      'chrome-extension://test/index.html#/tracked?view=updates',
    )
  })

  it('updates and focuses an existing app tab only when updates exist', async () => {
    seedUpdates()
    seedTab({
      id: 7,
      windowId: 3,
      url: 'chrome-extension://test/index.html#/about',
    })
    await chrome.storage.session.set({ seasonScopeAppTabId: 7 })
    await openOrFocusAppTab()
    expect(getTabActivity().updated[0]).toEqual({
      tabId: 7,
      properties: {
        active: true,
        url: 'chrome-extension://test/index.html#/tracked?view=updates',
      },
    })
    expect(getTabActivity().focusedWindows).toEqual([3])
  })

  it('preserves the existing route when there are no unseen events', async () => {
    seedTab({
      id: 7,
      windowId: 3,
      url: 'chrome-extension://test/index.html#/about',
    })
    await chrome.storage.session.set({ seasonScopeAppTabId: 7 })
    await openOrFocusAppTab()
    expect(getTabActivity().updated[0].properties).toEqual({ active: true })
  })

  it('does not focus a saved tab that navigated away from seasonScope', async () => {
    seedTab({ id: 7, windowId: 3, url: 'https://example.com/' })
    await chrome.storage.session.set({ seasonScopeAppTabId: 7 })
    await openOrFocusAppTab()
    expect(getTabActivity().created[0].url).toBe(
      'chrome-extension://test/index.html#/',
    )
    expect(getTabActivity().updated).toEqual([])
  })

  it('uses Home without clearing state when update storage cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    forceStorageError('unavailable')
    await openOrFocusAppTab()
    expect(getTabActivity().created[0].url).toBe(
      'chrome-extension://test/index.html#/',
    )
  })
})
