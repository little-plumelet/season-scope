import { readRadarState } from '../storage/radarStateRepository'
import { countUnseenRadars } from './badge'

const APP_TAB_KEY = 'seasonScopeAppTabId'

async function readSavedTabId(): Promise<number | undefined> {
  const value = await chrome.storage.session.get(APP_TAB_KEY)
  return typeof value[APP_TAB_KEY] === 'number' ? value[APP_TAB_KEY] : undefined
}

async function forgetSavedTab(): Promise<void> {
  await chrome.storage.session.remove(APP_TAB_KEY)
}

export async function openOrFocusAppTab(): Promise<void> {
  let hasUpdates = false
  try {
    hasUpdates = countUnseenRadars((await readRadarState()).updates) > 0
  } catch (error) {
    console.error(
      '[Radar] Could not read update state while opening the app.',
      error,
    )
  }
  const homeUrl = chrome.runtime.getURL('index.html#/')
  const updatesUrl = chrome.runtime.getURL('index.html#/tracked?view=updates')
  const savedTabId = await readSavedTabId()
  if (savedTabId !== undefined) {
    try {
      const tab = await chrome.tabs.get(savedTabId)
      const isAppTab =
        typeof tab.url === 'string' &&
        tab.url.startsWith(chrome.runtime.getURL('index.html'))
      if (!isAppTab) {
        await forgetSavedTab()
        throw new Error('Saved app tab no longer belongs to seasonScope.')
      }
      await chrome.tabs.update(savedTabId, {
        active: true,
        ...(hasUpdates ? { url: updatesUrl } : {}),
      })
      if (tab.windowId !== undefined) {
        await chrome.windows.update(tab.windowId, { focused: true })
      }
      return
    } catch {
      await forgetSavedTab()
    }
  }

  const tab = await chrome.tabs.create({
    url: hasUpdates ? updatesUrl : homeUrl,
    active: true,
  })
  if (tab.id !== undefined) {
    await chrome.storage.session.set({ [APP_TAB_KEY]: tab.id })
  }
}

export async function forgetRemovedAppTab(tabId: number): Promise<void> {
  if ((await readSavedTabId()) === tabId) await forgetSavedTab()
}
