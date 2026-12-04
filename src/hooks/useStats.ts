'use client'

import { useEffect, useMemo, useState } from 'react'
import type { Session } from '@/types/workout'
import { registeredPerformedReps, registeredSeconds } from '@/lib/session-evidence'
import { lastNWeekLabels, localDateKey, localWeekLabel, resolveTimeZone } from '@/lib/stats-time'

export interface StatsData {
  /** Loaded session records (legacy dashboard name); totalSessions is the honest name and T14 switches to it. */
  totalWorkouts: number
  totalTimeSeconds: number
  currentStreak: number
  sessionsThisWeek: number
  weeklyVolume: Array<{ weekLabel: string; totalSeconds: number; sessions: number; reps: number }>
  recentSessions: Session[]
  totalSessions: number
  activeDays: number
  registeredReps: number
  registeredSeconds: number
  timeCoverage: { sessionsWithTime: number; sessionsWithoutTime: number }
  originBreakdown: { workout: number; sequence: number; free: number }
}

function hasTrainingEvidence(session: Session): boolean {
  return session.intervals.some((interval) => interval.type === 'work' && interval.completed === true)
    || registeredSeconds(session.intervals) > 0
}

export function computeStats(sessions: Session[], now: Date | number = Date.now(), timeZone: string = resolveTimeZone()): StatsData {
  const nowMs = typeof now === 'number' ? now : now.getTime()
  const evidenceSessions = sessions.filter(hasTrainingEvidence)
  const totalTimeSeconds = evidenceSessions.reduce((sum, session) => sum + registeredSeconds(session.intervals), 0)
  const totalReps = evidenceSessions.reduce((sum, session) => sum + registeredPerformedReps(session.intervals, session.type), 0)
  const sessionDates = new Set(evidenceSessions.map((session) => localDateKey(session.startedAt, timeZone)))
  let streak = 0
  let cursor = localDateKey(nowMs, timeZone)
  while (sessionDates.has(cursor)) {
    streak++
    const [year, month, day] = cursor.split('-').map(Number)
    const previous = new Date(Date.UTC(year!, month! - 1, day! - 1))
    cursor = `${String(previous.getUTCFullYear()).padStart(4, '0')}-${String(previous.getUTCMonth() + 1).padStart(2, '0')}-${String(previous.getUTCDate()).padStart(2, '0')}`
  }

  const currentWeekLabel = localWeekLabel(nowMs, timeZone)
  const sessionsThisWeek = evidenceSessions.filter((session) => localWeekLabel(session.startedAt, timeZone) === currentWeekLabel).length
  const labels = lastNWeekLabels(12, nowMs, timeZone)
  const volumeByWeek = new Map(labels.map((label) => [label, { totalSeconds: 0, sessions: 0, reps: 0 }]))
  for (const session of evidenceSessions) {
    const bucket = volumeByWeek.get(localWeekLabel(session.startedAt, timeZone))
    if (bucket) {
      bucket.sessions++
      bucket.totalSeconds += registeredSeconds(session.intervals)
      bucket.reps += registeredPerformedReps(session.intervals, session.type)
    }
  }
  const weeklyVolume = labels.map((weekLabel) => ({ weekLabel, ...volumeByWeek.get(weekLabel)! }))
  const recentSessions = [...sessions].sort((a, b) => b.startedAt - a.startedAt).slice(0, 10)
  const originBreakdown = { workout: 0, sequence: 0, free: 0 }
  for (const session of evidenceSessions) originBreakdown[session.type]++
  const sessionsWithTime = evidenceSessions.filter((session) => registeredSeconds(session.intervals) > 0).length

  return {
    totalWorkouts: sessions.length,
    totalTimeSeconds,
    currentStreak: streak,
    sessionsThisWeek,
    weeklyVolume,
    recentSessions,
    totalSessions: evidenceSessions.length,
    activeDays: sessionDates.size,
    registeredReps: totalReps,
    registeredSeconds: totalTimeSeconds,
    timeCoverage: { sessionsWithTime, sessionsWithoutTime: evidenceSessions.length - sessionsWithTime },
    originBreakdown,
  }
}

export function useStats(sessions: Session[], injectedTimeZone?: string, injectedNow?: number): StatsData {
  const timeZone = useMemo(() => injectedTimeZone ?? resolveTimeZone(), [injectedTimeZone])
  const [todayKey, setTodayKey] = useState(() => localDateKey(injectedNow ?? Date.now(), timeZone))

  useEffect(() => {
    if (injectedNow !== undefined) return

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
  }, [timeZone, injectedNow])

  return useMemo(() => computeStats(sessions, injectedNow ?? Date.now(), timeZone), [sessions, timeZone, todayKey, injectedNow])
}
