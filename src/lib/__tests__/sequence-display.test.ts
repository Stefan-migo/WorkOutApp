import { expect, it } from 'vitest'
import { sequenceTiming } from '../sequence-display'
import type { Workout } from '@/types/workout'
it('matches the sequence player timing for rep-based workouts', () => {
 const workout: Workout = { id: 'w', title: 'Mixed', mode: 'reps', createdAt: 1, updatedAt: 1, intervals: [{ id: 'work', type: 'work', title: 'Squats', duration: 0 }, { id: 'rest', type: 'rest', title: 'Rest', duration: 60 }] }
 expect(sequenceTiming([workout], 2)).toBe('3:00 total · timed playback')
})
