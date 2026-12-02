import { afterEach, expect, it, vi } from 'vitest'
import { formatTrackedCount } from './radarPolicy'

afterEach(() => vi.unstubAllEnvs())

it.each([
  ['production', '7/5'],
  ['qa', '7'],
])('formats the Tracked count in %s mode', (mode, expected) => {
  vi.stubEnv('MODE', mode)
  expect(formatTrackedCount(7)).toBe(expected)
})
