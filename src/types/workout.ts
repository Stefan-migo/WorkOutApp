export type IntervalType = 'prepare' | 'work' | 'rest' | 'rest_between_cycles' | 'cooldown'

export type WorkoutMode = 'timed' | 'reps'

export interface Interval {
  id: string
  type: IntervalType
  title: string
  duration: number // seconds
  description?: string
  imageUrl?: string // external URL only
  exerciseId?: string // only for type='work'
  cycleIndex?: number // position within a cycle (0-based)
  cycleId?: string    // identifies which CycleTemplate this came from; all intervals from the same expanded cycle share the same id
  cycleTitle?: string // custom name the user gave the cycle, e.g. "Superset A"
  reps?: number
  weight?: number
  mode?: WorkoutMode
}

export interface Workout {
  id: string
  title: string
  description?: string
  imageUrl?: string
  intervals: Interval[]
  mode?: WorkoutMode
  createdAt: number
  updatedAt: number
}

export type ExerciseCategory = 'strength' | 'cardio' | 'stretching' | 'mobility' | 'plyometrics' | 'strongman' | 'powerlifting' | 'other'

export type ExerciseVisibility = 'private' | 'community'

export interface Exercise {
  id: string
  name: string
  description?: string
  // deprecated — use primaryMuscles + secondaryMuscles
  muscleGroups?: string[]
  primaryMuscles?: string[]
  secondaryMuscles?: string[]
  equipment?: string[]
  instructions?: string[]
  force?: 'push' | 'pull' | 'static'
  mechanic?: 'compound' | 'isolation'
  difficulty?: 'beginner' | 'intermediate' | 'advanced'
  images?: string[]
  source?: 'user' | 'free-exercise-db' | 'system'
  visibility?: ExerciseVisibility
  authorName?: string
  isOwned?: boolean
  isShared?: boolean
  category: ExerciseCategory
  createdAt: number
  updatedAt: number
}

export interface Sequence {
  id: string
  title: string
  description?: string
  workoutIds: string[]
  repeatCount: number
  createdAt: number
  updatedAt: number
}

/**
 * How a stored quantity came to be.
 * `accumulated` is a running total typed by the user (free training): 20 + 20 = 40
 * reps is one total, not one set of 40. `set` is a single confirmed effort.
 * Absent on older records; resolve it from the session type, never by guessing.
 */
export type AmountKind = 'accumulated' | 'set'

// Phase 4: Calendar & Programming
export interface DayAssignment {
  workoutId?: string
  sequenceId?: string
  notes?: string
}

export interface WeekPlan {
  id: string
  title?: string
  startDate: string // ISO YYYY-MM-DD of the Monday
  days: [DayAssignment | null, DayAssignment | null, DayAssignment | null,
         DayAssignment | null, DayAssignment | null, DayAssignment | null,
         DayAssignment | null]
  createdAt: number
  updatedAt: number
}

export interface CompletedInterval {
  intervalId: string
  /**
   * Unique per captured occurrence. `intervalId` repeats across cycles and sequence
   * rounds, so it is not an occurrence key on its own.
   */
  occurrenceId?: string
  title: string
  type: IntervalType
  plannedDuration: number
  /** Measured duration only. Planned time lives in `plannedDuration`. */
  actualDuration: number
  completed: boolean
  notes?: string
  exerciseId?: string // only for type='work'
  /** Sequence provenance: which round this occurrence belongs to (0-based). */
  roundIndex?: number
  /** Sequence provenance: which workout of the sequence ran, captured once per occurrence. */
  sequenceWorkoutId?: string
  /** Snapshot of the workout title so the log stays legible if the template is gone. */
  sequenceWorkoutTitle?: string
  plannedReps?: number
  actualReps?: number
  weight?: number
  amountKind?: AmountKind
}

export interface Session {
  id: string
  type: 'workout' | 'sequence' | 'free'
  title?: string
  sequenceId?: string
  workoutId?: string
  startedAt: number
  completedAt?: number
  intervals: CompletedInterval[]
  /**
   * Optimistic concurrency token for edits. Read it, send it as the expected value,
   * and let a mismatch surface as a conflict instead of overwriting someone else.
   */
  version?: number
}

/** One workout inside a published sequence, snapshotted so a copy never depends on the original. */
export interface PublicationWorkoutSnapshot {
  title: string
  description?: string
  imageUrl?: string
  intervals: Interval[]
}

export type PublicationSnapshot =
  | { title: string; description?: string; imageUrl?: string; intervals: Interval[] }
  | {
    title: string
    description?: string
    repeatCount: number
    /** Original routine ids in the author's order, including a repeated routine. */
    order: string[]
    /** One snapshot per distinct routine, keyed by original id. */
    workouts: Record<string, PublicationWorkoutSnapshot>
  }

export interface Publication {
  id: string
  ownerId: string
  kind: 'workout' | 'sequence'
  title: string
  description?: string
  authorName?: string
  visibility: 'community' | 'private'
  version: number
  snapshot: PublicationSnapshot
  sourceWorkoutId?: string
  sourceSequenceId?: string
  createdAt: number
  updatedAt: number
}

export interface ProgramTemplate {
  id: string
  title: string
  description?: string
  days: (DayAssignment | null)[] // length 7
  createdAt: number
  updatedAt: number
}

/**
 * @internal Transient creation-time helper. NOT persisted to localStorage.
 * Used in Workout Builder to define a repeated block before expanding to flat intervals on save.
 */
export interface CycleTemplate {
  id: string
  title: string
  description?: string
  repeat: number
  workDuration: number
  restDuration: number
  skipLastRest: boolean
  workReps?: number
  workWeight?: number
  mode?: WorkoutMode
}
