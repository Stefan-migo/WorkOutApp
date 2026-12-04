import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import SequenceListPage from '../page'
import type { Sequence, Workout } from '@/types/workout'
const { data, push, deleteSequence } = vi.hoisted(() => ({ data: { sequences: [] as Sequence[], workouts: [] as Workout[], error: null as string | null }, push: vi.fn(), deleteSequence: vi.fn() }))
vi.mock('@/hooks/useSequences', () => ({ useSequences: () => ({ sequences: data.sequences, isLoading: false, error: data.error, deleteSequence }) }))
vi.mock('@/context/WorkoutContext', () => ({ useWorkoutContext: () => ({ workouts: data.workouts, isLoading: false }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))
beforeAll(() => {
 HTMLDialogElement.prototype.showModal = function () { this.open = true }
 HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')) }
})
beforeEach(() => {
 vi.clearAllMocks(); data.error = null
 data.workouts = [{ id: 'w1', title: 'Warm-up', intervals: [], createdAt: 1, updatedAt: 1 }]
 data.sequences = [{ id: 's1', title: 'Morning flow', workoutIds: ['w1'], repeatCount: 1, createdAt: 1, updatedAt: 1 }]
})
afterEach(cleanup)
it('searches by a contained workout and shows a clear empty search state', () => {
 render(<SequenceListPage />)
 fireEvent.change(screen.getByRole('searchbox', { name: 'Search sequences' }), { target: { value: 'Warm-up' } })
 expect(screen.getByText('Morning flow')).toBeInTheDocument()
 fireEvent.change(screen.getByRole('searchbox', { name: 'Search sequences' }), { target: { value: 'missing' } })
 expect(screen.getByText('No sequences found')).toBeInTheDocument()
 fireEvent.click(screen.getAllByRole('button', { name: 'Clear search' })[0]!)
 expect(screen.getByText('Morning flow')).toBeInTheDocument()
})
it('asks before deleting and allows keeping the sequence', () => {
 render(<SequenceListPage />)
 fireEvent.click(screen.getByRole('button', { name: 'Delete Morning flow' }))
 expect(screen.getByRole('dialog', { name: 'Delete sequence?' })).toBeInTheDocument()
 fireEvent.click(screen.getByRole('button', { name: 'Keep sequence' }))
 expect(deleteSequence).not.toHaveBeenCalled()
})
it('does not start a sequence with no available workouts', () => {
 data.workouts = []
 render(<SequenceListPage />)
 expect(screen.getByRole('button', { name: 'Start sequence' })).toBeDisabled()
 expect(screen.getByText('Workout unavailable')).toBeInTheDocument()
})

// The list pages now host the community views; keep these tests about the list itself.
vi.mock('@/hooks/usePublications', () => ({
  usePublications: () => ({
    publications: [],
    isLoading: false,
    error: null,
    fetchPublications: vi.fn(),
    publish: vi.fn(async () => null),
    unpublish: vi.fn(async () => false),
    copyToLibrary: vi.fn(async () => null),
  }),
  buildWorkoutSnapshot: (workout: { title: string; intervals: unknown }) => ({ title: workout.title, intervals: workout.intervals }),
  buildSequenceSnapshot: (sequence: { title: string; repeatCount: number; workoutIds: string[] }) => ({
    title: sequence.title, repeatCount: sequence.repeatCount, order: sequence.workoutIds, workouts: {},
  }),
}))
