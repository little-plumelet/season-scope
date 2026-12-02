/**
 * In-memory fake for `chrome.storage.local` and `chrome.runtime.lastError`.
 *
 * Call `installChromeMock()` in `beforeEach` and `resetChromeMock()` in
 * `afterEach` so each test starts with a clean slate.
 */

let store: Record<string, unknown> = {}
let forcedError: string | undefined
let deferStorageGet = false
let pendingStorageGets: Array<() => void> = []
let alarms: Record<string, chrome.alarms.Alarm> = {}
let createdAlarms: Array<{
  name: string
  info: chrome.alarms.AlarmCreateInfo
}> = []
let alarmListeners: Array<(alarm: chrome.alarms.Alarm) => void> = []
let installedListeners: Array<
  (details: chrome.runtime.InstalledDetails) => void
> = []
let startupListeners: Array<() => void> = []
let storageListeners: Array<
  (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string,
  ) => void
> = []
let sessionStore: Record<string, unknown> = {}
let actionListeners: Array<() => void> = []
let tabRemovedListeners: Array<(tabId: number) => void> = []
let tabs: Record<number, chrome.tabs.Tab> = {}
let createdTabs: chrome.tabs.CreateProperties[] = []
let updatedTabs: Array<{
  tabId: number
  properties: chrome.tabs.UpdateProperties
}> = []
let focusedWindows: number[] = []
let nextTabId = 1
let badgeTextCalls: string[] = []
let badgeColorCalls: Array<string | number[]> = []
let titleCalls: string[] = []
let forcedActionError: string | undefined

export function installChromeMock() {
  const fake = {
    storage: {
      local: {
        get(
          keys: string | string[],
          cb: (items: Record<string, unknown>) => void,
        ) {
          if (forcedError) {
            ;(fake.runtime as { lastError: { message: string } }).lastError = {
              message: forcedError,
            }
          }
          const requested = Array.isArray(keys) ? keys : [keys]
          const result: Record<string, unknown> = {}
          for (const k of requested) {
            if (k in store) result[k] = store[k]
          }
          if (deferStorageGet) {
            deferStorageGet = false
            pendingStorageGets.push(() => cb(result))
          } else cb(result)
        },

        set(items: Record<string, unknown>, cb: () => void) {
          if (forcedError) {
            ;(fake.runtime as { lastError: { message: string } }).lastError = {
              message: forcedError,
            }
          }
          if (!forcedError) {
            const changes = Object.fromEntries(
              Object.entries(items).map(([key, value]) => [
                key,
                { oldValue: store[key], newValue: structuredClone(value) },
              ]),
            )
            Object.assign(store, items)
            for (const listener of storageListeners) listener(changes, 'local')
          }
          cb()
        },
        remove(key: string, cb: () => void) {
          const oldValue = store[key]
          delete store[key]
          for (const listener of storageListeners) {
            listener({ [key]: { oldValue, newValue: undefined } }, 'local')
          }
          cb()
        },
      },
      onChanged: {
        addListener(
          listener: (
            changes: Record<string, chrome.storage.StorageChange>,
            areaName: string,
          ) => void,
        ) {
          storageListeners.push(listener)
        },
        removeListener(
          listener: (
            changes: Record<string, chrome.storage.StorageChange>,
            areaName: string,
          ) => void,
        ) {
          storageListeners = storageListeners.filter(
            (candidate) => candidate !== listener,
          )
        },
      },
      session: {
        get(key: string) {
          return Promise.resolve(
            key in sessionStore ? { [key]: sessionStore[key] } : {},
          )
        },
        set(items: Record<string, unknown>) {
          Object.assign(sessionStore, items)
          return Promise.resolve()
        },
        remove(key: string) {
          delete sessionStore[key]
          return Promise.resolve()
        },
      },
    },
    runtime: {
      id: 'test',
      OnInstalledReason: { INSTALL: 'install', UPDATE: 'update' },
      lastError: undefined as { message: string } | undefined,
      getURL(path: string) {
        return `chrome-extension://test/${path}`
      },
      onInstalled: {
        addListener(
          listener: (details: chrome.runtime.InstalledDetails) => void,
        ) {
          installedListeners.push(listener)
        },
      },
      onStartup: {
        addListener(listener: () => void) {
          startupListeners.push(listener)
        },
      },
      onMessage: {
        addListener() {},
      },
    },
    alarms: {
      get(name: string) {
        return Promise.resolve(alarms[name])
      },
      create(name: string, info: chrome.alarms.AlarmCreateInfo) {
        createdAlarms.push({ name, info: structuredClone(info) })
        alarms[name] = {
          name,
          scheduledTime: Date.now(),
          ...info,
        }
        return Promise.resolve()
      },
      onAlarm: {
        addListener(listener: (alarm: chrome.alarms.Alarm) => void) {
          alarmListeners.push(listener)
        },
      },
    },
    action: {
      setBadgeText({ text }: { text: string }) {
        if (forcedActionError)
          return Promise.reject(new Error(forcedActionError))
        badgeTextCalls.push(text)
        return Promise.resolve()
      },
      setBadgeBackgroundColor({ color }: { color: string | number[] }) {
        if (forcedActionError)
          return Promise.reject(new Error(forcedActionError))
        badgeColorCalls.push(color)
        return Promise.resolve()
      },
      setTitle({ title }: { title: string }) {
        if (forcedActionError)
          return Promise.reject(new Error(forcedActionError))
        titleCalls.push(title)
        return Promise.resolve()
      },
      onClicked: {
        addListener(listener: () => void) {
          actionListeners.push(listener)
        },
      },
    },
    tabs: {
      get(tabId: number) {
        const tab = tabs[tabId]
        return tab
          ? Promise.resolve(structuredClone(tab))
          : Promise.reject(new Error('No tab'))
      },
      create(properties: chrome.tabs.CreateProperties) {
        createdTabs.push(structuredClone(properties))
        const tab = {
          id: nextTabId++,
          windowId: 1,
          active: properties.active ?? false,
          url: properties.url,
        } as chrome.tabs.Tab
        tabs[tab.id!] = tab
        return Promise.resolve(structuredClone(tab))
      },
      update(tabId: number, properties: chrome.tabs.UpdateProperties) {
        updatedTabs.push({ tabId, properties: structuredClone(properties) })
        if (!tabs[tabId]) return Promise.reject(new Error('No tab'))
        tabs[tabId] = { ...tabs[tabId], ...properties }
        return Promise.resolve(structuredClone(tabs[tabId]))
      },
      onRemoved: {
        addListener(listener: (tabId: number) => void) {
          tabRemovedListeners.push(listener)
        },
      },
    },
    windows: {
      update(windowId: number) {
        focusedWindows.push(windowId)
        return Promise.resolve({ id: windowId } as chrome.windows.Window)
      },
    },
  }

  Object.assign(globalThis, { chrome: fake })
}

