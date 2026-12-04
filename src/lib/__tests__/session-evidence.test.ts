import { describe, it, expect } from 'vitest'
import {
  resolveAmountKind,
  isConfirmedSet,
  normalizeExerciseName,
  exerciseIdentity,
  registeredSeconds,
  registeredReps,
  performedReps,
  registeredPerformedReps,
} from '../session-evidence'
import type { CompletedInterval } from '@/types/workout'

function interval(overrides: Partial<CompletedInterval> = {}): CompletedInterval {
  return {
    intervalId: 'i1',
    title: 'Bench Press',
    type: 'work',
    plannedDuration: 0,
    actualDuration: 0,
    completed: true,
    ...overrides,
  }
}

describe('resolveAmountKind', () => {
  it('honours an explicit amount kind', () => {
    expect(resolveAmountKind({ amountKind: 'accumulated' }, 'workout')).toBe('accumulated')
    expect(resolveAmountKind({ amountKind: 'set' }, 'free')).toBe('set')
  })

  it('treats old free-training records as accumulated totals', () => {
    expect(resolveAmountKind({}, 'free')).toBe('accumulated')
  })

  it('treats old guided records as single sets', () => {
    expect(resolveAmountKind({}, 'workout')).toBe('set')
    expect(resolveAmountKind({}, 'sequence')).toBe('set')
  })
})

describe('isConfirmedSet', () => {
  it('accepts a completed work set in a guided session', () => {
    expect(isConfirmedSet(interval({ actualReps: 8 }), 'workout')).toBe(true)
  })

  it('rejects a skipped set that only carries planned values', () => {
    expect(isConfirmedSet(interval({ completed: false, plannedReps: 10, actualReps: 10 }), 'workout')).toBe(false)
  })

  it('rejects an accumulated total even when it is marked completed', () => {
    expect(isConfirmedSet(interval({ amountKind: 'accumulated', actualReps: 40 }), 'workout')).toBe(false)
  })

  it('rejects non-work intervals', () => {
    expect(isConfirmedSet(interval({ type: 'prepare' }), 'workout')).toBe(false)
    expect(isConfirmedSet(interval({ type: 'rest' }), 'workout')).toBe(false)
  })
})

describe('exerciseIdentity', () => {
  it('groups by catalog id when the log carries one', () => {
    expect(exerciseIdentity({ exerciseId: 'ex1', title: 'Bench Press' })).toEqual({
      key: 'id:ex1',
      display: 'Bench Press',
      identityKnown: true,
    })
  })

  it('falls back to the normalized name and reports the identity as unknown', () => {
    expect(exerciseIdentity({ title: '  Bench   PRESS ' })).toEqual({
      key: 'name:bench press',
      display: 'Bench   PRESS',
      identityKnown: false,
    })
  })

  it('keeps two different catalog exercises with the same title apart', () => {
    const a = exerciseIdentity({ exerciseId: 'ex1', title: 'Row' })
    const b = exerciseIdentity({ exerciseId: 'ex2', title: 'Row' })
    expect(a.key).not.toBe(b.key)
  })

  it('groups legacy records that share a normalized name', () => {
    expect(exerciseIdentity({ title: 'Push Up' }).key).toBe(exerciseIdentity({ title: ' push  up' }).key)
  })

  it('never derives an id from a name', () => {
    const identity = exerciseIdentity({ title: 'Squat' })
    expect(identity.key).not.toContain('id:')
    expect(identity.identityKnown).toBe(false)
  })
})

describe('normalizeExerciseName', () => {
  it('lowercases, trims and collapses whitespace', () => {
    expect(normalizeExerciseName('  Pull   Up  ')).toBe('pull up')
    expect(normalizeExerciseName(undefined)).toBe('')
  })
})

describe('registered totals', () => {
  it('sums only measured seconds', () => {
    expect(
      registeredSeconds([
        interval({ type: 'work', actualDuration: 30, plannedDuration: 30 }),
        interval({ type: 'rest', actualDuration: 15, plannedDuration: 90 }),
        interval({ type: 'work', actualDuration: 0, plannedDuration: 30, completed: false }),
      ]),
    ).toBe(45)
  })

  it('sums only reps that were actually performed as sets', () => {
    const reps = registeredReps(
      [
        interval({ actualReps: 8 }),
        interval({ completed: false, plannedReps: 10, actualReps: 10 }),
        interval({ amountKind: 'accumulated', actualReps: 40 }),
        interval({ type: 'rest', actualReps: 99 }),
      ],
      'workout',
    )
    expect(reps).toBe(8)
  })

  it('counts a free-training total as accumulated, not as a set', () => {
    const intervals = [interval({ actualReps: 40 })]
    expect(registeredReps(intervals, 'free')).toBe(0)
  })

  it('counts performed reps independently of confirmed-set PR eligibility', () => {
    const accumulated = interval({ actualReps: 40 })
    expect(performedReps(accumulated, 'free')).toBe(40)
    expect(registeredPerformedReps([accumulated], 'free')).toBe(40)
    expect(isConfirmedSet(accumulated, 'free')).toBe(false)
  })

  it('excludes skipped reps even when planned and actual values are present', () => {
    expect(performedReps(interval({ completed: false, plannedReps: 12, actualReps: 12 }), 'workout')).toBe(0)
  })
})
