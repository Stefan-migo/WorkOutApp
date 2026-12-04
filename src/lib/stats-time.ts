const DAY_MS = 86_400_000

export function resolveTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

function calendarParts(ms: number, timeZone: string): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(ms)
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value)
  return { year: value('year'), month: value('month'), day: value('day') }
}

function key(parts: { year: number; month: number; day: number }): string {
  return `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`
}

export function localDateKey(ms: number, timeZone: string): string {
  return key(calendarParts(ms, timeZone))
}

function addDays(dateKey: string, count: number): string {
  const [year, month, day] = dateKey.split('-').map(Number)
  const date = new Date(Date.UTC(year!, month! - 1, day! + count))
  return `${String(date.getUTCFullYear()).padStart(4, '0')}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

export function localWeekStartKey(ms: number, timeZone: string): string {
  const dateKey = localDateKey(ms, timeZone)
  const [year, month, day] = dateKey.split('-').map(Number)
  const weekday = new Date(Date.UTC(year!, month! - 1, day!)).getUTCDay()
  return addDays(dateKey, -(weekday === 0 ? 6 : weekday - 1))
}

export function localWeekLabel(ms: number, timeZone: string): string {
  const monday = localWeekStartKey(ms, timeZone)
  const [year, month, day] = monday.split('-').map(Number)
  const thursday = new Date(Date.UTC(year!, month! - 1, day! + 3))
  const isoYear = thursday.getUTCFullYear()
  const jan4 = new Date(Date.UTC(isoYear, 0, 4))
  const firstMonday = new Date(jan4)
  firstMonday.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() + 6) % 7))
  const week = Math.floor((Date.UTC(year!, month! - 1, day!) - firstMonday.getTime()) / (7 * DAY_MS)) + 1
  return `${isoYear}-W${String(week).padStart(2, '0')}`
}

export function lastNWeekLabels(count: number, nowMs: number, timeZone: string): string[] {
  const weekStart = localWeekStartKey(nowMs, timeZone)
  return Array.from({ length: count }, (_, index) => {
    const [year, month, day] = weekStart.split('-').map(Number)
    const monday = Date.UTC(year!, month! - 1, day! - (count - index - 1) * 7)
    return localWeekLabel(monday, 'UTC')
  })
}
