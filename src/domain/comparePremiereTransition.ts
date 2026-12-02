import type { RadarEvent, RadarSeason } from './types'

export type PremiereTransitionOptions = {
  initialized: boolean
  occurredAt: string
}

export function comparePremiereTransition(
  targetSeasonNumber: number,
  previousTarget: RadarSeason | undefined,
  currentTarget: RadarSeason | undefined,
  options: PremiereTransitionOptions,
): RadarEvent | undefined {
  if (!options.initialized) return undefined

  const targetWasRenumbered =
    (previousTarget !== undefined &&
      previousTarget.number !== targetSeasonNumber) ||
    (currentTarget !== undefined && currentTarget.number !== targetSeasonNumber)

  if (targetWasRenumbered) return undefined

  const previousDate = previousTarget?.premiereDate ?? null
  const currentDate = currentTarget?.premiereDate ?? null

  if (previousDate === currentDate) return undefined

  if (previousDate === null && currentDate !== null) {
    return {
      type: 'DATE_FOUND',
      targetSeasonNumber,
      premiereDate: currentDate,
      occurredAt: options.occurredAt,
    }
  }

  if (previousDate !== null && currentDate === null) {
    return {
      type: 'DATE_WITHDRAWN',
      targetSeasonNumber,
      previousPremiereDate: previousDate,
      occurredAt: options.occurredAt,
    }
  }

  if (previousDate !== null && currentDate !== null) {
    return {
      type: 'DATE_CHANGED',
      targetSeasonNumber,
      previousPremiereDate: previousDate,
      premiereDate: currentDate,
      occurredAt: options.occurredAt,
    }
  }

  return undefined
}
