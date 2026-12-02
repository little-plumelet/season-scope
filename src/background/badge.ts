import type { RadarStateStore, RadarUpdateItem } from '../domain'
import { readRadarState } from '../storage/radarStateRepository'

const DEFAULT_TITLE = 'Open seasonScope'
const BADGE_COLOR = '#f2a63b'
const BADGE_HIGHLIGHT_COLOR = '#ffe0a6'
const BADGE_HIGHLIGHT_MS = 1_000
let highlightTimer: ReturnType<typeof setTimeout> | undefined

export function countUnseenRadars(
  updates: Record<string, RadarUpdateItem>,
): number {
  return new Set(
    Object.values(updates)
      .filter((item) => item.seenAt === undefined)
      .map((item) => item.radarId),
  ).size
}

export function badgeText(count: number): string {
  if (count === 0) return ''
  return count > 9 ? '9+' : String(count)
}

export async function synchronizeBadgeFromState(
  store: RadarStateStore,
  highlightNewUpdate = false,
): Promise<void> {
  const count = countUnseenRadars(store.updates)
  if (count === 0 || highlightNewUpdate) {
    clearTimeout(highlightTimer)
    highlightTimer = undefined
  }
  if (count > 0 && highlightNewUpdate) {
    highlightTimer = setTimeout(() => {
      highlightTimer = undefined
      void chrome.action
        .setBadgeBackgroundColor({ color: BADGE_COLOR })
        .catch((error: unknown) => {
          console.error('[Radar] Could not restore the badge color.', error)
        })
    }, BADGE_HIGHLIGHT_MS)
  }

  await Promise.all([
    chrome.action.setBadgeText({ text: badgeText(count) }),
    chrome.action.setBadgeBackgroundColor({
      color: highlightTimer === undefined ? BADGE_COLOR : BADGE_HIGHLIGHT_COLOR,
    }),
    chrome.action.setTitle({
      title:
        count === 0
          ? DEFAULT_TITLE
          : `${count} season update${count === 1 ? '' : 's'}`,
    }),
  ])
}

export async function recoverBadge(): Promise<void> {
  const store = await readRadarState()
  await synchronizeBadgeFromState(store)
}
