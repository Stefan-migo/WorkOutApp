import type { ExerciseCategory, Session } from '@/types/workout'
import { exerciseIdentity, isConfirmedSet } from '@/lib/session-evidence'

/**
 * One confirmed set, kept whole.
 * `weight` and `reps` always come from the same interval in the same session, so a
 * mark can never read as "best weight from one set plus best reps from another".
 */
export interface SetMark {
  weight?: number
  reps: number
  startedAt: number
  sessionId: string
}

export interface ExerciseProgress {
  key: string
  display: string
  /** False when the grouping key came from the name fallback, not the catalog. */
  identityUnknown: boolean
  /** Sessions containing this exercise. Several sets in one session count once. */
  sessionCount: number
  lastStartedAt: number
  /** Most recent session containing it, for a link to the log. */
  lastSessionId: string
  /** Reps actually performed, accumulated across sessions (free totals included). */
  registeredReps: number
  /** Measured seconds accumulated across sessions. */
  registeredSeconds: number
  /** Best confirmed set, with its own date and link. Cardio time is never a mark. */
  bestSet?: SetMark
}

function isBetterMark(candidate: SetMark, current: SetMark): boolean {
  const candidateWeight = candidate.weight ?? 0
  const currentWeight = current.weight ?? 0
  if (candidateWeight !== currentWeight) return candidateWeight > currentWeight
  return candidate.reps > current.reps
}

/**
 * Group the periods' sessions by exercise identity.
 * Frequency counts sessions, quantities accumulate — a set is not a session and a
 * session is not a set.
 */
export function summarizeExercises(sessions: Session[]): ExerciseProgress[] {
  const byIdentity = new Map<string, ExerciseProgress>()

  for (const session of sessions) {
    const countedInThisSession = new Set<string>()

    for (const interval of session.intervals) {
      if (interval.type !== 'work') continue
      const identity = exerciseIdentity(interval)
      if (!identity.display) continue

      let entry = byIdentity.get(identity.key)
      if (!entry) {
        entry = {
          key: identity.key,
          display: identity.display,
          identityUnknown: !identity.identityKnown,
          sessionCount: 0,
          lastStartedAt: session.startedAt,
          lastSessionId: session.id,
          registeredReps: 0,
          registeredSeconds: 0,
        }
        byIdentity.set(identity.key, entry)
      }

      if (!countedInThisSession.has(identity.key)) {
        countedInThisSession.add(identity.key)
        entry.sessionCount += 1
      }

      entry.registeredSeconds += Math.max(0, interval.actualDuration)
      if (interval.completed === true) {
        entry.registeredReps += Math.max(0, interval.actualReps ?? 0)
      }

      if (session.startedAt >= entry.lastStartedAt) {
        entry.lastStartedAt = session.startedAt
        entry.lastSessionId = session.id
      }

      if (isConfirmedSet(interval, session.type)) {
        const reps = interval.actualReps ?? 0
        if (reps > 0) {
          const mark: SetMark = {
            ...(interval.weight != null && interval.weight > 0 ? { weight: interval.weight } : {}),
            reps,
            startedAt: session.startedAt,
            sessionId: session.id,
          }
          if (!entry.bestSet || isBetterMark(mark, entry.bestSet)) entry.bestSet = mark
        }
      }
    }
  }

  return [...byIdentity.values()].sort(
    (a, b) => b.sessionCount - a.sessionCount || b.lastStartedAt - a.lastStartedAt || a.display.localeCompare(b.display),
  )
}

export interface RoutineProgress {
  id: string
  title: string
  /** Sessions of this routine in the period. */
  count: number
  lastStartedAt: number
}

export interface RoutinesSummary {
  workouts: RoutineProgress[]
  sequences: RoutineProgress[]
}

function sortRoutines(map: Map<string, RoutineProgress>): RoutineProgress[] {
  return [...map.values()].sort((a, b) => b.count - a.count || b.lastStartedAt - a.lastStartedAt)
}

/**
 * Which saved routines were actually performed, per session record.
 * A session without a routine id is skipped rather than guessed, and a sequence
 * counts once per session regardless of how many workouts ran inside it.
 */
export function summarizeRoutines(sessions: Session[]): RoutinesSummary {
  const workouts = new Map<string, RoutineProgress>()
  const sequences = new Map<string, RoutineProgress>()

  for (const session of sessions) {
    const bucket = session.type === 'sequence' ? sequences : session.type === 'workout' ? workouts : undefined
    const id = session.type === 'sequence' ? session.sequenceId : session.workoutId
    if (!bucket || !id) continue

    const entry = bucket.get(id) ?? { id, title: session.title ?? id, count: 0, lastStartedAt: session.startedAt }
    entry.count += 1
    if (session.startedAt >= entry.lastStartedAt) {
      entry.lastStartedAt = session.startedAt
      if (session.title) entry.title = session.title
    }
    bucket.set(id, entry)
  }

  return { workouts: sortRoutines(workouts), sequences: sortRoutines(sequences) }
}

/** Readable day label from an explicit zone, so the result never depends on the runner. */
export function formatLocalDay(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone, day: 'numeric', month: 'short' }).format(ms)
}

export interface CategoryShare {
  category: ExerciseCategory | 'unknown'
  /** Exercises in the period that belong to this category. */
  exerciseCount: number
  percent: number
}

/**
 * Distribution of the period's exercises by category, taken from explicit catalog data.
 * An exercise whose identity is unknown, or that is no longer in the catalog, counts as
 * `unknown`: the title is never used to guess a category, and existing work is never read
 * as high intensity. Percentages are rounded and may not add up to exactly 100.
 */
export function summarizeCategories(
  progress: ExerciseProgress[],
  catalog: Array<{ id: string; category: ExerciseCategory }>,
): CategoryShare[] {
  const categoryById = new Map(catalog.map((exercise) => [exercise.id, exercise.category]))
  const counts = new Map<ExerciseCategory | 'unknown', number>()

  for (const entry of progress) {
    const catalogId = entry.identityUnknown ? undefined : entry.key.replace(/^id:/, '')
    const category = catalogId ? categoryById.get(catalogId) : undefined
    const bucket = category ?? 'unknown'
    counts.set(bucket, (counts.get(bucket) ?? 0) + 1)
  }

  const total = progress.length
  return [...counts.entries()]
    .map(([category, exerciseCount]) => ({
      category,
      exerciseCount,
      percent: total > 0 ? Math.round((exerciseCount / total) * 100) : 0,
    }))
    .sort((a, b) => b.exerciseCount - a.exerciseCount || a.category.localeCompare(b.category))
}

/** Share of the period's sessions per origin, on the same set the summary counts. */
export function summarizeOrigins(
  originBreakdown: { workout: number; sequence: number; free: number },
): Array<{ origin: 'workout' | 'sequence' | 'free'; count: number; percent: number }> {
  const entries = Object.entries(originBreakdown) as Array<['workout' | 'sequence' | 'free', number]>
  const total = entries.reduce((sum, [, count]) => sum + count, 0)
  return entries.map(([origin, count]) => ({
    origin,
    count,
    percent: total > 0 ? Math.round((count / total) * 100) : 0,
  }))
}
