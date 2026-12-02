import type { DiscoverySnapshot, RadarId, RadarRecord } from '../domain'

export type RadarCommand =
  | { type: 'ADD_RADAR'; discovery: DiscoverySnapshot }
  | { type: 'REMOVE_RADAR'; radarId: RadarId; expectedRevision: number }
  | { type: 'DISMISS_LEGACY_MIGRATION'; legacyId: number }
  | { type: 'REFRESH_RADARS' }
  | { type: 'ACKNOWLEDGE_UPDATES'; eventIds: string[] }
  | { type: 'RESET_RADAR_STATE' }

export type RadarCommandResult =
  | { ok: true; radar?: RadarRecord }
  | {
      ok: false
      code: 'STALE' | 'INVALID' | 'LIMIT_REACHED' | 'FAILED'
      message: string
    }

function isCommandResult(value: unknown): value is RadarCommandResult {
  if (typeof value !== 'object' || value === null || !('ok' in value)) {
    return false
  }
  const result = value as Partial<RadarCommandResult>
  if (result.ok === true) return true
  return (
    result.ok === false &&
    ['STALE', 'INVALID', 'LIMIT_REACHED', 'FAILED'].includes(
      String(result.code),
    ) &&
    typeof result.message === 'string'
  )
}

export function sendRadarCommand(
  command: RadarCommand,
): Promise<RadarCommandResult> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(command, (response: unknown) => {
      const error = chrome.runtime.lastError
      if (error) reject(new Error(error.message))
      else if (isCommandResult(response)) resolve(response)
      else reject(new Error('Invalid response from the background worker.'))
    })
  })
}
