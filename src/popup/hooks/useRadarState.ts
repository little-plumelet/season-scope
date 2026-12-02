import { useCallback, useEffect, useRef, useState } from 'react'
import type { RadarStateStore } from '../../domain'
import {
  RADAR_STATE_KEY,
  isRadarStateStore,
  readRadarState,
} from '../../storage/radarStateRepository'

export function useRadarState() {
  const [store, setStore] = useState<RadarStateStore | null>(null)
  const [error, setError] = useState<string | null>(null)
  const generation = useRef(0)

  const load = useCallback(async () => {
    const request = ++generation.current
    try {
      const next = await readRadarState()
      if (request !== generation.current) return
      setStore(next)
      setError(null)
      return true
    } catch (reason) {
      if (request !== generation.current) return
      setError(
        reason instanceof Error
          ? reason.message
          : 'Could not load local Radar data.',
      )
      return false
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(load)
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== 'local' || !changes[RADAR_STATE_KEY]) return
      generation.current += 1
      const value = changes[RADAR_STATE_KEY].newValue
      if (value === undefined) {
        void load()
      } else if (isRadarStateStore(value)) {
        setStore(structuredClone(value))
        setError(null)
      } else {
        setError(
          'Your local Radar data could not be read. It has not been changed.',
        )
      }
    }
    chrome.storage.onChanged.addListener(listener)
    return () => chrome.storage.onChanged.removeListener(listener)
  }, [load])

  return { store, error, reload: load }
}
