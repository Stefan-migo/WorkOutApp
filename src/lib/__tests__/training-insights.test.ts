import { describe, it, expect } from 'vitest'
import { summarizeExercises, summarizeRoutines, formatLocalDay, summarizeCategories, summarizeOrigins } from '../training-insights'
import type { CompletedInterval, Session } from '@/types/workout'

const ZONE = 'America/Argentina/Buenos_Aires'

function interval(overrides: Partial<CompletedInterval> & { title: string }): CompletedInterval {
  return {
    intervalId: `i-${Math.random().toString(36).slice(2, 8)}`,
    type: 'work',
    plannedDuration: 0,
    actualDuration: 0,
    completed: true,
    ...overrides,
  }
}

function session(overrides: Partial<Session> & { startedAt: number }): Session {
  return {
    id: `s-${Math.random().toString(36).slice(2, 8)}`,
    type: 'workout',
    intervals: [],
    ...overrides,
  }
}

const start = Date.parse('2026-12-03T12:00:00-03:00')

describe('summarizeExercises', () => {
  it('counts one session and accumulates quantities for three sets of the same exercise', () => {
    const s = session({
      startedAt: start,
      intervals: [
        interval({ title: 'Squat', actualReps: 5, weight: 100 }),
        interval({ title: 'Squat', actualReps: 5, weight: 100 }),
        interval({ title: 'Squat', actualReps: 5, weight: 100 }),
      ],
    })

    const [entry] = summarizeExercises([s])
    expect(entry?.sessionCount).toBe(1)
    expect(entry?.registeredReps).toBe(15)
  })

  it('keeps the best set weight and reps from the same interval', () => {
    const s = session({
      startedAt: start,
      intervals: [
        interval({ title: 'Bench Press', actualReps: 3, weight: 120 }), // heaviest, few reps
        interval({ title: 'Bench Press', actualReps: 15, weight: 80 }), // lightest, many reps
      ],
    })

    const [entry] = summarizeExercises([s])
    // never a mixture like 120 kg for 15 reps
    expect(entry?.bestSet).toEqual({ weight: 120, reps: 3, startedAt: start, sessionId: s.id })
  })

  it('breaks a weight tie on the set with more reps', () => {
    const s = session({
      startedAt: start,
      intervals: [
        interval({ title: 'Row', actualReps: 8, weight: 60 }),
        interval({ title: 'Row', actualReps: 11, weight: 60 }),
      ],
    })
    expect(summarizeExercises([s])[0]?.bestSet).toMatchObject({ weight: 60, reps: 11 })
  })

  it('contributes nothing from a skipped set', () => {
    const s = session({
      startedAt: start,
      intervals: [
        interval({ title: 'Deadlift', completed: false, plannedReps: 5, actualReps: 5, weight: 140 }),
      ],
    })
    const [entry] = summarizeExercises([s])
    expect(entry?.bestSet).toBeUndefined()
    expect(entry?.registeredReps).toBe(0)
  })

  it('adds an accumulated free total to the quantities but never to the marks', () => {
    const s = session({
      type: 'free',
      startedAt: start,
      intervals: [
        interval({ title: 'Push-up', actualReps: 40, amountKind: 'accumulated' }),
      ],
    })
    const [entry] = summarizeExercises([s])
    expect(entry?.registeredReps).toBe(40)
    expect(entry?.bestSet).toBeUndefined()
  })

  it('keeps two catalog exercises with the same title apart and flags a nameless identity', () => {
    const logs = [
      session({ startedAt: start, intervals: [interval({ title: 'Row', exerciseId: 'ex1', actualReps: 10 })] }),
      session({ startedAt: start, intervals: [interval({ title: 'Row', exerciseId: 'ex2', actualReps: 6 })] }),
      session({ startedAt: start, intervals: [interval({ title: 'Plank' })] }),
    ]

    const summary = summarizeExercises(logs)
    expect(summary.filter((entry) => entry.display === 'Row')).toHaveLength(2)
    expect(summary.find((entry) => entry.display === 'Plank')?.identityUnknown).toBe(true)
    expect(summary.find((entry) => entry.display === 'Row' && !entry.identityUnknown)).toBeDefined()
  })

  it('points at the most recent session that included the exercise', () => {
    const older = session({ id: 'old', startedAt: start - 86_400_000, intervals: [interval({ title: 'Squat', actualReps: 5 })] })
    const newer = session({ id: 'new', startedAt: start, intervals: [interval({ title: 'Squat', actualReps: 5 })] })

    const [entry] = summarizeExercises([older, newer])
    expect(entry?.sessionCount).toBe(2)
    expect(entry?.lastSessionId).toBe('new')
    expect(entry?.registeredReps).toBe(10)
  })
})

