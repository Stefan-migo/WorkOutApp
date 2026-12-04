import type { AmountKind, CompletedInterval, Session } from '@/types/workout'

type SessionType = Session['type']

/**
 * Resolve how a stored quantity should be read.
 * Explicit `amountKind` always wins; otherwise the session type decides, which keeps
 * older records meaningful without inventing values for them: free training has always
 * stored a running total, guided sessions have always stored one effort per interval.
 */
export function resolveAmountKind(
  interval: Pick<CompletedInterval, 'amountKind'>,
  sessionType: SessionType,
): AmountKind {
  if (interval.amountKind) return interval.amountKind
  return sessionType === 'free' ? 'accumulated' : 'set'
}

/**
 * True only when the interval is evidence of one executed set: a work interval that was
 * actually completed and whose quantity is not a running total. Skipped intervals and
 * planned-but-unperformed work never qualify.
 */
export function isConfirmedSet(
  interval: CompletedInterval,
  sessionType: SessionType,
): boolean {
  return (
    interval.type === 'work' &&
    interval.completed === true &&
    resolveAmountKind(interval, sessionType) === 'set'
  )
}

export function normalizeExerciseName(title: string | undefined): string {
  return (title ?? '').toLowerCase().trim().replace(/\s+/g, ' ')
}

export interface ExerciseIdentity {
  /** Stable grouping key: catalog identity when known, normalized name otherwise. */
  key: string
  /** Label captured with the log, kept as-is for display. */
  display: string
  /**
   * False when the key came from the name fallback, so callers can say the identity is
   * unknown instead of pretending two same-titled exercises are the same movement.
   */
  identityKnown: boolean
}

/**
 * Identity of the exercise behind a completed interval.
 * Never derives an id from a name match: without `exerciseId` the identity stays unknown.
 */
export function exerciseIdentity(
  interval: Pick<CompletedInterval, 'exerciseId' | 'title'>,
): ExerciseIdentity {
  const display = (interval.title ?? '').trim()
  if (interval.exerciseId) {
    return { key: `id:${interval.exerciseId}`, display, identityKnown: true }
  }
  return { key: `name:${normalizeExerciseName(display)}`, display, identityKnown: false }
}

/** Total measured seconds, ignoring planned time on unperformed intervals. */
export function registeredSeconds(intervals: CompletedInterval[]): number {
  return intervals.reduce((sum, i) => sum + Math.max(0, i.actualDuration), 0)
}

/** Reps actually performed in a completed work interval, independent of PR/set classification. */
export function performedReps(
  interval: CompletedInterval,
  _sessionType: SessionType,
): number {
  return interval.type === 'work' && interval.completed === true
    ? Math.max(0, interval.actualReps ?? 0)
    : 0
}

/** Sum of performed reps, including accumulated free-training totals. */
export function registeredPerformedReps(
  intervals: CompletedInterval[],
  sessionType: SessionType,
): number {
  return intervals.reduce((sum, interval) => sum + performedReps(interval, sessionType), 0)
}

/** Reps that were actually performed; skips and planned targets are excluded. */
export function registeredReps(
  intervals: CompletedInterval[],
  sessionType: SessionType,
): number {
  return intervals.reduce(
    (sum, i) => sum + (isConfirmedSet(i, sessionType) ? Math.max(0, i.actualReps ?? 0) : 0),
    0,
  )
}
