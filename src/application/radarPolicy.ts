export const MAX_TRACKED_RADARS = 5

export function hasReachedRadarLimit(trackedCount: number): boolean {
  return import.meta.env.MODE !== 'qa' && trackedCount >= MAX_TRACKED_RADARS
}

export function formatTrackedCount(trackedCount: number): string {
  if (import.meta.env.MODE === 'qa') return String(trackedCount)
  return `${trackedCount}/${MAX_TRACKED_RADARS}`
}
