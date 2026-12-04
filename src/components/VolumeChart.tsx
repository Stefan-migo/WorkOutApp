import { useState } from 'react'
import { formatDuration } from '@/lib/format'

type Metric = 'sessions' | 'reps' | 'time'
type WeeklyBucket = { weekLabel: string; totalSeconds: number; sessions: number; reps: number }
interface VolumeChartProps { weeklyVolume: WeeklyBucket[]; timeZone: string }

const definitions: Record<Metric, string> = {
  sessions: 'Sessions: logs with training evidence.',
  reps: 'Repetitions: reps actually performed.',
  time: 'Time: measured duration only.',
}
function weekStart(label: string, timeZone: string) {
  const match = /^(\d{4})-W(\d{2})$/.exec(label)
  if (!match) return label
  const year = Number(match[1])
  const week = Number(match[2])
  const jan4 = Date.UTC(year, 0, 4)
  const jan4Day = new Date(jan4).getUTCDay() || 7
  const monday = jan4 - (jan4Day - 1) * 86_400_000 + (week - 1) * 7 * 86_400_000
  return new Intl.DateTimeFormat('en-US', { timeZone, day: 'numeric', month: 'short' }).format(monday)
}

function valueFor(bucket: WeeklyBucket, metric: Metric) {
  return metric === 'time' ? bucket.totalSeconds : metric === 'sessions' ? bucket.sessions : bucket.reps
}
function valueText(value: number, metric: Metric) {
  if (metric === 'time') return formatDuration(value)
  return String(value)
}
function valueAccessible(value: number, metric: Metric) {
  if (metric === 'time') return `${Math.floor(value / 60)} minutes${value % 60 ? ` ${value % 60} seconds` : ''}`
  return metric === 'sessions' ? `${value} sessions` : `${value} repetitions`
}

export default function VolumeChart({ weeklyVolume, timeZone }: VolumeChartProps) {
  const [metric, setMetric] = useState<Metric>('time')
  const values = weeklyVolume.map((bucket) => valueFor(bucket, metric))
  const maxValue = Math.max(...values, 0)
  const empty = values.length === 0 || values.every((value) => value === 0)
  const range = weeklyVolume.length ? `${weekStart(weeklyVolume[0]!.weekLabel, timeZone)} – ${weekStart(weeklyVolume.at(-1)!.weekLabel, timeZone)}` : 'no weeks'
  return (
    <section role="region" aria-label="Weekly volume" className="glass-card min-w-0 rounded-card p-4 md:col-span-8">
      <h3 className="mb-3 text-lg font-semibold text-fg-2">Volume per Week</h3>
      <label className="text-sm text-fg-2">Weekly metric <select aria-label="Weekly metric" value={metric} onChange={(event) => setMetric(event.target.value as Metric)} className="rounded-control border border-fg-2 bg-surface-warm px-2 py-1 text-fg-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg-2">
        <option value="sessions">Sessions</option><option value="reps">Repetitions</option><option value="time">Time</option>
      </select></label>
      <p className="my-2 text-xs text-muted">{definitions[metric]}</p>
      <p className="mb-3 text-xs text-muted">Showing {weeklyVolume.length} weeks: {range}</p>
      {empty ? <p role="status" className="rounded-control bg-surface-warm p-4 text-fg-2">No activity in this window.</p> : <ul className="grid grid-cols-4 gap-2">
        {weeklyVolume.map((bucket) => {
          const value = valueFor(bucket, metric)
          const start = weekStart(bucket.weekLabel, timeZone)
          return <li key={bucket.weekLabel} className="flex min-w-0 flex-col items-center gap-1.5">
            <span className="text-xs font-semibold tabular-nums text-fg-2">{valueText(value, metric)}</span>
            <div role="img" aria-label={`${start}: ${valueAccessible(value, metric)}`} tabIndex={0} className="flex h-24 w-full items-end rounded-control bg-surface-warm p-1 outline-offset-2 focus-visible:outline-2 focus-visible:outline-fg-2 sm:h-32">
              <div aria-hidden="true" className="w-full rounded-sm bg-fg-2" style={{ height: value ? `max(3px, ${value / maxValue * 100}%)` : 0 }} />
            </div>
            <span className="text-center text-xs text-muted">{start}</span>
          </li>
        })}
      </ul>}
    </section>
  )
}
