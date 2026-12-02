const ISO_CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

export function isIsoCalendarDate(value: string): boolean {
  const match = ISO_CALENDAR_DATE.exec(value)
  if (!match) return false

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

export function assertIsoCalendarDate(value: string, fieldName: string): void {
  if (!isIsoCalendarDate(value)) {
    throw new Error(`${fieldName} must be an ISO calendar date (YYYY-MM-DD)`)
  }
}

export function compareCalendarDates(left: string, right: string): number {
  assertIsoCalendarDate(left, 'left')
  assertIsoCalendarDate(right, 'right')
  return left.localeCompare(right)
}

export function localCalendarDate(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