describe('summarizeRoutines', () => {
  it('counts performed workouts and sequences with their last date, once per session', () => {
    const logs = [
      session({ type: 'workout', workoutId: 'w1', title: 'Push day', startedAt: start - 86_400_000 }),
      session({ type: 'workout', workoutId: 'w1', title: 'Push day', startedAt: start }),
      session({ type: 'sequence', sequenceId: 'seq1', title: 'Full body', startedAt: start }),
      session({ type: 'free', startedAt: start }),
    ]

    const { workouts, sequences } = summarizeRoutines(logs)
    expect(workouts).toHaveLength(1)
    expect(workouts[0]).toMatchObject({ id: 'w1', title: 'Push day', count: 2, lastStartedAt: start })
    expect(sequences[0]).toMatchObject({ id: 'seq1', count: 1 })
  })

  it('skips a session with no routine id instead of guessing one', () => {
    const { workouts } = summarizeRoutines([session({ type: 'workout', startedAt: start })])
    expect(workouts).toEqual([])
  })
})

describe('formatLocalDay', () => {
  it('formats the local day with an explicit zone', () => {
    // 2026-12-04T02:30Z is still 3 Dec in Buenos Aires
    expect(formatLocalDay(Date.parse('2026-12-04T02:30:00Z'), ZONE)).toBe('Dec 3')
    expect(formatLocalDay(Date.parse('2026-12-03T12:00:00-03:00'), ZONE)).toBe('Dec 3')
  })
})

describe('summarizeCategories', () => {
  const catalog = [
    { id: 'ex1', category: 'strength' as const },
    { id: 'ex2', category: 'cardio' as const },
    { id: 'ex3', category: 'strength' as const },
  ]

  it('takes categories from explicit catalog data with counts and percentages', () => {
    const progress = summarizeExercises([
      session({ startedAt: start, intervals: [interval({ title: 'Bench', exerciseId: 'ex1', actualReps: 5 })] }),
      session({ startedAt: start, intervals: [interval({ title: 'Squat', exerciseId: 'ex3', actualReps: 5 })] }),
      session({ startedAt: start, intervals: [interval({ title: 'Run', exerciseId: 'ex2', actualDuration: 600 })] }),
    ])

    expect(summarizeCategories(progress, catalog)).toEqual([
      { category: 'strength', exerciseCount: 2, percent: 67 },
      { category: 'cardio', exerciseCount: 1, percent: 33 },
    ])
  })

  it('reports unknown instead of guessing from the title or the presence of work', () => {
    const progress = summarizeExercises([
      session({ startedAt: start, intervals: [interval({ title: 'Run fast', actualReps: 5 })] }),
      session({ startedAt: start, intervals: [interval({ title: 'Ghost lift', exerciseId: 'gone', actualReps: 5 })] }),
    ])

    expect(summarizeCategories(progress, catalog)).toEqual([
      { category: 'unknown', exerciseCount: 2, percent: 100 },
    ])
  })

  it('returns an empty distribution when nothing was recorded', () => {
    expect(summarizeCategories([], catalog)).toEqual([])
  })
})

describe('summarizeOrigins', () => {
  it('shares percentages over the same counted sessions', () => {
    expect(summarizeOrigins({ workout: 2, sequence: 1, free: 1 })).toEqual([
      { origin: 'workout', count: 2, percent: 50 },
      { origin: 'sequence', count: 1, percent: 25 },
      { origin: 'free', count: 1, percent: 25 },
    ])
  })

  it('never divides by zero on an empty period', () => {
    expect(summarizeOrigins({ workout: 0, sequence: 0, free: 0 })).toEqual([
      { origin: 'workout', count: 0, percent: 0 },
      { origin: 'sequence', count: 0, percent: 0 },
      { origin: 'free', count: 0, percent: 0 },
    ])
  })
})
