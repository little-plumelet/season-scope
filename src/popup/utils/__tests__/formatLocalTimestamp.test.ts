import { describe, expect, it } from 'vitest'
import { formatLocalTimestamp } from '../formatLocalTimestamp'

describe('formatLocalTimestamp', () => {
  it('formats the local date and zero-padded 24-hour time', () => {
    const localMidnight = new Date(2026, 10, 25, 0, 4).toISOString()
    expect(formatLocalTimestamp(localMidnight)).toBe('2026-11-25 00:04')
  })

  it('shows a placeholder if the saved timestamp is invalid', () => {
    expect(formatLocalTimestamp('invalid')).toBe('—')
  })
})
