import { describe, expect, it } from 'vitest'
import { lastNWeekLabels, localDateKey, localWeekLabel, localWeekStartKey } from '../stats-time'

const zone = 'America/Argentina/Buenos_Aires'

describe('stats-time', () => {
  it('keeps the local week for late-evening instants (regression)', () => {
    const evening = Date.parse('2026-12-03T23:30:00-03:00')
    const noon = Date.parse('2026-12-03T12:00:00-03:00')
    expect(lastNWeekLabels(12, evening, zone).at(-1)).toBe('2026-W49')
    expect(localWeekLabel(evening, zone)).toBe('2026-W49')
    expect(localWeekLabel(evening, zone)).toBe(localWeekLabel(noon, zone))
  })

  it('uses Monday boundaries', () => {
    expect(localWeekLabel(Date.parse('2026-06-28T23:59:00-03:00'), zone)).toBe('2026-W26')
    expect(localWeekLabel(Date.parse('2026-06-29T00:00:00-03:00'), zone)).toBe('2026-W27')
    expect(localWeekStartKey(Date.parse('2026-06-28T23:59:00-03:00'), zone)).toBe('2026-06-22')
  })

  it('numbers consecutive weeks across the year boundary', () => {
    expect(localWeekLabel(Date.parse('2026-12-31T12:00:00-03:00'), zone)).toBe('2026-W53')
    expect(localWeekLabel(Date.parse('2027-01-01T12:00:00-03:00'), zone)).toBe('2026-W53')
    expect(lastNWeekLabels(2, Date.parse('2027-01-04T12:00:00-03:00'), zone)).toEqual(['2026-W53', '2027-W01'])
  })

  it('preserves local dates through the DST transition', () => {
    const before = Date.parse('2026-10-04T00:30:00-03:00')
    const after = Date.parse('2026-10-04T01:30:00-03:00')
    expect(localDateKey(before, zone)).toBe('2026-10-04')
    expect(localDateKey(after, zone)).toBe('2026-10-04')
    const labels = lastNWeekLabels(12, after, zone)
    expect(new Set(labels).size).toBe(labels.length)
    expect(labels.at(-1)).toBe(localWeekLabel(before, zone))
  })

  it('does not shift late-evening local dates', () => {
    expect(localDateKey(Date.parse('2026-12-03T23:30:00-03:00'), zone)).toBe('2026-12-03')
  })
})
