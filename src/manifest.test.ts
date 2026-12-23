import { describe, expect, it } from 'vitest'
import manifest from '../manifest.json'

describe('extension manifest', () => {
  it('declares only the runtime capabilities without host access grants', () => {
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
    expect(manifest).not.toHaveProperty('host_permissions')
    expect(manifest).not.toHaveProperty('optional_host_permissions')
  })
})
