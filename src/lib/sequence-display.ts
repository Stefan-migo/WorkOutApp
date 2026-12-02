import { formatDuration } from '@/lib/format'
import type { Workout } from '@/types/workout'

export function sequenceTiming(workouts: Workout[], repeats = 1) {
  let seconds = 0
  let hasReps = false
  for (const workout of workouts) {
    for (const interval of workout.intervals) {
      if (workout.mode === 'reps') hasReps = true
      seconds += interval.duration > 0 ? interval.duration : workout.mode === 'reps' ? 30 : 0
    }
  }
  const timed = seconds * repeats
  if (hasReps) return `${formatDuration(timed)} total · timed playback`
  return timed > 0 ? `${formatDuration(timed)} total` : 'No timed intervals'
}
