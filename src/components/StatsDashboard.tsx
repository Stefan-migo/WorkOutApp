'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useStats } from '@/hooks/useStats'
import { useSessions } from '@/hooks/useSessions'
import { exportAllData } from '@/lib/export-data'
import { formatDuration } from '@/lib/format'
import { localDateKey, localWeekStartKey, localWeekLabel, lastNWeekLabels, resolveTimeZone } from '@/lib/stats-time'
import type { Session } from '@/types/workout'
import ConsistencyHeatmap from '@/components/ConsistencyHeatmap'
import WhatYouTrained from '@/components/WhatYouTrained'
import { useExercises } from '@/hooks/useExercises'
import { summarizeCategories, summarizeExercises, summarizeOrigins } from '@/lib/training-insights'
import VolumeChart from '@/components/VolumeChart'
import { Button } from '@/components/ui'
import { PageHeading } from '@/components/ui/PageHeading'

export { formatDuration, formatHours }
function formatHours(totalSeconds: number) { return (totalSeconds / 3600).toFixed(1) + 'h' }

type Period = 'week' | '4weeks' | '12weeks'
type Origin = 'all' | Session['type']
interface Cell { date: string; count: number; future?: boolean; href?: string }
const DAY = 86_400_000

function dateLabel(key: string, weekday: 'short' | 'long') {
  const [year, month, day] = key.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday, day: 'numeric', month: 'short' }).format(Date.UTC(year!, month! - 1, day!))
}
function makeHeatmap(sessions: Session[], now: number, timeZone: string, weeks: number): Cell[][] {
  const today = localDateKey(now, timeZone)
  const mondayKey = localWeekStartKey(now - (weeks - 1) * 7 * DAY, timeZone)
  const [year, month, day] = mondayKey.split('-').map(Number)
  const monday = Date.UTC(year!, month! - 1, day!)
  const counts = new Map<string, number>()
  sessions.forEach((s) => { const key = localDateKey(s.startedAt, timeZone); counts.set(key, (counts.get(key) ?? 0) + 1) })
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => {
    const instant = monday + (w * 7 + d) * DAY
    const key = localDateKey(instant, 'UTC')
    const future = key > today
    return { date: key, count: future ? 0 : counts.get(key) ?? 0, future, href: counts.has(key) ? `/logs?date=${key}` : undefined }
  }))
}
function durationText(seconds: number) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`
}

export default function StatsDashboard({ sessions: propSessions, now, timeZone }: { sessions?: Session[]; now?: number; timeZone?: string } = {}) {
  const clock = now ?? Date.now()
  const zone = timeZone ?? resolveTimeZone()
  const { sessions: loaded, isLoading, error } = useSessions()
  const allSessions = propSessions ?? loaded
  const [period, setPeriod] = useState<Period>('4weeks')
  const [origin, setOrigin] = useState<Origin>('all')
  const periods = { week: 1, '4weeks': 4, '12weeks': 12 }
  const weekCount = periods[period]
  const labels = lastNWeekLabels(weekCount, clock, zone)
  const filtered = allSessions.filter((s) => (origin === 'all' || s.type === origin) && labels.includes(localWeekLabel(s.startedAt, zone)))
  const periodStats = useStats(filtered, zone, clock)
  const { exercises: catalog } = useExercises()
  const weekStart = localWeekStartKey(clock - (weekCount - 1) * 7 * DAY, zone)
  const [y, m, d] = weekStart.split('-').map(Number)
  const start = Date.UTC(y!, m! - 1, d!)
  const startLabel = dateLabel(weekStart, 'short')
  const endLabel = dateLabel(localDateKey(start + (weekCount * 7 - 1) * DAY, 'UTC'), 'short')
  const periodLabel = `${period === 'week' ? 'This week' : period === '4weeks' ? 'Last 4 weeks' : 'Last 12 weeks'} · ${startLabel} – ${endLabel}`
  const heatmap = useMemo(() => makeHeatmap(filtered, clock, zone, weekCount), [filtered, clock, zone, weekCount])
  const chartWeeks = periodStats.weeklyVolume.slice(-4)

  if (propSessions == null && isLoading) return <div role="status" className="text-muted">Loading statistics…</div>
  if (propSessions == null && error) return <div role="alert" className="text-danger">Could not load statistics: {error}</div>
  if (allSessions.length === 0) return <div><PageHeading title="Performance Stats" /><p>No training data yet. Complete your first workout to see your progress here.</p><Link href="/workouts">Browse workouts</Link></div>
  if (periodStats.totalSessions === 0) return <div><PageHeading title="Performance Stats" /><p>No activity in this period.</p><label>Period <select value={period} onChange={(e) => setPeriod(e.target.value as Period)}><option value="week">This week</option><option value="4weeks">Last 4 weeks</option><option value="12weeks">Last 12 weeks</option></select></label><label>Origin <select value={origin} onChange={(e) => setOrigin(e.target.value as Origin)}><option value="all">All origins</option><option value="workout">Workout</option><option value="sequence">Sequence</option><option value="free">Free training</option></select></label></div>
  return <div className="mx-auto flex w-full max-w-6xl flex-col gap-16 sm:gap-24">
    <PageHeading title="Performance Stats" action={<Button variant="outline" onClick={exportAllData}>Export JSON</Button>} />
    <div className="flex flex-wrap gap-3"><label>Period <select aria-label="Period" value={period} onChange={(e) => setPeriod(e.target.value as Period)}><option value="week">This week</option><option value="4weeks">Last 4 weeks</option><option value="12weeks">Last 12 weeks</option></select></label><label>Origin <select aria-label="Origin" value={origin} onChange={(e) => setOrigin(e.target.value as Origin)}><option value="all">All origins</option><option value="workout">Workout</option><option value="sequence">Sequence</option><option value="free">Free training</option></select></label><p>{periodLabel}</p>{origin !== 'all' && <p>Origin filter: {origin}</p>}</div>
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">{[
      ['Sessions', String(periodStats.totalSessions), 'Evidence-backed training sessions in this period.'],
      ['Active days', String(periodStats.activeDays), 'Distinct local calendar days with training evidence in this period.'],
      ['Registered reps', String(periodStats.registeredReps), 'Repetitions recorded in this period; no time is inferred from reps.'],
      ['Registered time', `${durationText(periodStats.registeredSeconds)} · ${periodStats.timeCoverage.sessionsWithTime} of ${periodStats.totalSessions} sessions timed`, 'Measured duration only; untimed sessions remain unknown.'],
    ].map(([title, value, definition]) => <div key={title} className="rounded-card bg-surface-warm p-3"><dt className="text-xs font-medium text-muted"><span>{title}</span><span className="sr-only"> for {periodLabel}</span></dt><dd className="mt-1 text-xl font-semibold tabular-nums text-fg-2">{value}</dd><p className="text-xs text-muted">{definition}</p></div>)}</dl>
    <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-12"><section className="glass-card min-w-0 rounded-card p-4 md:col-span-12"><h3 className="text-lg font-semibold">Distribution</h3><p className="text-sm text-muted">Shares are computed over the same counted set: sessions for origin, exercises for category.</p><div className="mt-3 grid min-w-0 gap-4 sm:grid-cols-2"><div><h4 className="font-semibold">By origin</h4><p className="text-xs text-muted">Where the counted sessions came from.</p><ul className="mt-2 flex flex-col gap-1 text-sm">{summarizeOrigins(periodStats.originBreakdown).map((share) => <li key={share.origin}>{share.origin} · {share.count} · {share.percent}%</li>)}</ul></div><div><h4 className="font-semibold">By exercise category</h4><p className="text-xs text-muted">From each exercise&apos;s own catalog category. Unknown means the log carries no catalog identity.</p><ul className="mt-2 flex flex-col gap-1 text-sm">{summarizeCategories(summarizeExercises(filtered), catalog).map((share) => <li key={share.category}>{share.category === 'unknown' ? 'Unknown' : share.category} · {share.exerciseCount} · {share.percent}%</li>)}</ul></div></div></section><VolumeChart weeklyVolume={chartWeeks} timeZone={zone} /><ConsistencyHeatmap heatmap={heatmap} periodLabel={periodLabel} /><WhatYouTrained sessions={filtered} timeZone={zone} /></div>
  </div>
}
