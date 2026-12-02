import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { FreeTrainingSessionDetail } from '../FreeTrainingSessionDetail'
import type { Exercise, Session } from '@/types/workout'

const { library } = vi.hoisted(() => ({ library: { exercises: [] as Exercise[], isLoading: false, error: null as string | null, getExerciseImages: vi.fn(async (_id: string): Promise<{ blobUrl: string; blobId: string }[]> => []) } }))
vi.mock('@/hooks/useExercises', () => ({ useExercises: () => library }))
const session: Session = { id: 'free-1', type: 'free', title: 'At home', startedAt: 1000, intervals: [{ intervalId: 'i-1', title: 'Push-ups', exerciseId: 'push-ups', type: 'work', plannedDuration: 0, actualDuration: 0, actualReps: 20, completed: true }] }
beforeEach(() => { library.exercises = []; library.isLoading = false; library.error = null; library.getExerciseImages.mockResolvedValue([]) })
afterEach(cleanup)
it('shows the selected exercise media and details link alongside the recorded amount', () => {
  library.exercises = [{ id: 'push-ups', name: 'Push-ups', category: 'strength', images: ['https://example.com/push-ups.jpg'], createdAt: 1, updatedAt: 1 }]
  render(<FreeTrainingSessionDetail session={session} />)
  expect(screen.getByRole('img', { name: 'Push-ups' })).toHaveAttribute('src', 'https://example.com/push-ups.jpg')
  expect(screen.getByText('20 reps')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'View exercise' })).toHaveAttribute('href', '/exercises/push-ups')
})
it('retains recorded names and amounts when an exercise is unavailable', () => {
  render(<FreeTrainingSessionDetail session={session} />)
  expect(screen.getByText('Push-ups')).toBeInTheDocument()
  expect(screen.getByText('20 reps')).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'View exercise' })).not.toBeInTheDocument()
  expect(screen.getByText('Exercise details are no longer available.')).toBeInTheDocument()
})
it('supports existing manual entries without trying to match their name', () => {
  render(<FreeTrainingSessionDetail session={{ ...session, intervals: [{ ...session.intervals[0]!, exerciseId: undefined }] }} />)
  expect(screen.getByText('Push-ups')).toBeInTheDocument()
  expect(screen.queryByText('Exercise details are no longer available.')).not.toBeInTheDocument()
})
it('loads local exercise media when the library has no remote image', async () => {
  library.exercises = [{ id: 'push-ups', name: 'Push-ups', category: 'strength', createdAt: 1, updatedAt: 1 }]
  library.getExerciseImages.mockResolvedValue([{ blobUrl: 'blob:local-push-ups', blobId: 'local' }])
  render(<FreeTrainingSessionDetail session={session} />)
  await waitFor(() => expect(screen.getByRole('img', { name: 'Push-ups' })).toHaveAttribute('src', 'blob:local-push-ups'))
})
