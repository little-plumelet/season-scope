import { useEffect, useState } from 'react'

export function useToolbarPin() {
  const [pinned, setPinned] = useState(false)

  useEffect(() => {
    const action = globalThis.chrome?.action
    if (!action?.getUserSettings) return

    // A pin change can arrive before an earlier settings read completes.
    let generation = 0
    async function refresh() {
      const request = ++generation
      try {
        const settings = await action.getUserSettings()
        if (request === generation) setPinned(settings.isOnToolbar)
      } catch {
        if (request === generation) setPinned(false)
      }
    }

    function onChange({ isOnToolbar }: chrome.action.UserSettingsChange) {
      if (isOnToolbar === undefined) return
      generation++
      setPinned(isOnToolbar)
    }

    const onFocus = () => void refresh()
    const changes = action.onUserSettingsChanged
    if (changes) changes.addListener(onChange)
    else window.addEventListener('focus', onFocus)
    void refresh()

    return () => {
      generation++
      if (changes) changes.removeListener(onChange)
      else window.removeEventListener('focus', onFocus)
    }
  }, [])

  return pinned
}
