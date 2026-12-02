import { describe, expect, it } from 'vitest'
import manifest from '../manifest.json'

describe('extension manifest', () => {
  it('declares only the runtime capabilities and TVmaze origins in use', () => {
    expect(manifest.background).toEqual({
      service_worker: 'src/background/index.ts',
      type: 'module',
    })
    expect(manifest.action).toEqual({
      default_title: 'Open seasonScope',
      default_icon: {
        16: 'icon-16.png',
        32: 'icon-32.png',
      },
    })
    expect(manifest.icons).toEqual({
      16: 'icon-16.png',
      32: 'icon-32.png',
      48: 'icon-48.png',
      128: 'icon-128.png',
    })
    expect(manifest.permissions).toEqual(['storage', 'alarms'])
    expect(manifest.host_permissions).toEqual([
      'https://api.tvmaze.com/*',
      'https://static.tvmaze.com/*',
    ])
  })
})
