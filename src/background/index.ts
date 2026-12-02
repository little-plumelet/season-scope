import { handleRadarCommand, handleStartup } from './checkShowAlarm'
import { recoverBadge } from './badge'
import { forgetRemovedAppTab, openOrFocusAppTab } from './openAppTab'

const CHECK_SHOW_ALARM = 'check-next-season'
const CHECK_INTERVAL_MINUTES = 6 * 60

function queueStartup(): void {
  void handleStartup().catch((error: unknown) =>
    console.error('[Radar] Scheduled startup failed:', error),
  )
}

async function ensureAlarm(): Promise<void> {
  const existing = await chrome.alarms.get(CHECK_SHOW_ALARM)
  if (!existing || existing.periodInMinutes !== CHECK_INTERVAL_MINUTES) {
    await chrome.alarms.create(CHECK_SHOW_ALARM, {
      delayInMinutes: CHECK_INTERVAL_MINUTES,
      periodInMinutes: CHECK_INTERVAL_MINUTES,
    })
  }
}

void ensureAlarm()
void recoverBadge().catch((error: unknown) =>
  console.error('[Radar] Could not restore the update badge:', error),
)
chrome.action.onClicked.addListener(() => {
  void openOrFocusAppTab().catch((error: unknown) =>
    console.error('[Radar] Could not open the app tab:', error),
  )
})
chrome.tabs.onRemoved.addListener((tabId) => {
  void forgetRemovedAppTab(tabId).catch((error: unknown) =>
    console.error('[Radar] Could not clear the app tab:', error),
  )
})
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === CHECK_SHOW_ALARM) queueStartup()
})
chrome.runtime.onInstalled.addListener(({ reason }) => {
  void ensureAlarm()
  queueStartup()
  if (reason === 'install') {
    void openOrFocusAppTab('about').catch((error: unknown) =>
      console.error('[Radar] Could not open About after installation:', error),
    )
  }
})
chrome.runtime.onStartup.addListener(() => {
  void recoverBadge().catch((error: unknown) =>
    console.error('[Radar] Could not restore the update badge:', error),
  )
})
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (
    sender.id !== chrome.runtime.id ||
    sender.url?.split(/[?#]/, 1)[0] !== chrome.runtime.getURL('index.html')
  ) {
    return
  }
  void handleRadarCommand(message).then(sendResponse)
  return true
})
