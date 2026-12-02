import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { RadarStateStore, RadarUpdateItem } from '../../domain'
import { RADAR_STATE_KEY } from '../../storage/radarStateRepository'
import {
  getActionStateCalls,
  installChromeMock,
  resetChromeMock,
  seedStore,
} from '../../test/chrome.mock'
import {
  badgeText,
  countUnseenRadars,
  recoverBadge,
  synchronizeBadgeFromState,
} from '../badge'

function update(
  radarId: `tvmaze:${string}`,
  revision: number,
  seen = false,
): RadarUpdateItem {
  return {
    id: `${radarId}:${revision}`,
    radarId,
    radarRevision: revision,
    event: {
      type: 'DATE_FOUND',
      targetSeasonNumber: 2,
      premiereDate: '2027-01-15',
      occurredAt: '2026-11-24T12:00:00Z',
    },
    createdAt: '2026-11-24T12:00:00Z',
    ...(seen ? { seenAt: '2026-11-24T13:00:00Z' } : {}),
  }
}

beforeEach(installChromeMock)
afterEach(resetChromeMock)

describe('update badge', () => {
  it('counts distinct Radars rather than event rows', () => {
    const updates = {
      a: update('tvmaze:1', 2),
      b: update('tvmaze:1', 3),
      c: update('tvmaze:2', 2),
      d: update('tvmaze:3', 2, true),
    }
    expect(countUnseenRadars(updates)).toBe(2)
  })

  it.each([
    [0, ''],
    [1, '1'],
    [2, '2'],
    [10, '9+'],
  ])('formats %i as %s', (count, expected) => {
    expect(badgeText(count)).toBe(expected)
  })

  it('sets singular, plural, and default action titles', async () => {
    const base: RadarStateStore = { schemaVersion: 1, radars: {}, updates: {} }
    await synchronizeBadgeFromState(base)
    await synchronizeBadgeFromState({
      ...base,
      updates: { a: update('tvmaze:1', 2) },
    })
    await synchronizeBadgeFromState({
      ...base,
      updates: { a: update('tvmaze:1', 2), b: update('tvmaze:2', 2) },
    })
    expect(getActionStateCalls().titles).toEqual([
      'Open seasonScope',
      '1 season update',
      '2 season updates',
    ])
  })

  it('recovers badge state from storage after a worker restart', async () => {
    const stored = {
      schemaVersion: 1 as const,
      radars: {
        'tvmaze:1': {
          schemaVersion: 3 as const,
          revision: 2,
          show: {
            provider: 'tvmaze' as const,
            providerId: '1',
            title: 'One',
            status: 'running' as const,
            externalIds: {},
          },
          state: 'DATE_FOUND' as const,
          initialized: true,
        },
        'tvmaze:2': {
          schemaVersion: 3 as const,
          revision: 2,
          show: {
            provider: 'tvmaze' as const,
            providerId: '2',
            title: 'Two',
            status: 'running' as const,
            externalIds: {},
          },
          state: 'DATE_FOUND' as const,
          initialized: true,
        },
      },
      updates: {
        'tvmaze:1:2': update('tvmaze:1', 2),
        'tvmaze:2:2': update('tvmaze:2', 2),
      },
    }
    seedStore({ [RADAR_STATE_KEY]: stored })
    await recoverBadge()
    expect(getActionStateCalls().badgeText.at(-1)).toBe('2')
    expect(getActionStateCalls().badgeColor.at(-1)).toBe('#f2a63b')
  })
})
