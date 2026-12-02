import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  getCreatedAlarms,
  installChromeMock,
  resetChromeMock,
  seedAlarm,
  triggerAlarm,
  triggerAction,
  triggerInstalled,
  getTabActivity,
  triggerTabRemoved,
} from '../../test/chrome.mock'

beforeEach(() => {
  vi.resetModules()
  installChromeMock()
})

afterEach(() => {
  vi.restoreAllMocks()
  resetChromeMock()
})

async function loadBackground() {
  await import('../index')
  await Promise.resolve()
}

describe('background alarm registration', () => {
  it('opens About on a fresh install and reuses its tab on a toolbar click', async () => {
    await loadBackground()
    triggerInstalled(chrome.runtime.OnInstalledReason.INSTALL)
    await vi.waitFor(() => expect(getTabActivity().created).toHaveLength(1))
    expect(getTabActivity().created[0]).toEqual({
      url: 'chrome-extension://test/index.html#/about',
      active: true,
    })

    triggerAction()
    await vi.waitFor(() => expect(getTabActivity().updated).toHaveLength(1))
    expect(getTabActivity().created).toHaveLength(1)
  })

  it('accepts commands only from the extension SPA', async () => {
    const module = await import('../checkShowAlarm')
    const command = vi
      .spyOn(module, 'handleRadarCommand')
      .mockResolvedValue({ ok: true })
    const register = vi.spyOn(chrome.runtime.onMessage, 'addListener')
    await loadBackground()
    const listen = register.mock.calls[0][0]
    const reset = { type: 'RESET_RADAR_STATE' }
    const reply = vi.fn()
    expect(
      listen(reset, { id: 'test', url: 'https://example.com/' }, reply),
    ).toBeUndefined()
    expect(
      listen(
        reset,
        { id: 'external', url: chrome.runtime.getURL('index.html') },
        reply,
      ),
    ).toBeUndefined()
    expect(command).not.toHaveBeenCalled()

    expect(
      listen(
        reset,
        { id: 'test', url: chrome.runtime.getURL('index.html#/tracked') },
        reply,
      ),
    ).toBe(true)
    await vi.waitFor(() => expect(reply).toHaveBeenCalledWith({ ok: true }))
    expect(command).toHaveBeenCalledExactlyOnceWith(reset)
  })

  it('opens, focuses, and recreates the single SPA tab', async () => {
    await loadBackground()

    triggerAction()
    await vi.waitFor(() => expect(getTabActivity().created).toHaveLength(1))
    expect(getTabActivity().created[0]).toEqual({
      url: 'chrome-extension://test/index.html#/',
      active: true,
    })

    triggerAction()
    await vi.waitFor(() => expect(getTabActivity().updated).toHaveLength(1))
    expect(getTabActivity().updated[0]).toEqual({
      tabId: 1,
      properties: { active: true },
    })
    expect(getTabActivity().focusedWindows).toEqual([1])

    triggerTabRemoved(1)
    await Promise.resolve()
    triggerAction()
    await vi.waitFor(() => expect(getTabActivity().created).toHaveLength(2))
  })

  it('creates the periodic alarm when it is missing', async () => {
    await loadBackground()

    expect(getCreatedAlarms()).toEqual([
      {
        name: 'check-next-season',
        info: { delayInMinutes: 360, periodInMinutes: 360 },
      },
    ])
  })

  it('keeps an existing alarm with the expected interval', async () => {
    seedAlarm({
      name: 'check-next-season',
      scheduledTime: Date.now(),
      periodInMinutes: 360,
    })

    await loadBackground()

    expect(getCreatedAlarms()).toEqual([])
  })

  it('filters unrelated alarms before running a refresh', async () => {
    const module = await import('../checkShowAlarm')
    const startup = vi.spyOn(module, 'handleStartup')
    await loadBackground()

    triggerAlarm({ name: 'some-other-alarm', scheduledTime: Date.now() })
    await Promise.resolve()

    expect(startup).not.toHaveBeenCalled()
  })

  it('runs startup for the scheduled Radar alarm', async () => {
    const module = await import('../checkShowAlarm')
    const startup = vi.spyOn(module, 'handleStartup')
    await loadBackground()

    triggerAlarm({ name: 'check-next-season', scheduledTime: Date.now() })
    await vi.waitFor(() => expect(startup).toHaveBeenCalledOnce())
  })

  it('repairs the alarm and runs startup when the extension is installed', async () => {
    const module = await import('../checkShowAlarm')
    const startup = vi.spyOn(module, 'handleStartup')
    await loadBackground()
    seedAlarm({
      name: 'check-next-season',
      scheduledTime: Date.now(),
      periodInMinutes: 60,
    })

    triggerInstalled(chrome.runtime.OnInstalledReason.UPDATE)
    await vi.waitFor(() => expect(startup).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(getCreatedAlarms()).toHaveLength(2))
    expect(getCreatedAlarms()[1]).toEqual({
      name: 'check-next-season',
      info: { delayInMinutes: 360, periodInMinutes: 360 },
    })
    expect(getTabActivity().created).toHaveLength(0)
  })
})
