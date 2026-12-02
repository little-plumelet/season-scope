import { localCalendarDate } from '../../domain/calendarDate'

export function formatLocalTimestamp(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'

  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${localCalendarDate(date)} ${hours}:${minutes}`
}
