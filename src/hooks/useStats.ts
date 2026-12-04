'use client'

import { useEffect, useMemo, useState } from 'react'
import type { Session } from '@/types/workout'
import { lastNWeekLabels, localDateKey, localWeekLabel, resolveTimeZone } from '@/lib/stats-time'

export interface StatsData {
  totalWorkouts: number
  totalTimeSeconds: number
  currentStreak: number
  sessionsThisWeek: number
  weeklyVolume: Array<{ weekLabel: string; totalSeconds: number }>
  recentSessions: Session[]
}

export function computeStats(sessions: Session[], now: Date | number = Date.now(), timeZone: string = resolveTimeZone()): StatsData {
  const nowMs = typeof now === 'number' ? now : now.getTime()
  const totalWorkouts = sessions.length
  const totalTimeSeconds = sessions.reduce((sum, s) => sum + s.intervals.reduce((sum, i) => sum + i.actualDuration, 0), 0)

  // Streak: consecutive local calendar days with at least one session.
  const sessionDates = new Set(
    sessions.map((s) => localDateKey(s.startedAt, timeZone)),
  )

  let streak = 0
  let cursor = localDateKey(nowMs, timeZone)
  while (sessionDates.has(cursor)) {
    streak++
    const [year, month, day] = cursor.split('-').map(Number)
    const previous = new Date(Date.UTC(year!, month! - 1, day! - 1))
    cursor = `${String(previous.getUTCFullYear()).padStart(4, '0')}-${String(previous.getUTCMonth() + 1).padStart(2, '0')}-${String(previous.getUTCDate()).padStart(2, '0')}`
  }

  // Sessions this ISO week
  const currentWeekLabel = localWeekLabel(nowMs, timeZone)
  const sessionsThisWeek = sessions.filter(
    (s) => localWeekLabel(s.startedAt, timeZone) === currentWeekLabel,
  ).length

  // Weekly volume: last 12 ISO weeks
  const labels = lastNWeekLabels(12, nowMs, timeZone)
  const volumeByWeek = new Map<string, number>()
  for (const label of labels) volumeByWeek.set(label, 0)
  for (const s of sessions) {
    const label = localWeekLabel(s.startedAt, timeZone)
    if (volumeByWeek.has(label)) {
      volumeByWeek.set(label, volumeByWeek.get(label)! + s.intervals.reduce((sum, i) => sum + i.actualDuration, 0))
    }
  }
  const weeklyVolume = labels.map((weekLabel) => ({
    weekLabel,
    totalSeconds: volumeByWeek.get(weekLabel) ?? 0,
  }))

  // Recent sessions: last 10 sorted by startedAt desc
  const recentSessions = [...sessions]
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, 10)

  return {
    totalWorkouts,
    totalTimeSeconds,
    currentStreak: streak,
    sessionsThisWeek,
    weeklyVolume,
    recentSessions,
  }
}

export function useStats(sessions: Session[], injectedTimeZone?: string): StatsData {
  const timeZone = useMemo(() => injectedTimeZone ?? resolveTimeZone(), [injectedTimeZone])
  const [todayKey, setTodayKey] = useState(() => localDateKey(Date.now(), timeZone))

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>
    const refresh = () => setTodayKey(localDateKey(Date.now(), timeZone))
    const schedule = () => {
      const now = Date.now()
      const today = localDateKey(now, timeZone)
      let low = now + 1
      let high = now + 36 * 60 * 60 * 1000
      while (low < high) {
        const mid = Math.floor((low + high) / 2)
        if (localDateKey(mid, timeZone) === today) low = mid + 1
        else high = mid
      }
      timeout = setTimeout(() => { refresh(); schedule() }, Math.max(1, low - now))
    }
    const onVisibility = () => { if (document.visibilityState === 'visible') refresh() }
    schedule()
    document.addEventListener('visibilitychange', onVisibility)
    return () => { clearTimeout(timeout); document.removeEventListener('visibilitychange', onVisibility) }
  }, [timeZone])

  return useMemo(() => computeStats(sessions, Date.now(), timeZone), [sessions, timeZone, todayKey])
}