export function resetChromeMock() {
  store = {}
  forcedError = undefined
  deferStorageGet = false
  pendingStorageGets = []
  alarms = {}
  createdAlarms = []
  alarmListeners = []
  installedListeners = []
  startupListeners = []
  storageListeners = []
  sessionStore = {}
  actionListeners = []
  tabRemovedListeners = []
  tabs = {}
  createdTabs = []
  updatedTabs = []
  focusedWindows = []
  nextTabId = 1
  badgeTextCalls = []
  badgeColorCalls = []
  titleCalls = []
  forcedActionError = undefined
  ;(globalThis as Record<string, unknown>).chrome = undefined
}

/** Make the next storage call surface a `chrome.runtime.lastError`. */
export function forceStorageError(message: string) {
  forcedError = message
}

export function deferNextStorageGet() {
  deferStorageGet = true
}

export function getPendingStorageGetCount() {
  return pendingStorageGets.length
}

export function releasePendingStorageGets() {
  const pending = pendingStorageGets
  pendingStorageGets = []
  for (const release of pending) release()
}

/** Seed the in-memory store directly (bypasses the chrome API). */
export function seedStore(data: Record<string, unknown>) {
  Object.assign(store, data)
}

export function getStoreSnapshot(): Record<string, unknown> {
  return structuredClone(store)
}

export function seedAlarm(alarm: chrome.alarms.Alarm) {
  alarms[alarm.name] = structuredClone(alarm)
}

export function getCreatedAlarms() {
  return structuredClone(createdAlarms)
}

export function triggerAlarm(alarm: chrome.alarms.Alarm) {
  for (const listener of alarmListeners) listener(structuredClone(alarm))
}

export function triggerInstalled(reason: chrome.runtime.OnInstalledReason) {
  for (const listener of installedListeners) listener({ reason })
}

export function triggerStartup() {
  for (const listener of startupListeners) listener()
}

export function triggerAction() {
  for (const listener of actionListeners) listener()
}

export function getTabActivity() {
  return {
    created: structuredClone(createdTabs),
    updated: structuredClone(updatedTabs),
    focusedWindows: structuredClone(focusedWindows),
  }
}

export function triggerTabRemoved(tabId: number) {
  delete tabs[tabId]
  for (const listener of tabRemovedListeners) listener(tabId)
}

export function getActionStateCalls() {
  return {
    badgeText: structuredClone(badgeTextCalls),
    badgeColor: structuredClone(badgeColorCalls),
    titles: structuredClone(titleCalls),
  }
}

export function forceActionError(message: string) {
  forcedActionError = message
}

export function seedTab(tab: Partial<chrome.tabs.Tab> & { id: number }) {
  tabs[tab.id] = structuredClone(tab) as chrome.tabs.Tab
  nextTabId = Math.max(nextTabId, tab.id + 1)
}
