import type { RadarRecordV3, RadarUpdateItem } from '../../domain'

export type UpdateGroup = {
  radarId: string
  radar: RadarRecordV3
  updates: RadarUpdateItem[]
}

export function groupUnseenUpdates(
  radars: Record<string, RadarRecordV3>,
  updates: Record<string, RadarUpdateItem>,
): UpdateGroup[] {
  const grouped = new Map<string, RadarUpdateItem[]>()
  for (const item of Object.values(updates)) {
    if (item.seenAt !== undefined || !radars[item.radarId]) continue
    grouped.set(item.radarId, [...(grouped.get(item.radarId) ?? []), item])
  }
  return [...grouped.entries()]
    .map(([radarId, items]) => ({
      radarId,
      radar: radars[radarId],
      updates: items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    }))
    .sort((a, b) =>
      b.updates[0].createdAt.localeCompare(a.updates[0].createdAt),
    )
}
